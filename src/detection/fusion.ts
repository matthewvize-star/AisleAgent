export type SignalName = 'clip' | 'det' | 'ocr';
export type Signals = Partial<Record<SignalName, number | null>>;
export type Weights = Record<SignalName, number>;

const names: readonly SignalName[] = ['clip', 'det', 'ocr'];
export const DEFAULT_WEIGHTS: Readonly<Weights> = Object.freeze({ clip: 0.5, det: 0.3, ocr: 0.2 });

export interface FusedScore {
  score: number | null;
  missing: SignalName[];
  status: 'complete' | 'partial' | 'missing';
}

function probability(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

export function fuseSignals(signals: Signals, weights: Weights = DEFAULT_WEIGHTS): FusedScore {
  if (names.some((name) => !Number.isFinite(weights[name]) || weights[name] < 0) ||
      Math.abs(names.reduce((sum, name) => sum + weights[name], 0) - 1) > 1e-9) {
    throw new Error('Weights must be nonnegative and sum to one');
  }
  const missing: SignalName[] = [];
  let score = 0;
  for (const name of names) {
    const value = signals[name];
    if (value == null) missing.push(name);
    else {
      if (!probability(value)) throw new Error(`Invalid ${name} signal`);
      score += weights[name] * value;
    }
  }
  return {
    score: missing.length === names.length ? null : score,
    missing,
    status: missing.length === names.length ? 'missing' : missing.length ? 'partial' : 'complete',
  };
}

export interface FusionObservation {
  itemId: string;
  signals: Signals;
}

export interface FusionItemState extends FusedScore {
  itemId: string;
  active: boolean;
  /** Number of consecutive frames without a supplied observation. */
  staleFrames: number;
}

export interface FusionOptions {
  weights?: Weights;
  windowSize?: number;
  requiredFrames?: number;
  enterThreshold?: number;
  exitThreshold?: number;
  maxStaleFrames?: number;
  maxItems?: number;
}

interface InternalState extends FusionItemState {
  history: (number | null)[];
}

/**
 * One call represents one completed frame. Omitted items and all-missing
 * observations contribute no evidence; only omitted items age toward eviction.
 * Active items require four recent scores at or above the exit threshold, while
 * inactive items require four at or above the enter threshold.
 */
export class TemporalFusion {
  private listId: string | undefined;
  private readonly states = new Map<string, InternalState>();
  private readonly weights: Weights;
  private readonly windowSize: number;
  private readonly requiredFrames: number;
  private readonly enterThreshold: number;
  private readonly exitThreshold: number;
  private readonly maxStaleFrames: number;
  private readonly maxItems: number;

  constructor(options: FusionOptions = {}) {
    this.weights = { ...DEFAULT_WEIGHTS, ...options.weights };
    fuseSignals({}, this.weights);
    this.windowSize = options.windowSize ?? 6;
    this.requiredFrames = options.requiredFrames ?? 4;
    this.enterThreshold = options.enterThreshold ?? 0.6;
    this.exitThreshold = options.exitThreshold ?? 0.4;
    this.maxStaleFrames = options.maxStaleFrames ?? 6;
    this.maxItems = options.maxItems ?? 256;
    if (!Number.isInteger(this.windowSize) || this.windowSize < 1 ||
        !Number.isInteger(this.requiredFrames) || this.requiredFrames < 1 || this.requiredFrames > this.windowSize ||
        !probability(this.enterThreshold) || !probability(this.exitThreshold) || this.exitThreshold > this.enterThreshold ||
        !Number.isInteger(this.maxStaleFrames) || this.maxStaleFrames < 0 ||
        !Number.isInteger(this.maxItems) || this.maxItems < 1) throw new Error('Invalid fusion options');
  }

  reset(): void {
    this.states.clear();
    this.listId = undefined;
  }

  processFrame(listId: string, observations: readonly FusionObservation[]): FusionItemState[] {
    if (!listId.trim()) throw new Error('List ID is required');
    const incoming = new Map<string, FusedScore>();
    for (const observation of observations) {
      if (!observation.itemId.trim() || incoming.has(observation.itemId)) throw new Error('Item IDs must be nonempty and unique');
      incoming.set(observation.itemId, fuseSignals(observation.signals, this.weights));
    }
    const sameList = this.listId === listId;
    const retained = sameList ? [...this.states.values()].filter((state) =>
      incoming.has(state.itemId) || state.staleFrames + 1 <= this.maxStaleFrames) : [];
    if (new Set([...retained.map((state) => state.itemId), ...incoming.keys()]).size > this.maxItems) {
      throw new Error('Fusion item limit exceeded');
    }
    if (!sameList) {
      this.states.clear();
      this.listId = listId;
    }
    for (const state of this.states.values()) {
      if (!incoming.has(state.itemId)) state.staleFrames++;
    }
    for (const [id, state] of this.states) {
      if (state.staleFrames > this.maxStaleFrames) this.states.delete(id);
    }
    for (const itemId of incoming.keys()) {
      if (!this.states.has(itemId)) {
        this.states.set(itemId, { itemId, active: false, staleFrames: 0, score: null, status: 'missing', missing: [...names], history: [] });
      }
    }
    for (const state of this.states.values()) {
      const current = incoming.get(state.itemId) ?? fuseSignals({}, this.weights);
      if (incoming.has(state.itemId)) state.staleFrames = 0;
      state.score = current.score;
      state.status = current.status;
      state.missing = current.missing;
      state.history.push(current.score);
      if (state.history.length > this.windowSize) state.history.shift();
      const threshold = state.active ? this.exitThreshold : this.enterThreshold;
      state.active = state.history.filter((score) => score !== null && score + Number.EPSILON >= threshold).length >= this.requiredFrames;
    }
    return this.snapshot();
  }

  snapshot(): FusionItemState[] {
    return Array.from(this.states.values(), ({ history: _history, missing, ...state }) => ({ ...state, missing: [...missing] }));
  }
}
