import { phraseFor, type SpeechEvent } from './phrases';

export const ITEM_COOLDOWN_MS = 20_000;
export const SPEECH_GAP_MS = 1_200;
export const MAX_SPEECH_AGE_MS = 4_000;

export interface SpeechAudioAdapter {
  /** Resolves when speech finishes or is stopped; rejects on failure. */
  speak(text: string): Promise<void>;
  stop(): Promise<void>;
}

export interface SpeechClock {
  now(): number;
  setTimeout(callback: () => void, delayMs: number): unknown;
  clearTimeout(handle: unknown): void;
}

const systemClock: SpeechClock = {
  now: () => Date.now(),
  setTimeout: (callback, delay) => setTimeout(callback, delay),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export type SpeechResult = 'spoken' | 'expired' | 'cooldown' | 'cancelled';
type Entry = {
  event: SpeechEvent;
  createdAt: number;
  resolve: (result: SpeechResult) => void;
  reject: (error: unknown) => void;
};
type SpeechOutcome = { ok: true } | { ok: false; error: unknown };

const priority: Record<SpeechEvent['type'], number> = {
  correction: 0,
  'missed-item': 1,
  'missed-items': 1,
  'passed-item': 2,
  'aisle-complete': 3,
  chatter: 3,
};

function itemIds(event: SpeechEvent): readonly string[] {
  if ('itemId' in event) return [event.itemId];
  if (event.type === 'missed-items') return event.items.map((item) => item.itemId);
  return [];
}

/**
 * One owner per audio adapter. Waiting speech is ordered by priority then FIFO, never preempted.
 * The gap is measured from completion; cooldown starts on an item speech attempt, including failures.
 * Age and cooldown are checked before dispatch; dropped events are not retried.
 */
export class SpeechScheduler {
  private readonly queue: Entry[] = [];
  private readonly lastItem = new Map<string, number>();
  private active?: Entry;
  private activeSpeech?: Promise<SpeechOutcome>;
  private lastFinished?: number;
  private timer?: unknown;
  private closed = false;
  private stopPromise?: Promise<void>;

  constructor(
    private readonly audio: SpeechAudioAdapter,
    private readonly clock: SpeechClock = systemClock,
    private readonly random: () => number = Math.random,
  ) {}

  /** createdAt uses this clock's time domain, including time spent waiting for audio setup. */
  enqueue(event: SpeechEvent, createdAt = this.clock.now()): Promise<SpeechResult> {
    if (this.closed) return Promise.reject(new Error('Speech scheduler has been stopped'));
    return new Promise((resolve, reject) => {
      this.queue.push({ event, createdAt, resolve, reject });
      this.pump();
    });
  }

  /** Permanently closes, cancels queued/active speech and waits for the adapter to settle. */
  stop(): Promise<void> {
    if (this.stopPromise) return this.stopPromise;
    this.closed = true;
    if (this.timer !== undefined) this.clock.clearTimeout(this.timer);
    this.timer = undefined;
    for (const entry of this.queue.splice(0)) entry.resolve('cancelled');
    const active = this.active;
    const activeSpeech = this.activeSpeech;
    this.active = undefined;
    this.activeSpeech = undefined;
    this.lastItem.clear();
    if (!active) return this.stopPromise = Promise.resolve();
    this.stopPromise = Promise.resolve().then(async () => {
      await this.audio.stop();
      const outcome = await activeSpeech!;
      if (!outcome.ok) throw outcome.error;
    }).then(
      () => { active.resolve('cancelled'); },
      (error: unknown) => { active.reject(error); throw error; },
    );
    return this.stopPromise;
  }

  private pump(): void {
    if (this.closed || this.active || this.timer !== undefined) return;
    const now = this.clock.now();
    for (const [id, time] of this.lastItem) {
      if (now - time >= ITEM_COOLDOWN_MS) this.lastItem.delete(id);
    }
    // Evaluate again at dispatch: an item can become stale or enter cooldown while queued.
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const entry = this.queue[i];
      const cooling = itemIds(entry.event).some((id) => {
        const last = this.lastItem.get(id);
        return last !== undefined && now - last < ITEM_COOLDOWN_MS;
      });
      const reason = now - entry.createdAt > MAX_SPEECH_AGE_MS ? 'expired'
        : cooling ? 'cooldown' : undefined;
      if (reason) {
        this.queue.splice(i, 1);
        entry.resolve(reason);
      }
    }
    if (!this.queue.length) return;
    const wait = this.lastFinished === undefined ? 0 : SPEECH_GAP_MS - (now - this.lastFinished);
    if (wait > 0) {
      this.timer = this.clock.setTimeout(() => { this.timer = undefined; this.pump(); }, wait);
      return;
    }
    let best = 0;
    for (let i = 1; i < this.queue.length; i++) {
      if (priority[this.queue[i].event.type] < priority[this.queue[best].event.type]) best = i;
    }
    const entry = this.queue.splice(best, 1)[0];
    this.active = entry;
    let settleSpeech!: (outcome: SpeechOutcome) => void;
    const speech = new Promise<SpeechOutcome>((resolve) => { settleSpeech = resolve; });
    this.activeSpeech = speech;
    void speech.then((outcome) => this.finish(entry, outcome.ok ? undefined : outcome));
    try {
      const text = phraseFor(entry.event, this.random);
      if (this.closed) {
        settleSpeech({ ok: true });
        return;
      }
      for (const id of itemIds(entry.event)) this.lastItem.set(id, now);
      Promise.resolve(this.audio.speak(text)).then(
        () => settleSpeech({ ok: true }),
        (error: unknown) => settleSpeech({ ok: false, error }),
      );
    } catch (error) {
      settleSpeech({ ok: false, error });
    }
  }

  private finish(entry: Entry, failure?: { error: unknown }): void {
    // stop() owns completion once it has detached the active entry.
    if (this.active !== entry) return;
    this.active = undefined;
    this.activeSpeech = undefined;
    this.lastFinished = this.clock.now();
    if (failure) entry.reject(failure.error);
    else entry.resolve('spoken');
    this.pump();
  }
}
