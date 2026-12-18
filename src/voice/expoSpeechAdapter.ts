import * as Speech from 'expo-speech';
import { makeExpoSpeechAdapter } from './expoSpeechCore';

/**
 * Enumerates voices before use; errors propagate. Expo stop() is global to its speech queue,
 * so the scheduler must have exclusive ownership of Expo speech while active.
 */
export function createExpoSpeechAdapter() {
  return makeExpoSpeechAdapter(Speech);
}
