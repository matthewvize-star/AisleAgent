import assert from 'node:assert/strict';
import test from 'node:test';
import { SpeechScheduler, type SpeechAudioAdapter, type SpeechClock } from '../src/voice/scheduler';
import { phraseFor, type SpeechEvent } from '../src/voice/phrases';
import { makeExpoSpeechAdapter } from '../src/voice/expoSpeechCore';
import { selectBritishVoice } from '../src/voice/voiceSelection';
import { TourVoiceController } from '../src/voice/tourVoice';
import type { SpeechOptions, Voice } from 'expo-speech';

class FakeClock implements SpeechClock {
  time = 0;
  nextId = 0;
  timers = new Map<number, { at: number; callback: () => void }>();
  now = () => this.time;
  setTimeout = (callback: () => void, delay: number) => {
    const id = this.nextId++;
    this.timers.set(id, { at: this.time + delay, callback });
    return id;
  };
  clearTimeout = (handle: unknown) => { this.timers.delete(handle as number); };
  advance(ms: number) {
    const target = this.time + ms;
    while (true) {
      const next = [...this.timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > target) break;
      this.time = next[1].at;
      this.timers.delete(next[0]);
      next[1].callback();
    }
    this.time = target;
  }
}

class FakeAudio implements SpeechAudioAdapter {
  texts: string[] = [];
  pending: { resolve: () => void; reject: (error: Error) => void }[] = [];
  stops = 0;
  speak = (text: string) => {
    this.texts.push(text);
    return new Promise<void>((resolve, reject) => this.pending.push({ resolve, reject }));
  };
  stop = async () => { this.stops++; this.pending.shift()?.resolve(); };
  finish() { this.pending.shift()!.resolve(); }
}

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const item = (type: 'missed-item' | 'passed-item', itemId: string): SpeechEvent => ({ type, itemId, itemName: itemId });
const correction = (itemId: string): SpeechEvent => ({ type: 'correction', itemId, itemName: itemId, correction: 'try another aisle' });
const chatter: SpeechEvent = { type: 'chatter' };

test('priority and FIFO apply to waiting utterances with silence between completions', async () => {
  const clock = new FakeClock(), audio = new FakeAudio();
  const scheduler = new SpeechScheduler(audio, clock, () => 0);
  const first = scheduler.enqueue(chatter);
  const low = scheduler.enqueue(chatter);
  const missed = scheduler.enqueue(item('missed-item', 'milk'));
  const high = scheduler.enqueue(correction('eggs'));
  const high2 = scheduler.enqueue(correction('bread'));
  audio.finish(); await flush();
  assert.equal(await first, 'spoken');
  clock.advance(1199); assert.equal(audio.texts.length, 1);
  clock.advance(1); assert.match(audio.texts[1], /eggs/);
  const passed = scheduler.enqueue(item('passed-item', 'tea'));
  audio.finish(); await flush();
  clock.advance(1200); assert.match(audio.texts[2], /bread/);
  audio.finish(); await flush();
  clock.advance(1200); assert.match(audio.texts[3], /milk/);
  audio.finish(); await flush();
  clock.advance(1200); assert.match(audio.texts[4], /tea/);
  audio.finish(); await flush();
  clock.advance(1200); assert.equal(await low, 'expired');
  assert.deepEqual(await Promise.all([high, high2, missed, passed]), ['spoken', 'spoken', 'spoken', 'spoken']);
  await scheduler.stop();
});

test('queued requests are checked for cooldown and age at dispatch', async () => {
  const clock = new FakeClock(), audio = new FakeAudio();
  const scheduler = new SpeechScheduler(audio, clock, () => 0);
  const first = scheduler.enqueue(item('missed-item', 'milk'));
  const same = scheduler.enqueue(correction('milk'));
  const stale = scheduler.enqueue(item('passed-item', 'tea'));
  clock.advance(4001);
  audio.finish(); await flush();
  assert.equal(await first, 'spoken');
  assert.equal(await same, 'expired');
  assert.equal(await stale, 'expired');
  const cooling = scheduler.enqueue(item('passed-item', 'milk'));
  assert.equal(await cooling, 'cooldown');
  clock.advance(15999);
  const afterCooldown = scheduler.enqueue(item('missed-item', 'milk'));
  assert.match(audio.texts[1], /milk/);
  audio.finish(); await flush();
  assert.equal(await afterCooldown, 'spoken');
  await scheduler.stop();
});

