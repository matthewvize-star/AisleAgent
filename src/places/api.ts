import { SelectedStore, validCoordinates } from './types';

export async function searchNearby(
  baseUrl: string | undefined,
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<SelectedStore[]> {
  if (!baseUrl?.trim()) {
    throw new Error('Store search is not configured. Choose a saved store or add one manually.');
  }
  if (!validCoordinates(latitude, longitude)) throw new Error('Choose a valid map location first.');
  let url: URL;
  try {
    url = new URL(`${baseUrl.replace(/\/+$/, '')}/nearby`);
  } catch {
    throw new Error('Store search is not configured correctly. Choose a saved store or add one manually.');
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    throw new Error('Store search requires a secure HTTPS connection.');
  }
  let response: Response;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', cancel);
  const timeout = setTimeout(cancel, 12000);
  try {
    response = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude, longitude }),
      signal: controller.signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Could not reach store search. Check your connection or add a store manually.');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
  if (!response.ok) throw new Error('Store search is unavailable. Try again or add a store manually.');
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || !('places' in data) || !Array.isArray(data.places)) {
    throw new Error('Store search returned an invalid response.');
  }
  return data.places.filter((place: unknown): place is SelectedStore => {
    if (!place || typeof place !== 'object') return false;
    const p = place as Record<string, unknown>;
    return typeof p.id === 'string' && !!p.id && typeof p.name === 'string' && !!p.name &&
      typeof p.latitude === 'number' && typeof p.longitude === 'number' &&
      validCoordinates(p.latitude, p.longitude) && (p.address === null || typeof p.address === 'string');
  });
}
