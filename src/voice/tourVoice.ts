import { MAX_SPEECH_AGE_MS, SpeechScheduler, type SpeechAudioAdapter } from './scheduler';
import type { SpeechEvent } from './phrases';

/** Serialises Expo's global stop against subsequent SHOP sessions. */
export class TourVoiceController {
  private scope?: symbol;
  private generation = 0;
  private scheduler?: SpeechScheduler;
  private stopping: Promise<void> = Promise.resolve();
  private waiting: Array<{ event: SpeechEvent; createdAt: number }> = [];
  private stopFailed = false;
  private reportedErrors = new WeakSet<object>();

  constructor(
    private readonly createAudio: () => Promise<SpeechAudioAdapter>,
    private readonly onError: (error: unknown) => void,
  ) {}

  async enable(scope: symbol): Promise<boolean> {
    this.close();
    this.scope = scope;
    const generation = this.generation;
    await this.stopping;
    if (!this.isCurrent(scope, generation)) return false;
    if (this.stopFailed) { this.close(); return false; }
    try {
      const audio = await this.createAudio();
      if (!this.isCurrent(scope, generation)) return false;
      this.scheduler = new SpeechScheduler(audio);
      for (const entry of this.waiting.splice(0)) this.submit(entry.event, entry.createdAt);
      return true;
    } catch (error) {
      if (this.isCurrent(scope, generation)) this.close();
      this.report(error);
      return false;
    }
  }

  disable(scope: symbol): void {
    if (this.scope === scope) this.close();
  }

  enqueue(scope: symbol, event: SpeechEvent): void {
    if (this.scope !== scope) return;
    const now = Date.now();
    if (!this.scheduler) {
      this.waiting = this.waiting.filter((entry) => now - entry.createdAt <= MAX_SPEECH_AGE_MS);
      this.waiting.push({ event, createdAt: now });
      return;
    }
    this.submit(event, now);
  }

  private submit(event: SpeechEvent, createdAt: number): void {
    void this.scheduler!.enqueue(event, createdAt).catch((error: unknown) => this.report(error));
  }

  private isCurrent(scope: symbol, generation: number): boolean {
    return this.scope === scope && this.generation === generation;
  }

  private close(): void {
    this.generation++;
    this.scope = undefined;
    this.waiting = [];
    const scheduler = this.scheduler;
    this.scheduler = undefined;
    if (!scheduler) return;
    this.stopping = scheduler.stop().catch((error: unknown) => {
      this.stopFailed = true;
      this.report(error);
    });
  }

  private report(error: unknown): void {
    if (error !== null && (typeof error === 'object' || typeof error === 'function')) {
      if (this.reportedErrors.has(error)) return;
      this.reportedErrors.add(error);
    }
    this.onError(error);
  }
}