test('queued same item is dropped after another event starts, and waiting requests can expire', async () => {
  const clock = new FakeClock(), audio = new FakeAudio();
  const scheduler = new SpeechScheduler(audio, clock, () => 0);
  const active = scheduler.enqueue(chatter);
  const firstItem = scheduler.enqueue(item('missed-item', 'milk'));
  const secondItem = scheduler.enqueue(item('passed-item', 'milk'));
  clock.advance(4000);
  audio.finish(); await flush();
  clock.advance(1200);
  assert.equal(await firstItem, 'expired');
  assert.equal(await secondItem, 'expired');
  const boundary = scheduler.enqueue(item('missed-item', 'milk'));
  const queuedSame = scheduler.enqueue(item('passed-item', 'milk'));
  audio.finish(); await flush();
  assert.equal(await boundary, 'spoken');
  assert.equal(await queuedSame, 'cooldown');
  assert.equal(await active, 'spoken');
  await scheduler.stop();
});

test('a request exactly four seconds old can start', async () => {
  const clock = new FakeClock(), audio = new FakeAudio();
  const scheduler = new SpeechScheduler(audio, clock, () => 0);
  const active = scheduler.enqueue(chatter);
  const boundary = scheduler.enqueue(item('missed-item', 'milk'));
  clock.advance(2800); audio.finish(); await flush();
  clock.advance(1200); assert.equal(audio.texts.length, 2);
  audio.finish(); await flush();
  assert.equal(await boundary, 'spoken');
  assert.equal(await active, 'spoken');
  await scheduler.stop();
});

test('time spent initializing audio counts towards speech expiry', async () => {
  const clock = new FakeClock(), audio = new FakeAudio();
  const scheduler = new SpeechScheduler(audio, clock);
  clock.advance(4001);
  assert.equal(await scheduler.enqueue(chatter, 0), 'expired');
  assert.equal(audio.texts.length, 0);
  await scheduler.stop();
});

test('stop cancels active and queued speech, clears timers, is idempotent and terminal', async () => {
  const clock = new FakeClock(), audio = new FakeAudio();
  const scheduler = new SpeechScheduler(audio, clock);
  const active = scheduler.enqueue(chatter);
  const queued = scheduler.enqueue(item('missed-item', 'milk'));
  const stopping = scheduler.stop();
  assert.equal(scheduler.stop(), stopping);
  await stopping;
  assert.equal(await active, 'cancelled');
  assert.equal(await queued, 'cancelled');
  assert.equal(audio.stops, 1);
  await flush();
  assert.equal(clock.timers.size, 0);
  await assert.rejects(scheduler.enqueue(chatter), /stopped/);
  const other = new SpeechScheduler(audio, clock);
  const first = other.enqueue(chatter);
  audio.finish(); await flush(); await first;
  const waiting = other.enqueue(chatter);
  assert.equal(clock.timers.size, 1);
  await other.stop();
  assert.equal(await waiting, 'cancelled');
  assert.equal(clock.timers.size, 0);
});

