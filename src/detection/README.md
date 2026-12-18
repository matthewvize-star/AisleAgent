# Detection status

The matcher and scan-session state return suggestions only, never tick items.
Aliases from `ItemAliases` are scoped by list ID and item ID. Christmas seed
aliases include broad terms, so every hit needs confirmation. Before a
user-confirmed action, call `confirmDetectionCandidate` with current items;
the repository must enforce list ownership. Barcode priority is not available.

## Android OCR: implemented, not yet built or wired

`native-prototypes/aislemate-ocr` is an unbuilt Expo Android module that registers the
`aislemateOcr` VisionCamera frame processor during Expo module initialization.
It is intentionally outside Expo's local-module autolinking directory until its
native dependencies and build are validated. The adapter forces native module
loading before looking up that plugin. Registration uses
VisionCamera 4.7.3's installed `FrameProcessorPluginRegistry` API, and result
maps are converted by its JNI bridge. The module uses
`com.google.mlkit:text-recognition:16.0.1`, Google's
[bundled Latin-script model](https://developers.google.com/ml-kit/vision/text-recognition/v2/android),
not the downloadable Play Services model. The implementation uses ML Kit
on-device and does not upload frames or text. The local module's `NOTICE` and
`UPSTREAM-LICENSE.txt` credit the MIT-licensed
[`@bear-block/vision-camera-ocr` 4.0.3](https://github.com/bear-block/vision-camera-ocr),
whose published implementation informed it. Installing that package is not
required.

The adapter calls the synchronous native plugin inside VisionCamera's `runAsync`.
The installed `runAsync` implementation retains the frame until the callback
returns and serializes work, dropping frames while busy. The plugin waits for
ML Kit to finish; if interrupted, it continues waiting and restores the
interrupt flag afterwards, so it does not release a frame in active use. A
hung ML Kit task can therefore stall further OCR. Do not call the native plugin
on the camera thread. Results explicitly distinguish successful text, including
an empty string (`kind: 'scan'`), from failures (`kind: 'error'`). Only scans
may be passed to `recordDetectionScan`; failures and dropped frames are not
misses. Two consecutive successful unmatched scans, including empty scans,
produce the miss state.

`onResult` must be a worklet-safe callback such as a memoized
`Worklets.createRunOnJS(...)`; pass the returned frame callback into
`useFrameProcessor`, with appropriate React dependencies, and ignore results
from a stopped session or a previously active list. No OCR UI is wired.

### Integration and validation prerequisites

- Add `react-native-worklets-core@1.6.3`, retain
  `react-native-vision-camera@4.7.3`, and ensure native autolinking is enabled.
- Move the prototype into Expo's `modules/` directory to enable autolinking.
- Configure `react-native-worklets-core/plugin` in Babel; enable VisionCamera
  frame processors (the Expo plugin supports `enableFrameProcessors: true`).
- Prebuild and rebuild a custom development client; Expo Go cannot load this
  native code. The local module includes its ML Kit and CameraX dependencies.
- The resolver, TypeScript logic, and interruption-wait JVM helper were checked
  locally. The Android SDK, native worklets dependency and Gradle build are not
  available here: this code has **not** been compiled or run on Android. Verify
  new-architecture compatibility, registration timing, offline model, camera
  rotation, cancellation/lifecycle, permission handling, and backpressure in a
  native build and on a physical Android device before exposing this feature.
  No iOS implementation is provided.
