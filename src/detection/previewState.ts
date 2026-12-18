import { recordDetectionScan, startDetectionSession, type DetectionSession } from './session';
import type { DetectionItem, ItemAliases } from './matching';
import type { OcrFrameResult } from './ocrResult';

export interface PreviewDetection {
  status: 'scanning' | 'miss' | 'hit' | 'error';
  session: DetectionSession;
}

export function startPreviewDetection(listId: string): PreviewDetection {
  return { status: 'scanning', session: startDetectionSession(listId) };
}

export function receivePreviewResult(state: PreviewDetection, result: OcrFrameResult, items: readonly DetectionItem[], aliases: readonly ItemAliases[] = []): PreviewDetection {
  if (state.status === 'hit') return state;
  if (result.kind === 'error') {
    return { status: 'error', session: startDetectionSession(state.session.listId) };
  }
  const session = recordDetectionScan(state.session, result.text, items, aliases);
  return { session, status: session.status === 'suggestions' ? 'hit' : session.status === 'miss' ? 'miss' : 'scanning' };
}