test('speech and stop failures propagate without wedging subsequent speech', async () => {
  const clock = new FakeClock(), audio = new FakeAudio();
  const scheduler = new SpeechScheduler(audio, clock, () => 0);
  const failed = scheduler.enqueue(chatter);
  const next = scheduler.enqueue(item('missed-item', 'milk'));
  const error = new Error('speech failed');
  audio.pending.shift()!.reject(error);
  await assert.rejects(failed, error); await flush();
  clock.advance(1200); audio.finish(); await flush();
  assert.equal(await next, 'spoken');
  await scheduler.stop();
  const stopError = new Error('stop failed');
  const broken = new SpeechScheduler({ speak: () => new Promise(() => {}), stop: async () => { throw stopError; } }, clock);
  const active = broken.enqueue(chatter);
  const activeRejection = assert.rejects(active, stopError);
  await assert.rejects(broken.stop(), stopError);
  await activeRejection;

  const lateError = new Error('speech failed during stop');
  let failSpeech!: (error: Error) => void;
  const failing = new SpeechScheduler({
    speak: () => new Promise((_resolve, reject) => { failSpeech = reject; }),
    stop: async () => { failSpeech(lateError); },
  }, clock);
  const interrupted = failing.enqueue(chatter);
  const interruptedRejection = assert.rejects(interrupted, lateError);
  await assert.rejects(failing.stop(), lateError);
  await interruptedRejection;
});

test('each event has at least five distinct deterministic phrases', () => {
  for (const event of [correction('milk'), item('missed-item', 'milk'), item('passed-item', 'milk'), chatter, { type: 'missed-items', items: [{ itemId: 'milk', description: '2 milk' }] } as const, { type: 'aisle-complete', aisleLabel: 'Dairy' } as const]) {
    const phrases = new Set(Array.from({ length: 5 }, (_, i) => phraseFor(event, () => i / 5)));
    assert.equal(phrases.size, 5);
    if ('itemName' in event) for (const phrase of phrases) assert.match(phrase, /milk/);
  }
  assert.throws(() => phraseFor(chatter, () => 1), RangeError);
});

test('multi-item nag observes per-item cooldown and reads every quantity', async () => {
  const clock = new FakeClock(), audio = new FakeAudio();
  const scheduler = new SpeechScheduler(audio, clock, () => 0);
  const nag: SpeechEvent = { type: 'missed-items', items: [{ itemId: 'milk', description: '2 milk' }, { itemId: 'tea', description: '3 boxes tea' }] };
  const result = scheduler.enqueue(nag);
  assert.match(audio.texts[0], /2 milk/);
  assert.match(audio.texts[0], /3 boxes tea/);
  audio.finish(); await flush();
  assert.equal(await result, 'spoken');
  assert.equal(await scheduler.enqueue(item('missed-item', 'tea')), 'cooldown');
  assert.equal(await scheduler.enqueue({ type: 'missed-items', items: [{ itemId: 'tea', description: 'tea' }, { itemId: 'bread', description: 'bread' }] }), 'cooldown');
  await scheduler.stop();
});

test('SHOP voice discards stale initialization and old callbacks, and serializes stop before reentry', async () => {
  const first = new FakeAudio(), second = new FakeAudio();
  const errors: unknown[] = [];
  let resolveInitial!: (adapter: SpeechAudioAdapter) => void;
  let createCount = 0;
  const controller = new TourVoiceController(() => {
    createCount++;
    if (createCount === 1) return new Promise((resolve) => { resolveInitial = resolve; });
    return Promise.resolve(createCount === 2 ? first : second);
  }, (error) => errors.push(error));
  const old = Symbol('old shop'), current = Symbol('same list, new shop');
  const abandoned = controller.enable(old);
  await flush();
  controller.enqueue(old, chatter);
  controller.disable(old);
  resolveInitial(first);
  assert.equal(await abandoned, false);
  assert.equal(await controller.enable(current), true);
  controller.enqueue(old, chatter);
  assert.equal(first.texts.length, 0);
  controller.enqueue(current, chatter);
  assert.equal(first.texts.length, 1);
  let finishStop!: () => void;
  first.stop = () => new Promise((resolve) => { finishStop = () => { first.finish(); resolve(); }; });
  controller.disable(current);
  const next = Symbol('next shop');
  const enablingNext = controller.enable(next);
  await flush();
  assert.equal(createCount, 2);
  controller.disable(current);
  finishStop();
  assert.equal(await enablingNext, true);
  controller.enqueue(current, chatter);
  assert.equal(second.texts.length, 0);
  controller.enqueue(next, chatter);
  assert.equal(second.texts.length, 1);
  controller.disable(next);
  await flush();
  assert.deepEqual(errors, []);
});

