import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

const withWorkManagerKeepRules = require('../plugins/withWorkManagerKeepRules');

test('Android prebuild preserves WorkManager constructors without duplicating rules', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'aislemate-android-rules-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'app'));
  const file = path.join(root, 'app', 'proguard-rules.pro');
  await writeFile(file, '# Existing app rules\n');

  const config = withWorkManagerKeepRules({ name: 'test', slug: 'test' });
  const mod = { modRequest: { platformProjectRoot: root } };
  await config.mods.android.dangerous(mod);
  const first = await readFile(file, 'utf8');
  await config.mods.android.dangerous(mod);
  const second = await readFile(file, 'utf8');

  assert.equal(first, second);
  assert.match(second, /^# Existing app rules$/m);
  for (const rule of [
    '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
    '-keep class * extends androidx.work.InputMerger { <init>(); }',
  ]) {
    assert.equal(second.split('\n').filter((line) => line === rule).length, 1);
  }
});
