# Android OCR detection

SHOP's camera PiP is wired to the local Android VisionCamera frame processor.
This is an **unbuilt, device-unverified native integration**, not a claim that
Android OCR has been validated. Expo Go does not contain this native code.
The camera preview can be opened on other platforms, but OCR reports unavailable.

`modules/aislemate-ocr` is discovered by Expo's local-module autolinker and
registers `aislemateOcr` during native module initialization. The adapter loads
the module before looking up the plugin. It uses VisionCamera 4.7.3 and the
bundled Latin-script model `com.google.mlkit:text-recognition:16.0.1`; it does
not send frames or recognized text to a server. The module's NOTICE and license
credit the MIT-licensed `@bear-block/vision-camera-ocr` 4.0.3 implementation
that informed it. That npm package is not required.

`react-native-worklets-core` 1.6.3 is autolinked, its Babel plugin is configured,
and VisionCamera's Expo plugin enables frame processors. The worklets plugin
references additional Babel plugins by name, so they are explicit development
dependencies. Rebuild the custom development client after dependency or native
changes. Verify dependency compatibility with your Android toolchain when building.

The frame processor calls native OCR via VisionCamera's `runAsync`, which
retains the frame until the callback exits and drops frames while busy. The
native code waits for ML Kit, including through thread interruption, before
releasing it; a hung ML Kit task could stall further OCR. Successful empty text
is distinct from errors. Only completed successful scans count toward the
two-scan miss state; failures and dropped frames are not misses. The preview
shows scanning, miss, hit, and error states. Hits pause suggestions until the
shopper chooses an item or keeps scanning.

Aliases and fuzzy matches are suggestions, not product identification. A
suggestion never changes a tick. The `Tick {item}` action asks for confirmation
including the quantity; it rechecks the list, item, tick, name, quantity, and
unit before setting that item's tick, and the repository is called with the
active list ID. Results from a closed preview are ignored. Aliases supplied as
`ItemAliases` are scoped by list ID and item ID. Barcode scanning and priority
are not implemented.

Autolinking discovery, worklet Babel transformation, TypeScript logic, and the
interruption-wait helper have been checked locally. An Android build and device
test have **not** been run here. Verify compilation/new architecture, actual
registration, permissions, camera lifecycle, rotation, offline operation, stale
results, matching, confirmation, and backpressure on a physical Android device
before relying on this feature. No iOS OCR implementation is provided.
