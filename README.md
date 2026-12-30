# Photo scan update - version 0.2

See PHOTO-SCAN-SETUP.md for the new photo-to-eBay-matches flow and credential setup. Photo search now uses the real eBay image-search endpoint; older v0.1 limitations below describe the initial release. Live eBay retrieval still requires your credentials and API access. Start-Cabinet.cmd starts the app on port 4174.

# Cabinet — Collectable Tracker

A private, offline-first collection app for Android, with a matching browser interface. Working name: **Cabinet**. Version 0.1.0, private-beta source.

**This is not a verified Play Store release or an APK.** The source, Android packaging configuration, API adapters, tests and launch plan are included. Dependency installation, visual browser verification and Android compilation were blocked in the authoring environment. See `docs/RELEASE.md` for the exact remaining work.

## Try the app on your computer

Requires Node.js 22 or newer. The browser app and API server need no npm downloads.

1. Extract the archive and open a terminal in the `cabinet` folder.
2. Run `node server/index.js` (or `npm start`).
3. Open **http://127.0.0.1:4173** in your browser.
4. Choose **Explore a sample collection** to see a populated preview, or add your own first item.

The sample collection is isolated from your real data, uses clearly labelled fictional prices, and is never saved or exported. The app starts empty. No network pricing credentials are required for manual collection tracking.

## What is implemented

- Statues, action figures, Hot Toys, LEGO, DVDs, Blu-rays and trading cards.
- Add, edit and delete; immediate undo after deleting an individual entry.
- Owned collection and wishlist, with quantity per entry.
- Sealed/opened packaging separate from physical condition and grading/certificate notes.
- Purchase price and your estimated value, in EUR, GBP or USD, stored as integer minor units.
- Unknown prices remain unknown; zero means free. Currency totals are never silently mixed.
- Purchase date, store, location, maker, edition, barcode, notes and local photos.
- Search across title and metadata; category/packaging filters and sorting.
- Dashboard, value-by-category breakdown and comparable cost/value difference.
- UPC/EAN camera scan flow, validation, manual entry and confirmation of catalogue matches.
- Server-side eBay OAuth and Browse search by GTIN or title. Listings are explicitly **asking prices**.
- Rebrickable set-number lookup for LEGO metadata (not pricing).
- Duplicate-entry warning before saving a separate copy.
- IndexedDB persistence with transactional backup restore.
- JSON backup including photos; formula-safe CSV export; Android share-sheet adapters.
- Responsive phone/desktop layout, labelled controls, keyboard dialogs, reduced-motion support.
- Local web offline shell, native Android packaging setup, and native back-button handling.

## Scan and price behaviour

1. Open **Scan item** and choose camera or type a UPC/EAN barcode.
2. Choose the search type and marketplace, then **Find matches**.
3. Review the exact product/edition and use a matching result's details.
4. Confirm packaging, condition, quantity, and the price **you paid**.
5. Add an estimate if you have one and save.

The camera cannot know your purchase cost. A listing is not proof of an item's value. Current listing prices are available for comparison but never silently overwrite your own price records. Open an owned item and choose **Check listings** for later comparisons.

Barcode scanning identifies packaged products, not arbitrary objects. Photo similarity search is now implemented through eBay; it returns candidate listings for manual identity confirmation. Use title search, card set/number details and a local photo for those. Barcode coverage depends on the catalogue and exact edition.

## Connect catalogues

Copy `.env.example` to `.env` next to `package.json`, then enter your own keys locally:

```dotenv
EBAY_CLIENT_ID=your-production-client-id
EBAY_CLIENT_SECRET=your-production-client-secret
REBRICKABLE_API_KEY=your-key
API_ACCESS_KEY=your-private-beta-access-key
```

Restart the Node server. Enter the private beta key in **Settings → Catalogue & pricing connection**. It is held in memory only and must be re-entered after restarting the app. Never paste secrets into the mobile bundle or public repository.

The browser uses its own server by default. Android must be configured with the deployed HTTPS server origin, e.g. `https://api.your-domain.example`. Deploy behind HTTPS and set `ALLOWED_ORIGINS` to your actual web origin and native `https://localhost` origin. The server binds to loopback by default; `HOST=0.0.0.0` is available only when intentionally deploying inside a controlled hosting setup.

`GET /api/status` reports configured providers. `GET /api/search?q=...&mode=title|barcode|lego&marketplace=EBAY_IE|EBAY_GB|EBAY_US|EBAY_DE` returns normalized catalogue matches. Provider secrets and raw errors are not sent to clients. No collection-upload endpoint exists.

**Public deployment requires stronger access controls.** The optional shared key is a private-beta gate, not a public mobile authentication system. Add short-lived per-user or per-install authorization, gateway quotas, abuse controls and a budget cap before making the API public. The current rate limiter is process-local and deliberately ignores forwarded IPs; configure trusted proxy handling at your gateway.

## Build Android

On a development machine with internet access:

```sh
npm install
npm test
npm run android:init
npm run android:open
```

Install Android Studio and the SDK/JDK required by Capacitor 8. `android:init` generates the native project, synchronizes plugins, sets minimum SDK 26 for the barcode plugin, disables automatic app backup/cleartext traffic, and adds a Cabinet launcher icon. Physical-device testing is still mandatory. The application ID `ie.cabinet.collectables` is a placeholder to confirm before publishing.

For subsequent changes:

```sh
npm run android:sync
```

Use Android Studio to run on a connected device and generate a signed APK for testing or signed Android App Bundle for Play. Do not commit the signing key. Keep it backed up securely. The generated `android/` directory is ignored; if you make custom native changes, deliberately bring that directory under source control.

The native build dependencies could not be installed here because npm DNS/network access was blocked. No package lock is fabricated: commit the real `package-lock.json` after the first successful installation and change CI to `npm ci`. Do not assume the declared compatible dependency ranges have been build-verified.

## Testing

```sh
npm test
```

24 automated checks passed (including 8 photo-flow tests): integer money parsing; GTIN validation; currency/quantity/wishlist totals; combined filters; duplicates; backup/schema validation; CSV formula safety; HTTPS links; API inputs; asking-price normalization; missing credentials; OAuth caching and GTIN routing; LEGO metadata; provider-error redaction; real HTTP handler routes/CORS/access controls/static-file boundaries; rate limiting.

HTTP handler tests invoke the Node request listener directly because loopback sockets were blocked. They are not end-to-end network tests. eBay and Rebrickable provider calls use injected fixtures; live credentials were not available. No Android emulator, real camera, visual layout or native sharing test was completed. See the release checklist for manual acceptance tests.

## Project layout

```text
public/       UI, collection domain, IndexedDB, native adapters, offline shell
server/       Node HTTP server and server-only catalogue providers
scripts/      Generated Android project configuration
tests/        Domain, catalogue and HTTP-handler tests
docs/         Competitive research, architecture and release checklist
```

The implementation is deliberately account-free. Cloud sync, historical sold-price charts, background repricing, photo recognition, subscriptions and social sharing are not included. They are outlined as later product work, not represented by fake controls or data.
