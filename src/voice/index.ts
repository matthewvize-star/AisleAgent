export { SpeechScheduler, ITEM_COOLDOWN_MS, SPEECH_GAP_MS, MAX_SPEECH_AGE_MS } from './scheduler';
export type { SpeechAudioAdapter, SpeechClock, SpeechResult } from './scheduler';
export { phraseFor } from './phrases';
export type { SpeechEvent } from './phrases';
export { createExpoSpeechAdapter } from './expoSpeechAdapter';
export { selectBritishVoice } from './voiceSelection';
export type { AvailableVoice } from './voiceSelection';
