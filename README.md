# ShelfReady

Drop a folder of product photos, get marketplace-ready packs back.

Built for Indian sellers who shoot on a phone and then spend an evening
resizing, renaming and cleaning backgrounds for Meesho, Amazon India and
Flipkart separately.

## What it does

- Batch background cleanup for plain backgrounds (wall, table, sheet) with a
  strength slider, replaced with clean white or transparent
- Marketplace sizing and padding: Meesho, Amazon India, Flipkart,
  transparent PNG
- Product centred, soft shadow, optional watermark (both skipped on the
  Amazon India and Flipkart packs — main images must be plain white, no text)
- SKU renaming from a simple CSV (`filename,sku`)
- Quality check before you list: blurry, dark, low-resolution and duplicate
  shots flagged by name
- One ZIP download, a folder per marketplace

## Privacy and cost

Everything runs locally in your browser tab. Photos never upload, there is no
account and no server. That also means no credits: process a photo once or a
thousand times, it costs the same.

## Free and premium

Free: 10 photos, Meesho pack, background cleanup, quality flags.

Premium: unlimited batch, all marketplace packs, SKU renaming, watermark and
the full quality report. One payment, no subscription — details are inside the
app, on the Premium card.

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
