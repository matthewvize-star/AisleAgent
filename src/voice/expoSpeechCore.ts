import type { SpeechOptions, Voice } from 'expo-speech';
import type { SpeechAudioAdapter } from './scheduler';
import { selectBritishVoice } from './voiceSelection';

export interface ExpoSpeechApi {
  getAvailableVoicesAsync(): Promise<Voice[]>;
  speak(text: string, options?: SpeechOptions): void;
  stop(): Promise<void>;
}

/** No audio session, mixing or ducking policy is configured here. */
export async function makeExpoSpeechAdapter(speech: ExpoSpeechApi): Promise<SpeechAudioAdapter> {
  const voice = selectBritishVoice(await speech.getAvailableVoicesAsync());
  return {
    speak: (text) => new Promise<void>((resolve, reject) => {
      speech.speak(text, {
        language: 'en-GB',
        ...(voice ? { voice: voice.identifier } : {}),
        onDone: resolve,
        onStopped: resolve,
        onError: reject,
      });
    }),
    stop: () => speech.stop(),
  };
}
