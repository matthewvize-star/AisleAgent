import assert from 'node:assert/strict';
import test from 'node:test';
import { createModelRegistry, ModelRegistry, type ModelMetadata } from '../src/models';

const available: ModelMetadata = {
  id: 'custom', name: 'Custom', role: 'embedding', capabilities: ['embeddings'],
  license: { name: 'Test license', url: 'https://example.com/license', verifiedForArtifact: true },
  availability: 'available',
};

test('candidates disclose unavailable artifacts and the restricted alternatives', async () => {
  const registry = createModelRegistry();
  assert.deepEqual(registry.list().map((entry) => entry.id), ['yolo-world-s', 'clip-embedding', 'yolox', 'rt-detr']);
  assert.ok(registry.list().every((entry) => entry.availability === 'unavailable' && !entry.license.verifiedForArtifact));
  assert.match(registry.get('yolo-world-s')!.unavailableReason!, /AGPL/);
  assert.match(registry.get('clip-embedding')!.unavailableReason!, /product development/);
  await assert.rejects(registry.run('yolo-world-s', {}), /unavailable/);
});

test('registry replaces runtime and metadata atomically and protects copies', async () => {
  const registry = new ModelRegistry();
  assert.throws(() => registry.register(available), /runtime/);
  assert.throws(() => registry.register({ ...available, license: { ...available.license, verifiedForArtifact: false } }, { run: async () => 1 }), /license/);
  registry.register(available, { run: async () => 1 });
  assert.equal(await registry.run('custom', null), 1);
  registry.get('custom')!.license.name = 'mutated';
  assert.equal(registry.get('custom')!.license.name, 'Test license');
  registry.register({ ...available, name: 'Replacement' }, { run: async () => 2 });
  assert.equal(await registry.run('custom', null), 2);
  registry.register(available, { run: async (input: number) => input * 2 });
  assert.equal(await registry.run<number, number>('custom', 3), 6);
  registry.register({ ...available, availability: 'unavailable', unavailableReason: 'removed' });
  await assert.rejects(registry.run('custom', null), /unavailable/);
  assert.equal(registry.remove('custom'), true);
  assert.equal(registry.get('custom'), undefined);
});
