# AisleAgent

**Plan. Find. Shop Smarter.**

AisleAgent is a high-performance offline-first UK supermarket shopping companion and PWA designed to make creating shopping lists, organising items, and navigating the supermarket effortless and fun.

## Key Features

### Streamlined List & Shopping Tour
- **Instant Quick Add**: Easily add single or multiple items with smart parsing of quantities, units, and UK package sizes.
- **Aisle Guide & Tour Mode**: Step-by-step in-store navigation grouping items by supermarket aisles with Smart Aisle Skipping when aisles are cleared.
- **Collapsible Aisles & Live Search**: Quickly filter your list or fold aisles you've already completed.
- **Gamified Delights & Milestones**: Audio-haptic feedback on ticks, celebratory milestone toasts (Quarter, Halfway, Final Stretch, and Trolley Master), and confetti animations when finishing your shop.
- **Budget Tracking**: Real-time GBP price estimates and budget guardrails to keep your trolley on target.
- **List Change History**: Use the history icon beside the list selector to see recent changes for the current list, including shared-list activity. History is bounded and older entries are discarded.
- **Add Items Session Review**: Items added or changed while Add Items is open appear in an editable review; edits immediately update the list. The review clears when you leave Add Items, without undoing list changes.

### Multi-Modal Item Entry
- **Live Barcode Scanning**: Scan product barcodes with instant Open Food Facts lookup.
- **Voice Entry**: Natural voice shopping list creation and neural text-to-speech guidance.
- **Handwriting OCR & Photo Recognition**: Snap or upload handwritten lists and parse them automatically.
- **Recipe & Usuals Import**: Rapidly add your favourite meals and frequent items.

## Technology Stack

- **Frontend**: Responsive HTML5, Vanilla JavaScript (Modular ES6), and Tailwind-inspired CSS architecture optimised for mobile and desktop viewports.
- **Backend**: Node.js & Express server with Vite middleware support.
- **Database / Persistence**: LocalStorage & IndexedDB with schema migration support.
- **Testing**: Node.js built-in test runner (`node:test` and `node:assert`) covering 35+ automated test suites.
- **PWA & Android**: Service worker caching and Android WebView wrapper support.

## Offline Functionality

AisleAgent is built on offline-first principles. Core shopping lists, aisle routing, OCR, barcode caching, and voice synthesis work seamlessly without an internet connection.

---

**AisleAgent — Your intelligent UK supermarket companion.**
