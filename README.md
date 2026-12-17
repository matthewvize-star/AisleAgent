# ShoppingHelper

A mobile-friendly aisle-by-aisle shopping guide with saved lists, a live camera
preview, on-device item recognition, searchable supermarket-tagged products,
and device-provided speech.

## Run locally

From this directory, start a local web server:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Camera access on a phone requires serving the app
over HTTPS. Recognition models load from public CDNs; camera frames are
processed on-device. Speech uses voices available on the device.

The product gallery searches Open Food Facts and filters by the selected store
(Tesco, Sainsbury’s, Asda, Morrisons, Aldi, Lidl, or Waitrose). This is a
community product database, not an official or live supermarket catalog, so
product coverage and availability can be incomplete or out of date. Switching
stores warns that existing list items are kept and are not automatically
substituted. New products are automatically assigned to an aisle using keyword
rules, then catalog categories; unclassified products go to Other.

Meal search uses real TheMealDB recipes, caches successful searches for offline
use, and ranks returned matches by ingredient count as an ease heuristic. It
does not invent offline recipes or claim an official popularity/difficulty
ranking; without a saved result, a network connection is needed to load meals.