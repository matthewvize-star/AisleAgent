
# AisleMate

**Your shopping list, organised around the supermarket.**

AisleMate is an Android shopping companion designed to make creating shopping lists, organising items and navigating the supermarket easier.

Built around offline-first functionality, on-device data storage and practical shopping tools.

## Features

### Shopping Lists
- Create and manage multiple shopping lists.
- Add, edit and remove shopping items.
- Store lists locally on the device.
- Preserve existing data through versioned SQLite database migrations.
- Deleting a list removes only its associated items.

### Aisle Guide
- Automatically groups shopping items into estimated supermarket aisles.
- Uses product names and category-based estimates.
- Provides an organised view of items to help plan shopping trips.

*Store-specific aisle layouts are not yet implemented.*

### Handwriting Recognition
- Create shopping lists from handwritten notes.
- Powered by PP-OCRv5 mobile.
- Runs locally using ONNX Runtime Web.
- Review and correct recognised text before adding items.
- Designed to work offline without a cloud OCR service.

**How to test handwriting recognition:**

1. Open **More**.
2. Select **New list from handwriting**.
3. Capture or provide your handwritten list.
4. Review and correct the recognised text.
5. Select **Add to current list**.

### Barcode Scanning
- Barcode scanning powered by ZXing.
- Unknown barcodes can be looked up using Open Food Facts.
- Product information depends on available database entries.
- Internet access is required for external product lookups.

### Voice Reminders
- Uses the device's built-in text-to-speech capabilities.
- Can read shopping reminders aloud.

### Camera
- Provides a live camera preview.
- Product recognition through the camera is not yet implemented.

## Technology Stack

| Component | Technology |
|---|---|
| Platform | Android |
| Database | SQLite |
| Database file | `aislemate.db` |
| OCR | PP-OCRv5 mobile |
| OCR runtime | ONNX Runtime Web |
| Barcode scanning | ZXing |
| Product lookup | Open Food Facts |
| Voice | Device text-to-speech |

## Offline Functionality

AisleMate is designed around offline-first principles.

Core shopping list functionality, local storage, aisle grouping and on-device OCR are designed to work without an internet connection.

External product lookups require connectivity.

## Database and Data Safety

Shopping data is stored locally on the device in `aislemate.db`.

Database changes use versioned migrations to preserve existing records when the application is updated.

Deleting a shopping list cascades only to the items belonging to that list. Other lists and their items remain unaffected.

## Branding

Application branding is maintained in the `branding/` directory.

This includes:
- Application logo assets.
- Adaptive launcher icon.
- Splash screen assets.

## OCR Model Management

PP-OCRv5 mobile model files are maintained in the `ocr/` directory.

The build workflow downloads pinned, checksum-verified copies of the required model files.

### Third-Party Dependencies

| Dependency | Licence |
|---|---|
| PP-OCRv5 mobile | Apache-2.0 |
| ONNX Runtime Web | MIT |
| ZXing | Apache-2.0 |

Third-party licence notices should be retained alongside their respective dependencies.

## Testing Checklist

Before releasing a new version, test:

- [ ] Creating, editing and deleting shopping lists.
- [ ] Database migrations using an existing database.
- [ ] List deletion and item isolation.
- [ ] Aisle grouping.
- [ ] Handwriting recognition.
- [ ] Reviewing and correcting recognised text.
- [ ] Adding recognised handwriting to an existing list.
- [ ] Barcode scanning.
- [ ] Offline operation.
- [ ] External product lookups.
- [ ] Launcher icon and splash screen.

## Planned Features

The following features are not yet implemented:

- Supermarket and store selection.
- Store-specific aisle layouts.
- Product identification through the camera.
- Expanded product search and information.
- Map integration.
- Recipe discovery and ingredient importing.

These features should not be considered available until implemented and tested.

---

**AisleMate is an independently developed Android application.**
