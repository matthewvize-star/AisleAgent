# AisleMate

AisleMate is an offline-first, cross-platform shopping app built with React
Native, TypeScript, and Expo. The first milestone establishes local list
creation and editing, isolated list aggregates, and a versioned SQLite schema.

## Test on a phone or tablet without a computer

The easiest route is an Android APK built by Expo's cloud service, using
GitHub Codespaces as the browser-based terminal:

1. Open this repository on GitHub in your phone/tablet browser and choose
   **Code → Codespaces → Create codespace on main**.
2. In the Codespaces terminal, sign in to Expo and link the project once:

   ```sh
   npx eas-cli login
   npx eas-cli init
   ```

3. Build a directly installable Android preview APK:

   ```sh
   npx eas-cli build --platform android --profile preview
   ```

4. Open the finished build link on the Android phone/tablet and install the APK.
   Android may ask you to allow installation from the browser.

The first build asks Expo to create an EAS project and may prompt you to
configure Android signing; choose the generated Expo credentials. EAS currently
offers a free build allowance, subject to its account limits. Codespaces also
has separate usage limits.

iOS device installation has additional Apple provisioning requirements and
generally requires a paid Apple Developer account. The same `preview` profile
can be used with `--platform ios` after configuring Apple credentials.

For code changes, reopen the Codespace, edit the app, and run another cloud
build. Expo Go is not used because AisleMate uses a development-client/native
app setup.

## Local checks

```sh
npm run typecheck
npm test
```

## Android development client

After linking the project to EAS and configuring Android signing, build an
installable development client with:

```sh
npx eas-cli build --platform android --profile development
```

Install the resulting APK on a physical arm64 Android device, then start the
development server with `npm start` and connect from the development client.
An EAS build or local tests alone do not verify device behavior.

### Milestone 1 device checklist

- [ ] Launch the development client on a physical Android arm64 device.
- [ ] Select a store, create a named list, review its items, and save it.
- [ ] Create a Christmas-template list and check its quantities and notes.
- [ ] Add a listed product and a manual item, assigning each to an aisle.
- [ ] Edit the list in PLAN and confirm camera and voice are absent.
- [ ] Start SHOP, tick items, and confirm other lists remain unchanged.
- [ ] Restart the app and confirm stores, lists, quantities, and ticks persist.
- [ ] Upgrade an existing installation and confirm its lists remain intact.

The SQLite database is stored on the device as `aislemate.db`. Versioned
migrations preserve existing records; deleting a list cascades only to its own
items. Product recognition, recipes, and the guided aisle tour are not yet
available in the new PLAN/SHOP flow.
