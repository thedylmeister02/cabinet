# Photo scanning and price matching

This update adds an actual eBay `search_by_image` integration. It returns visually similar active listings; it does not certify identity or sold value.

## Connect your production credentials

1. In the cabinet folder, copy `.env.example` to `.env`.
2. Open `.env` in Notepad. Set `EBAY_CLIENT_ID` to your production App ID (Client ID) and `EBAY_CLIENT_SECRET` to your production Cert ID (Client Secret). Save. Do not send these keys in chat.
3. Stop the old Cabinet process with Ctrl+C in its terminal. Start it again using the same port (4174 if that is where your collection is saved).
4. Open Settings and click Test connection. It should report eBay configured. This checks presence of keys; the first real search verifies authentication and endpoint access.

The server now loads `.env` relative to the project folder even when you launch `index.js` using an absolute path from `C:\`.

## Use the feature

1. Click Scan item.
2. Take a photo on a supported phone or upload a JPEG, PNG or WebP photograph. Desktop camera capture depends on the browser; upload works without camera permissions.
3. Choose the category and eBay marketplace. A smaller marketplace can return fewer matches; try UK or US if needed. Returned prices retain their own currency.
4. Check the consent box and click Find figure & prices. This sends only the resized JPEG to your Cabinet server and eBay. Resizing re-encodes the pixels rather than forwarding the original file and metadata.
5. Inspect the result pictures, titles, seller conditions and asking prices. Choose This matches my figure.
6. Confirm the maker, scale and edition; choose whether yours is Opened or Sealed. Optionally select Use this listing's asking price as my estimated value.
7. Continue to the entry form, review physical condition, enter your actual purchase cost and save.

The selected asking price is optional and its source, date and seller condition are recorded in notes. The photo becomes your local collection photo. Purchase cost is always left blank for you to supply. Search results are not saved to your collection automatically.

## Limits and privacy

- eBay may return accessories, reproductions, bundles, deposits or unrelated lookalikes. Confirm the exact model and a full single-item listing before using a price.
- Active listing prices exclude shipping and tax. They are not sold comparables or an automatic appraisal.
- There is no separate AI identity model or accuracy guarantee. Recognition quality depends on eBay's image search and the available listings.
- Photos are processed in server memory and are not written to server disk by this implementation. eBay receives the photo under its own terms. Avoid people, receipts and private information in the frame.
- Result thumbnails load from eBay image servers; these requests reveal ordinary network connection information to that provider.
- A configured production keyset may still lack the required Browse/image-search access. A rejected request shows an error; no fake listings are substituted.
- A localhost desktop website cannot be accessed as localhost from your phone. Use a built Android app with an HTTPS backend, or a separately configured secure web deployment for phone use.

Reference: https://developer.ebay.com/develop/api/buy/browse_api/item_summary/searchByImage

## Validation

Automated tests cover image validation, provider payload/headers, missing credentials, consented match-to-draft conversion, price/currency preservation, request-size limits and API access checks. Live eBay retrieval and physical-device camera testing require the owner's credentials/device and have not been verified by those tests.
