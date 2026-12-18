export interface AvailableVoice {
  identifier: string;
  name: string;
  language: string;
  quality: string;
}

/** Prefer named natural/neural voices, then enhanced quality, within en-GB only. */
export function selectBritishVoice<T extends AvailableVoice>(voices: readonly T[]): T | undefined {
  return voices.filter((voice) => /^en[-_]gb$/i.test(voice.language)).reduce<T | undefined>((best, voice) => {
    const score = (v: T) => (/natural|neural/i.test(`${v.name} ${v.identifier}`) ? 2 : 0)
      + (/enhanced/i.test(v.quality) ? 1 : 0);
    return !best || score(voice) > score(best) ? voice : best;
  }, undefined);
}