test('SHOP voice retains a fresh event during initialization', async () => {
  const audio = new FakeAudio();
  let resolveAudio!: (adapter: SpeechAudioAdapter) => void;
  const controller = new TourVoiceController(() => new Promise((resolve) => { resolveAudio = resolve; }), (error) => { throw error; });
  const scope = Symbol('shop');
  const enabled = controller.enable(scope);
  await flush();
  controller.enqueue(scope, { type: 'aisle-complete', aisleLabel: 'Dairy' });
  resolveAudio(audio);
  assert.equal(await enabled, true);
  assert.match(audio.texts[0], /Dairy/);
  controller.disable(scope);
  await flush();
});

test('SHOP voice surfaces initialization, speech and stop failures and blocks unsafe restart', async () => {
  const errors: unknown[] = [];
  const initError = new Error('voice enumeration failed');
  const failedInit = new TourVoiceController(async () => { throw initError; }, (error) => errors.push(error));
  assert.equal(await failedInit.enable(Symbol('init')), false);
  assert.equal(errors.length, 1);
  assert.equal(errors[0], initError);
  const audio = new FakeAudio();
  const controller = new TourVoiceController(async () => audio, (error) => errors.push(error));
  const scope = Symbol('shop');
  assert.equal(await controller.enable(scope), true);
  controller.enqueue(scope, chatter);
  const speechError = new Error('voice output failed');
  audio.pending.shift()!.reject(speechError);
  await flush();
  assert.ok(errors.includes(speechError));
  const stopError = new Error('voice stop failed');
  audio.stop = async () => { throw stopError; };
  // Use a fresh scheduler with an active utterance.
  controller.disable(scope);
  const next = Symbol('next');
  assert.equal(await controller.enable(next), true);
  controller.enqueue(next, chatter);
  controller.disable(next);
  await flush();
  assert.equal(errors.filter((error) => error === stopError).length, 1);
  assert.equal(await controller.enable(Symbol('restart')), false);
});

test('Expo adapter prefers natural or neural British voices and reports completion and errors', async () => {
  const voice = (identifier: string, language: string, quality = 'Default'): Voice => ({ identifier, name: identifier, language, quality: quality as Voice['quality'] });
  const voices = [voice('US neural', 'en-US'), voice('British enhanced', 'en-GB', 'Enhanced'), voice('UK Neural', 'en-gb')];
  assert.equal(selectBritishVoice(voices)?.identifier, 'UK Neural');
  assert.equal(selectBritishVoice([voices[0]]), undefined);
  let options: SpeechOptions | undefined;
  let stops = 0;
  const adapter = await makeExpoSpeechAdapter({ getAvailableVoicesAsync: async () => voices, speak: (_text, opts) => { options = opts; }, stop: async () => { stops++; } });
  const spoken = adapter.speak('hello');
  assert.equal(options?.language, 'en-GB'); assert.equal(options?.voice, 'UK Neural');
  options?.onDone?.(); await spoken;
  const failed = adapter.speak('hello');
  options?.onError?.(new Error('bad voice')); await assert.rejects(failed, /bad voice/);
  const stopped = adapter.speak('hello');
  options?.onStopped?.(); await stopped;
  await adapter.stop(); assert.equal(stops, 1);
  const fallback = await makeExpoSpeechAdapter({ getAvailableVoicesAsync: async () => [voices[0]], speak: (_text, opts) => { options = opts; }, stop: async () => {} });
  const fallbackSpeech = fallback.speak('hello');
  assert.equal(options?.language, 'en-GB'); assert.equal(options?.voice, undefined);
  options?.onDone?.(); await fallbackSpeech;
  await assert.rejects(makeExpoSpeechAdapter({ getAvailableVoicesAsync: async () => { throw new Error('enumeration failed'); }, speak: () => {}, stop: async () => {} }), /enumeration failed/);
});
