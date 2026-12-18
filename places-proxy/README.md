# Places proxy

This Node.js 20+ service accepts only coordinates and calls Google Places API (New) Nearby Search. Camera frames and images are never sent. It returns place ID, name, coordinates and address, ordered by Google's distance ranking within 5 km. No Places credential is included in the app.

## Configuration and deployment

1. Enable billing and **Places API (New)** in a Google Cloud project. Create a dedicated server key restricted to that API and, where your hosting provider offers stable egress addresses, those IP addresses. Set `GOOGLE_PLACES_API_KEY` as a secret environment variable on your chosen Node host. Do not commit the key or put it in `EXPO_PUBLIC_*`. Set `PORT` if needed (default `8080`). Run `node places-proxy/server.cjs` from the repository root.
2. Deploy behind HTTPS and set `EXPO_PUBLIC_PLACES_PROXY_URL` to the public HTTPS origin (or base path) when building the Expo app, e.g. `https://example.com`. Expo embeds this URL in the client; it is not secret. Rebuild the app after changing it. The proxy expects `POST /nearby` with JSON `{"latitude":51.5,"longitude":-0.1}`. Without a configured URL or an available service, users can select a saved store or manually name a store and provide its location.
3. **Production requires a trusted gateway:** the endpoint is unauthenticated. Terminate HTTPS at the gateway, restrict service ingress to that gateway, and configure authentication/attestation, per-client rate and request-size limits, abuse protection, provider quotas and budget alerts. Configure gateway logging to omit request bodies, coordinates, API keys and authorization headers. Do not trust client-supplied forwarding headers. Review Google Maps Platform terms, attribution, caching and retention requirements before production use.

The service itself accepts at most 1 KiB of JSON, rejects non-coordinate fields, and only calls the fixed Google Nearby Search endpoint without following redirects. It limits each process to 30 requests per socket IP and 120 requests total per minute, with at most 10 simultaneous Google requests and a 10-second upstream timeout. These are defense-in-depth limits, not a distributed quota; behind a gateway, all clients may share the same socket IP and the per-IP limit may throttle them collectively. Tune capacity and enforce durable, distributed limits at the gateway for the expected deployment. The service does not log requests or the API key. It returns an unavailable response if the key is absent.

## Android maps key is separate

Android map tiles use the **Maps SDK for Android**, not Places API (New). Enable it and provide a *separate* Android-restricted key in Expo's `expo.android.config.googleMaps.apiKey` build configuration. This key is embedded in the binary, so it is not a secret: restrict it by Android package name and signing certificate SHA-1 (including development and release signing certificates). Never reuse the server Places key. Configuration changes require a new native/EAS development-client build; a JavaScript reload is insufficient. See Expo's react-native-maps setup documentation. iOS defaults to Apple Maps and does not need this Android key.

For example, add `"config": { "googleMaps": { "apiKey": "YOUR_ANDROID_MAPS_KEY" } }` inside `expo.android` in the build configuration. Use your actual restricted Android key at build time; the example value is not a working key.

The map requires native map services and a network connection for tiles; cached/saved stores and manual coordinates remain usable without either. Location permission is optional. No service is deployed by this repository.
