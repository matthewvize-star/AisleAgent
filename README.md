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

The preview APK is a standalone app build, so it opens AisleMate directly. It
does not show the Expo development-server connection screen.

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
node --test tests/*.test.js
```

### Shop Guide product search

The web app and Shop Guide WebView APK search saved products as you type; select
**Search online** to query Open Food Facts without requiring a supermarket tag.
Names and brands are ranked with typo-tolerant matching, and store tags are only
a hint. Equivalent valid UPC/EAN barcodes are deduplicated without merging
different pack sizes. Results are not live stock. Successful searches add
products to an IndexedDB catalog on the device, so previously found products can
also be searched offline. The catalog grows with use; it is not a full offline
copy of Open Food Facts. The manual form saves a product and its aisle to that
same local database and adds it to the active list. It is not shared or synced;
clearing site/app data removes it. Bundled offline examples are illustrative
and do not indicate availability. If device storage is unavailable or full,
the app reports the failure.

### Lists from photos

Choose **Handwritten** or **Printed**, then **New list from photo** on the
Lists screen. Handwriting recognition runs on the device using the English
TrOCR model. Its first use needs an internet connection and a large model
download (around 70 MB or more), free storage, and a compatible browser or
Android WebView; subsequent use depends on the browser retaining its model
cache. No photo is sent to the model host. Printed recognition uses Tesseract
and also downloads its reader on first use.

For best results, photograph a straight, well-lit single-column list with one
item per line, without background clutter. Accuracy varies with handwriting,
lighting and layout; review and edit every line before creating the list.
Unmatched lines offer possible matches from saved products and bundled examples;
search those suggestions or edit a line manually. If recognition or the model
download fails, the text box remains available for manual entry.

## Tesco Shop Guide WebView APK

The separate `shopguide-android` project packages the web app. With Java 17,
Gradle 8.10.2, Android SDK platform 35 and build-tools 35.0.0 installed, set
`ANDROID_HOME`, `SHOPGUIDE_STORE_PASSWORD`, `SHOPGUIDE_KEY_ALIAS` and
`SHOPGUIDE_KEY_PASSWORD`, then run `./build-apk.sh`. The keystore defaults to
`$HOME/shopguide.jks`; override it with `SHOPGUIDE_KEYSTORE`. The verified output
is `dist/ShopGuide.apk`. Use the original signing key to update an existing
installation.

The manually triggered **Build signed Shop Guide APK** workflow requires
`SHOPGUIDE_KEYSTORE_BASE64` (base64-encoded keystore), `SHOPGUIDE_STORE_PASSWORD`,
`SHOPGUIDE_KEY_ALIAS` and `SHOPGUIDE_KEY_PASSWORD` as repository Actions secrets.

The SQLite database is stored on the device as `aislemate.db`. Versioned
migrations preserve existing records; deleting a list cascades only to its own
items. The aisle guide groups items using name-based estimates and can read
reminders using the device's voice. The camera currently provides a preview
only; it does not yet recognise products. Store selection, product lookups,
maps and recipes remain planned.

## AisleMate update

- New brand: logo files in `branding/`, adaptive launcher icon and splash screen.
- Handwriting: PP-OCRv5 mobile (Apache-2.0) on ONNX Runtime Web (MIT), offline. Barcodes: ZXing (Apache-2.0); unknown codes are looked up on Open Food Facts.
- The build workflow downloads pinned, checksum-verified copies into `ocr/`.

To test handwriting: More → New list from handwriting, check the text, then Add to current list.
