export type OcrFrameResult =
  | { kind: 'scan'; text: string }
  | { kind: 'error' };

export function classifyOcrResult(value: unknown): OcrFrameResult {
  'worklet';
  if (value == null || typeof value !== 'object' || !('status' in value) || value.status !== 'ok' ||
      !('text' in value) || typeof value.text !== 'string') return { kind: 'error' };
  return { kind: 'scan', text: value.text };
}
