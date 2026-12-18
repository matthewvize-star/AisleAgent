import assert from 'node:assert/strict';
import test from 'node:test';
import { fuseSignals, TemporalFusion } from '../src/detection/fusion';
import { ByteTrackLite, intersectionOverUnion } from '../src/detection/tracking';

const signals = (score: number) => ({ clip: score, det: score, ocr: score });

test('fusion uses configured weights without renormalizing missing signals', () => {
  assert.ok(Math.abs(fuseSignals({ clip: 0.8, det: 0.5, ocr: 0.25 }).score! - 0.6) < 1e-12);
  assert.deepEqual(fuseSignals({ clip: 1 }), { score: 0.5, missing: ['det', 'ocr'], status: 'partial' });
  assert.deepEqual(fuseSignals({}), { score: null, missing: ['clip', 'det', 'ocr'], status: 'missing' });
  assert.equal(fuseSignals({ clip: 1, det: 0, ocr: 0 }, { clip: 0.2, det: 0.3, ocr: 0.5 }).score, 0.2);
  assert.throws(() => fuseSignals({ clip: NaN }), /Invalid/);
  assert.throws(() => fuseSignals({}, { clip: 1, det: 1, ocr: 0 }), /Weights/);
});

test('four of six and inclusive enter/exit thresholds preserve per-item history', () => {
  const fusion = new TemporalFusion();
  const frame = (a: number, b = 0) => fusion.processFrame('one', [
    { itemId: 'a', signals: signals(a) }, { itemId: 'b', signals: signals(b) },
  ]);
  for (let i = 0; i < 3; i++) assert.equal(frame(0.6)[0].active, false);
  assert.equal(frame(0.6)[0].active, true);
  assert.equal(frame(0.4)[0].active, true);
  assert.equal(frame(0.4)[0].active, true);
  assert.equal(frame(0.4)[0].active, true);
  assert.equal(frame(0.399)[0].active, true);
  assert.equal(frame(0.399)[0].active, true);
  assert.equal(frame(0.399)[0].active, false);
  assert.equal(fusion.snapshot()[1].active, false);
});

test('values just below thresholds do not count as evidence', () => {
  const fusion = new TemporalFusion();
  for (let i = 0; i < 6; i++) {
    assert.equal(fusion.processFrame('one', [{ itemId: 'a', signals: signals(0.599999) }])[0].active, false);
  }
  for (let i = 0; i < 4; i++) fusion.processFrame('one', [{ itemId: 'a', signals: signals(0.6) }]);
  for (let i = 0; i < 3; i++) {
    const state = fusion.processFrame('one', [{ itemId: 'a', signals: signals(0.399999) }])[0];
    assert.equal(state.active, i < 2);
  }
});

test('missing and omitted observations age independently, are bounded, and reset on list change', () => {
  const fusion = new TemporalFusion({ maxStaleFrames: 2, maxItems: 2 });
  for (let i = 0; i < 4; i++) fusion.processFrame('one', [{ itemId: 'a', signals: signals(1) }]);
  const partial = fusion.processFrame('one', [{ itemId: 'b', signals: {} }]);
  assert.equal(partial[0].active, true);
  assert.equal(partial[0].status, 'missing');
  assert.equal(partial[0].staleFrames, 1);
  assert.throws(() => fusion.processFrame('one', [{ itemId: 'b', signals: {} }, { itemId: 'c', signals: {} }]), /limit/);
  assert.equal(fusion.snapshot()[0].staleFrames, 1);
  fusion.processFrame('one', [{ itemId: 'b', signals: {} }]);
  assert.deepEqual(fusion.processFrame('one', [{ itemId: 'b', signals: {} }]).map((s) => s.itemId), ['b']);
  assert.equal(fusion.processFrame('two', [{ itemId: 'a', signals: signals(1) }])[0].active, false);
  fusion.reset();
  assert.deepEqual(fusion.snapshot(), []);
});

const detection = (x: number, confidence: number) => ({ box: { x, y: 0, width: 10, height: 10 }, confidence });

test('tracking associates high then low confidence boxes, handles misses and resets by list', () => {
  const tracker = new ByteTrackLite({ maxMissedFrames: 2 });
  assert.equal(intersectionOverUnion(detection(0, 1).box, detection(0, 1).box), 1);
  assert.deepEqual(tracker.processFrame('one', [detection(0, 0.59)]), []);
  const first = tracker.processFrame('one', [detection(0, 0.6), detection(30, 0.9)]);
  assert.equal(first.length, 2);
  const next = tracker.processFrame('one', [detection(1, 0.1), detection(31, 0.6), detection(80, 0.2)]);
  assert.deepEqual(next.map((t) => t.id), first.map((t) => t.id));
  assert.ok(next.every((t) => t.observed && t.missedFrames === 0));
  assert.equal(next[0].confidence, 0.1);
  assert.equal(tracker.processFrame('one', [])[0].missedFrames, 1);
  assert.equal(tracker.processFrame('one', [])[0].missedFrames, 2);
  assert.deepEqual(tracker.processFrame('one', []), []);
  const changed = tracker.processFrame('two', [detection(1, 0.6)]);
  assert.notEqual(changed[0].id, first[0].id);
  tracker.reset();
  assert.deepEqual(tracker.snapshot(), []);
});

test('high confidence gets first association and snapshots do not mutate tracking state', () => {
  const tracker = new ByteTrackLite({ maxTracks: 1 });
  const original = tracker.processFrame('one', [detection(0, 0.8), detection(100, 0.9)]);
  assert.equal(original.length, 1);
  const result = tracker.processFrame('one', [detection(0, 0.2), detection(1, 0.9)]);
  assert.equal(result[0].box.x, 1);
  result[0].box.x = 100;
  assert.equal(tracker.snapshot()[0].box.x, 1);
  assert.throws(() => tracker.processFrame('two', [detection(0, NaN)]), /Invalid/);
  assert.equal(tracker.snapshot()[0].id, original[0].id);
});
