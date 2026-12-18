import type { GuideAisle, GuideItem } from './aisleGuide';

export const STABLE_EVIDENCE_MS = 2000;
export const MAX_EVIDENCE_GAP_MS = 1000;

export interface EvidenceAlias {
  text: string;
  aisleId: number;
}

export interface AisleEvidence {
  source: 'sign' | 'category';
  text: string;
  observedAt: number;
}

type EvidenceSource = AisleEvidence['source'];

export interface AisleContext<T extends GuideItem> {
  listId: string;
  sessionId: string;
  aisles: readonly GuideAisle[];
  items: readonly T[];
  signAliases?: readonly EvidenceAlias[];
  categoryAliases?: readonly EvidenceAlias[];
}

export type AisleAction =
  | { type: 'evidence'; now: number; evidence: AisleEvidence; expectedSources?: readonly EvidenceSource[] }
  | { type: 'tick'; now: number }
  | { type: 'manual'; now: number; aisleId: number; blockIfRemaining: boolean };

interface Sample { aisleId: number | null; observedAt: number }
export interface AisleState {
  listId: string;
  sessionId: string;
  currentAisleId: number | null;
  lastNow: number | null;
  lastObservationAt: number | null;
  frameSources: EvidenceSource[];
  expectedSources: EvidenceSource[];
  samples: Partial<Record<AisleEvidence['source'], Sample>>;
  candidate: { aisleId: number; since: number; last: number } | null;
}

export type AisleEvent<T extends GuideItem> =
  | { type: 'none' }
  | { type: 'entered'; aisleId: number }
  | { type: 'left'; fromAisleId: number; toAisleId: number; remainingItems: T[] }
  | { type: 'manual'; aisleId: number }
  | { type: 'blocked'; aisleId: number; remainingItems: T[] };

export function createAisleState(listId: string, sessionId: string): AisleState {
  return { listId, sessionId, currentAisleId: null, lastNow: null, lastObservationAt: null, frameSources: [], expectedSources: [], samples: {}, candidate: null };
}

const normalized = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

function resolveEvidence<T extends GuideItem>(context: AisleContext<T>, evidence: AisleEvidence): number | null {
  const text = normalized(evidence.text);
  if (!text) return null;
  const aliases = evidence.source === 'sign'
    ? [...context.aisles.map((aisle) => ({ text: aisle.label, aisleId: aisle.id })), ...(context.signAliases ?? [])]
    : context.categoryAliases ?? [];
  const validIds = new Set(context.aisles.map((aisle) => aisle.id));
  const matches = new Set(aliases.filter((alias) => normalized(alias.text) === text && validIds.has(alias.aisleId)).map((alias) => alias.aisleId));
  return matches.size === 1 ? [...matches][0] : null;
}

function remaining<T extends GuideItem>(context: AisleContext<T>, aisleId: number): T[] {
  return context.items.filter((item) => item.aisleId === aisleId && !item.checked).map((item) => ({ ...item }));
}

/**
 * Pure reducer. Times are monotonic milliseconds in the same clock domain; observations
 * must arrive in nondecreasing capture-time order, at most one second old and one second
 * apart. Every sample in the freshness window must agree. A tick cannot confirm a move.
 * A source can appear only once per frame. For frames with multiple observations,
 * supply expectedSources on the first observation so a move waits for the full frame.
 * Sign labels match exactly after case/whitespace normalization; category and additional
 * sign mappings must be supplied by the caller. Unknown or ambiguous text breaks stability.
 * Manual navigation is a selection, not evidence of physical movement.
 */
export function advanceAisleState<T extends GuideItem>(
  previous: AisleState, context: AisleContext<T>, action: AisleAction,
): { state: AisleState; event: AisleEvent<T> } {
  let state = previous.listId === context.listId && previous.sessionId === context.sessionId
    ? { ...previous, samples: { ...previous.samples } }
    : createAisleState(context.listId, context.sessionId);
  const none: AisleEvent<T> = { type: 'none' };
  const clearEvidence = () => { state.samples = {}; state.candidate = null; };
  if (!Number.isFinite(action.now) || (state.lastNow !== null && action.now < state.lastNow)) {
    clearEvidence();
    return { state, event: none };
  }
  state.lastNow = action.now;

  if (action.type === 'manual') {
    clearEvidence();
    if (!context.aisles.some((aisle) => aisle.id === action.aisleId) || action.aisleId === state.currentAisleId) return { state, event: none };
    if (action.blockIfRemaining && state.currentAisleId !== null) {
      const remainingItems = remaining(context, state.currentAisleId);
      if (remainingItems.length) return { state, event: { type: 'blocked', aisleId: state.currentAisleId, remainingItems } };
    }
    state.currentAisleId = action.aisleId;
    return { state, event: { type: 'manual', aisleId: action.aisleId } };
  }
  if (action.type === 'tick') {
    if (state.candidate && action.now - state.candidate.last > MAX_EVIDENCE_GAP_MS) clearEvidence();
    return { state, event: none };
  }

  const { evidence } = action;
  const sameFrame = evidence.observedAt === state.lastObservationAt;
  if (!Number.isFinite(evidence.observedAt) || evidence.observedAt > action.now ||
      action.now - evidence.observedAt > MAX_EVIDENCE_GAP_MS ||
      (state.lastObservationAt !== null && evidence.observedAt < state.lastObservationAt) ||
      (sameFrame && state.frameSources.includes(evidence.source))) {
    clearEvidence();
    return { state, event: none };
  }
  if (!sameFrame) {
    if (state.expectedSources.some((source) => !state.frameSources.includes(source))) clearEvidence();
    state.frameSources = [];
    state.expectedSources = [...new Set(action.expectedSources ?? [])];
  } else if (action.expectedSources &&
      (action.expectedSources.some((source) => !state.expectedSources.includes(source)) ||
       state.expectedSources.some((source) => !action.expectedSources?.includes(source)))) {
    clearEvidence();
    return { state, event: none };
  }
  if (state.expectedSources.length && !state.expectedSources.includes(evidence.source)) {
    clearEvidence();
    return { state, event: none };
  }
  state.frameSources = [...state.frameSources, evidence.source];
  state.lastObservationAt = evidence.observedAt;
  for (const source of ['sign', 'category'] as const) {
    const sample = state.samples[source];
    if (sample && evidence.observedAt - sample.observedAt > MAX_EVIDENCE_GAP_MS) delete state.samples[source];
  }
  const aisleId = resolveEvidence(context, evidence);
  state.samples[evidence.source] = { aisleId, observedAt: evidence.observedAt };
  const samples = Object.values(state.samples);
  if (aisleId === null || samples.some((sample) => sample.aisleId !== aisleId)) {
    state.candidate = null;
    return { state, event: none };
  }
  if (!state.candidate || state.candidate.aisleId !== aisleId || evidence.observedAt - state.candidate.last > MAX_EVIDENCE_GAP_MS) {
    state.candidate = { aisleId, since: evidence.observedAt, last: evidence.observedAt };
  } else {
    state.candidate = { ...state.candidate, last: evidence.observedAt };
  }
  if (evidence.observedAt - state.candidate.since < STABLE_EVIDENCE_MS || aisleId === state.currentAisleId ||
      state.expectedSources.some((source) => !state.frameSources.includes(source))) return { state, event: none };
  const from = state.currentAisleId;
  state.currentAisleId = aisleId;
  clearEvidence();
  return { state, event: from === null ? { type: 'entered', aisleId } : { type: 'left', fromAisleId: from, toAisleId: aisleId, remainingItems: remaining(context, from) } };
}
