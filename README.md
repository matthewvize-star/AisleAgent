# AisleMate

AisleMate is an offline-first, cross-platform shopping app built with React
Native, TypeScript, and Expo. The first milestone establishes local list
creation and editing, isolated list aggregates, and a versioned SQLite schema.
The current changes are in progress and have not been verified on Android.

## Test on a phone or tablet without a computer

The easiest route is an Android APK built by Expo's cloud service, using
GitHub Codespaces as the browser-based terminal:

1. Open this repository on GitHub in your phone/tablet browser and choose
   **Code → Codespaces → Create codespace on main**.
2. In the Codespaces terminal, switch to the in-progress branch and sign in to
   Expo and link the project once:

   ```sh
   git switch copilot/aislemate-plan-store-20261218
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

The map requires a separate Android Maps SDK key, and nearby store search
requires a deployed Places proxy. See [Places proxy setup](places-proxy/README.md).
Checklists below include future work; an unchecked item does not imply that
the feature has been implemented.

### Milestone 1 device checklist

- [ ] Launch the development client on a physical Android arm64 device.
- [ ] Select a store, create a named list, review its items, and save it.
- [ ] Create a Christmas-template list and check its quantities and notes.
- [ ] Add a listed product and a manual item, assigning each to an aisle.
- [ ] Edit the list in PLAN and confirm camera and voice are absent.
- [ ] Start SHOP, tick items, and confirm other lists remain unchanged.
- [ ] Restart the app and confirm stores, lists, quantities, and ticks persist.
- [ ] Upgrade an existing installation and confirm its lists remain intact.

### Milestone 2 device checklist

- [ ] Start SHOP and follow aisles in the selected store's walk order.
- [ ] Try Next with items unticked; check the warning and quantities.
- [ ] Tick the remaining items, advance, go back, and check progress.
- [ ] Open, drag, resize, and close the camera while the checklist remains usable.

### Milestone 3 device checklist

- [ ] Scan a label offline and confirm a matching unticked item is offered.
- [ ] Confirm an item is ticked only after approval, including the quantity prompt.
- [ ] Check the loading, scanning, hit, miss, and error states.
- [ ] Switch lists and confirm scans cannot change another list.

### Milestone 4 device checklist

- [ ] Paste a list with headings, quantities, units, and a dozen.
- [ ] Review matches and fix an unmatched line before saving.
- [ ] Confirm duplicates are merged only within the target list.

### Milestone 5 device checklist

- [ ] Switch a list's store and review its remapped aisles and stock information.
- [ ] Add a correction and verify it applies only to the selected store.
- [ ] Confirm other lists and their ticks remain unchanged.

### Milestone 6 device checklist

- [ ] Grant location access and select a nearby store on the map.
- [ ] Check displayed distances and the saved-store offline fallback.
- [ ] Confirm the Places key remains on the configured proxy.

### Milestone 7 device checklist

- [ ] Enable and disable voice in SHOP and confirm PLAN remains silent.
- [ ] Try an aisle nag and confirm the correct remaining items are spoken.
- [ ] Check voice cooldowns and Bluetooth/audio behavior on the device.

### Milestone 8 device checklist

- [ ] Detect a supported loose item and confirm the suggested item manually.
- [ ] Verify tracking and fusion reject brief or conflicting detections.
- [ ] Record precision and recall using representative aisle video.

### Milestone 9 device checklist

- [ ] Walk between aisles and check that changes require stable evidence.
- [ ] Leave an aisle with items outstanding and hear the remaining items.
- [ ] Verify manual navigation and its nag still work.

### Milestone 10 device checklist

- [ ] Search and select a recipe, change servings, and review ingredients.
- [ ] Add it to the intended list and check matching and deduplication.

### Milestone 11 device checklist

- [ ] Run each supported voice command offline in SHOP mode.
- [ ] Verify commands affect only the active list and report errors.

### Milestone 12 device checklist

- [ ] Measure processed-frame latency, FPS, heat, and battery drain.
- [ ] Verify thermal throttling and that no camera frames leave the device.

The SQLite database is stored on the device as `aislemate.db`. Versioned
migrations preserve existing records; deleting a list cascades only to its own
items and their aliases. In PLAN, use **Manage OCR aliases** on an item to add
or remove alternative package text. Aliases are stored locally for that item
and list and used for SHOP OCR suggestions, which still require confirmation.
Android on-device OCR suggestions are wired in SHOP but have not yet
been built or tested on a device; see [OCR details](src/detection/README.md).
Visual product recognition and offline voice commands are not yet available.
Recipes can be added during list creation or reviewed and added to an existing
PLAN list. Search uses TheMealDB over the network; production licensing and API
requirements must be verified before release.
Camera preview and Expo's device speech are available in SHOP. Store stock is
unknown unless a provider has verified data. Aisle corrections currently stay
on this device; no shared crowd-sourcing service is deployed.

Apple's MobileCLIP-S0 weights are licensed for research rather than product
development. Apache-2.0 SigLIP and OWL-ViT artifacts are registered as
candidates, but their Android TFLite conversion and runtimes have not been
validated; both remain unavailable. Object detection and image verification
are not yet implemented.
