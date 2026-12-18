const fs = require('node:fs/promises');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const rules = [
  '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
  '-keep class * extends androidx.work.InputMerger { <init>(); }',
];

module.exports = function withWorkManagerKeepRules(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const file = path.join(mod.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const contents = await fs.readFile(file, 'utf8');
      const missing = rules.filter((rule) => !contents.split(/\r?\n/).some((line) => line.trim() === rule));

      if (missing.length > 0) {
        await fs.writeFile(file, `${contents.trimEnd()}\n\n${missing.join('\n')}\n`);
      }

      return mod;
    },
  ]);
};
