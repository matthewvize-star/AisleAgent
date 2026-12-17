# AisleMate

AisleMate is an offline-first, cross-platform shopping app built with React
Native, TypeScript, and Expo. The first milestone establishes local list
creation and editing, isolated list aggregates, and a versioned SQLite schema.

## Development setup

Use Node.js 20 or newer. Install dependencies, generate the native projects,
then build and run a development client:

```sh
npm install
npx expo prebuild
npm run android
# On macOS, use `npm run ios` for iOS.
```

For subsequent JavaScript-only changes, start Metro with:

```sh
npm run start
```

The app uses Expo's development client rather than Expo Go. Rebuild the native
client after changing native modules or app configuration.

## Local checks

```sh
npm run typecheck
npm test
```

The SQLite database is stored on the device as `aislemate.db`. Versioned
migrations preserve existing records; deleting a list cascades only to its own
items. Store selection, product lookups, maps, recipes, and camera detection are
planned milestones and are not implemented yet.
