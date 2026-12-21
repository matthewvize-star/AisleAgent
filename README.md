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
```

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
