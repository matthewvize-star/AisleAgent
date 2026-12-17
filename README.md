# ShoppingHelper

A mobile-friendly aisle-by-aisle shopping guide with saved lists, a live camera
preview, on-device item recognition, and optional Kokoro neural speech.

## Run locally

From this directory, start a local web server:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Camera access on a phone requires serving the app
over HTTPS. Recognition and Kokoro voice models load from public CDNs; camera
frames and generated speech are processed on-device.