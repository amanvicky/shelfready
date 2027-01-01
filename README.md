<p align="left"><img src="logo.svg" alt="ShelfReady — marketplace photo packs" width="420"></p>

# ShelfReady

Your product is good. Your photo is losing the sale.

Drop a folder of phone photos, get marketplace-ready packs back — the whole
listing job (sizes, SKU names, hero image, size chart, quality check), not
just a background cut-out. First 10 photos free, no upload, no credits.

Built for Indian sellers who shoot on a phone and then spend an evening
resizing, renaming and cleaning backgrounds for Meesho, Amazon India,
Flipkart, Myntra, AJIO, WhatsApp catalogue and Instagram separately.

## What it does

- Batch background cleanup for plain backgrounds (wall, table, sheet) with a
  strength slider, replaced with clean white or transparent
- Marketplace sizing and padding: Meesho, Amazon India, Flipkart (square
  white), Myntra (3:4 portrait, light grey, kept under ~950 KB), AJIO
  (4:5 portrait, kept under ~950 KB), transparent PNG
- Product centred, soft shadow, optional watermark (both skipped on the
  Amazon India and Flipkart packs — main images must be plain white, no text)
- SKU renaming from a simple CSV (`filename,sku`), or by sequence
  (`KURTI` → `KURTI-001`, `KURTI-002`, …)
- Quality check before you list: blurry, dark, low-resolution and duplicate
  shots flagged by name, with a readiness score out of 100 and plain
  instructions for fixing each flag
- Gentle brighten/contrast, rotate-90° per photo, padding and JPEG-quality
  sliders, sort worst-first, keep-best-of-duplicates, SKU template download,
  batch readiness summary, settings remembered on the device
- Installable PWA: works offline after the first load (aeroplane-mode proof)
- Outputs are re-encoded locally, so phone GPS/EXIF is stripped; the premium
  ZIP carries a SHA-256 fingerprinted manifest and a provenance report
- Premium keys are ECDSA-signed per buyer and re-verified before every batch;
  edited keys fail (honest limit: patching the page code itself is outside
  any browser tool's control)
- One ZIP download, a folder per marketplace

## Proof: before → after

Real sample photos cleaned with the same plain-background method (drop your
own photo in the app to check — free). The preview images below are
1080×1080; the downloaded pack exports at each marketplace's size
(Meesho 1080×1080, Amazon India 2000×2000, Flipkart 1500×1500):

| Phone photo | Cleaned result (preview) |
|---|---|
| ![Navy backpack on table and wall](proofs/backpack-before.jpg) | ![Navy backpack on white, Meesho pack exports 1080×1080](proofs/backpack-after.jpg) |
| ![Teal kurti on a sheet](proofs/kurti-before.jpg) | ![Teal kurti on white, Amazon India pack exports 2000×2000, preview 1080×1080](proofs/kurti-after.jpg) |
| ![Red shoe on shop floor](proofs/shoe-before.jpg) | ![Red shoe on white, Flipkart pack exports 1500×1500, preview 1080×1080](proofs/shoe-after.jpg) |

One ZIP comes back, a folder per marketplace, files renamed by SKU:

```
shelfready.zip
├─ meesho/    BACKPACK-NAVY-meesho.jpg
├─ amazon/    KURTI-TEAL-M-amazon.jpg
├─ flipkart/  SHOE-RED-9-flipkart.jpg
└─ quality-report.txt
```

## Privacy and cost

Everything runs locally in your browser tab. Photos never upload, there is no
account and no server. That also means no credits: process a photo once or a
thousand times, it costs the same.

## Free and premium

Free: 10 photos, Meesho pack, background cleanup, quality flags. If your
batch is bigger, you can still download the first 10 free and decide after.

Premium is the whole job in one ZIP: unlimited batch, all marketplace packs,
studio fix (per-photo exposure, white-balance for yellow room light,
sharpening), soft-studio or brand-colour backdrop and shop logo for
Meesho/WhatsApp/Instagram, hero (main) image pick named `00-MAIN-…`,
listing sheet CSV in upload order, upload checklist, listing rescue report
(fix these before the seller panel rejects them), SKU renaming, watermark,
SHA-256 manifest and provenance. Launch extras finish the listing itself:
angles grouped per product with a hero and upload order for every SKU,
detail zoom crops, a size-chart image and feature card generated from your
own text, colour/size variant sheet (SKU CSV: `filename,sku,colour,size`),
file-name patterns, a saved shop recipe so the next catalogue is one click,
and a warning when a photo was already processed in an earlier catalogue.
The premium card shows your own batch in numbers — photos, finished
images, and the manual hours it replaces.
One payment, no subscription — details are inside the app, on the Premium card. All sales are final — no refunds; try the free tier first.

## Check the privacy claim yourself

Open the app, turn Wi-Fi off / aeroplane mode on, drop a photo. It still
works, because processing happens in the browser tab. No account, no
analytics, no upload.

Marketplace rules change by category; confirm the live rule in your seller
panel before a big upload. No tool can guarantee a listing is accepted.

## Honest limits

Background cleanup works on plain backgrounds. Busy scenes, hair/fur edges and
transparent glass are hard for any automatic tool; this one flags shots to
re-take instead of pretending they are fine. If your photos already sit on a
clean backdrop, it will save you the resizing/renaming evening.

## Run it

Open `index.html` in any modern browser, or use the hosted demo. No build
step, no dependencies.

## Tests

```
node test.mjs
```

## Contact

Elugam Labs — elugam.labs@gmail.com
