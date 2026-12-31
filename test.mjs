import assert from 'node:assert';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('./core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('presets cover marketplaces', () => {
  assert.deepEqual(Object.keys(C.PRESETS).sort(),
    ['ajio', 'amazon', 'flipkart', 'instagram', 'meesho', 'myntra', 'transparent', 'whatsapp']);
  assert.equal(C.PRESETS.amazon.label, 'Amazon India');
  assert.equal(C.PRESETS.amazon.w, 2000);
  assert.equal(C.PRESETS.flipkart.w, 1500);
  assert.deepEqual(C.FREE_PRESETS, ['meesho']);
});
t('sku naming', () => {
  assert.equal(C.skuName('IMG 1234.jpg', 'SHOE-RED-9', 'amazon'), 'SHOE-RED-9-amazon.jpg');
  assert.equal(C.skuName('IMG 1234.jpg', '', 'transparent'), 'IMG-1234-transparent.png');
  assert.equal(C.skuName('a.jpg', 'SKU/1', 'flipkart'), 'SKU-1-flipkart.jpg');
});
t('sku csv parse', () => {
  const m = C.parseSkuCsv('filename,sku\nIMG1.jpg,ABC-1\nimg2.png, ABC-2 \n');
  assert.equal(m['img1.jpg'], 'ABC-1');
  assert.equal(m['img2.png'], 'ABC-2');
});
t('quality flags', () => {
  assert.deepEqual(C.qualityFlags({ width: 2000, height: 2000, sharpness: 200, meanLuma: 140 }), []);
  assert.ok(C.qualityFlags({ width: 600, height: 600, sharpness: 200, meanLuma: 140 }).includes('low-resolution'));
  assert.ok(C.qualityFlags({ width: 2000, height: 2000, sharpness: 20, meanLuma: 140 }).includes('possibly-blurry'));
  assert.ok(C.qualityFlags({ width: 2000, height: 2000, sharpness: 200, meanLuma: 10 }).includes('very-dark'));
});
t('duplicates', () => {
  assert.deepEqual(C.duplicateGroups([{ hash: 'a' }, { hash: 'b' }, { hash: 'a' }]), [[0, 2]]);
  assert.deepEqual(C.duplicateGroups([{ hash: 'a' }, { hash: 'b' }]), []);
});
t('fit rect centres with padding', () => {
  const r = C.fitRect(1000, 500, C.PRESETS.amazon);
  assert.equal(r.x + r.w / 2, 1000);
  assert.ok(r.w <= 2000 * 0.88 + 1);
});
t('background alpha feather', () => {
  assert.equal(C.bgAlpha(0, 48), 0);
  assert.equal(C.bgAlpha(48, 48), 0);
  assert.equal(C.bgAlpha(200, 48), 255);
  const mid = C.bgAlpha(62, 48);
  assert.ok(mid > 0 && mid < 255);
});
const TEST_KEY = 'SR2.eyJwIjoic2hlbGZyZWFkeSIsInBsYW4iOiJwcmVtaXVtIiwiYnV5ZXIiOiJUZXN0IFNlbGxlciIsImVtYWlsIjoidGVzdEBleGFtcGxlLmluIiwiaWF0IjoxNzk4NzAwNTczfQ.JSwAohYr1QC0c2179dzkUURf4pnyr47hy-irtVMlwWzUodxcDAM1ADMbY7gNTWQETbjH9cwqWRouKPUEmOFBGw';
t('signed licence parses, legacy rejected', () => {
  assert.equal(C.parseLicence(TEST_KEY).payload.buyer, 'Test Seller');
  assert.equal(C.parseLicence('SR-ABCD-1234-XXXX'), null);
  assert.equal(C.parseLicence('nonsense'), null);
});
t('free gate', () => {
  assert.equal(C.canProcess(10, ['meesho'], false).ok, true);
  assert.equal(C.canProcess(11, ['meesho'], false).ok, false);
  assert.equal(C.canProcess(5, ['amazon'], false).ok, false);
  assert.equal(C.canProcess(5, ['flipkart'], false).ok, false);
  assert.equal(C.canProcess(500, ['amazon', 'flipkart'], true).ok, true);
});
t('zip store structure', () => {
  const zip = C.zipStore([
    { name: 'amazon/a.jpg', bytes: new TextEncoder().encode('hello') },
    { name: 'flipkart/a.jpg', bytes: new TextEncoder().encode('world!') },
  ]);
  const dv = new DataView(zip.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  assert.equal(dv.getUint32(zip.length - 22, true), 0x06054b50);
  assert.equal(dv.getUint16(zip.length - 22 + 10, true), 2);
  assert.equal(C.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
});
t('csv quoted bom semicolon', () => {
  const m = C.parseSkuCsv('\uFEFFfilename;sku\n"IMG,1.jpg";"ABC-1"\n');
  assert.equal(m['img,1.jpg'], 'ABC-1');
});
t('premium options gate', () => {
  assert.equal(C.canProcess(5, ['meesho'], false, { watermark: true }).ok, false);
  assert.equal(C.canProcess(5, ['meesho'], false, { sku: true }).ok, false);
  assert.equal(C.canProcess(5, ['meesho'], true, { sku: true }).ok, true);
});
t('unique zip names', () => {
  const seen = {};
  assert.equal(C.uniqueName('amazon/a.jpg', seen), 'amazon/a.jpg');
  assert.equal(C.uniqueName('amazon/a.jpg', seen), 'amazon/a-2.jpg');
  assert.equal(C.uniqueName('amazon/a.jpg', seen), 'amazon/a-3.jpg');
});
t('fit rect degenerate', () => { const r=C.fitRect(0,0,C.PRESETS.amazon); assert.ok(r.w>0&&r.h>0); });
import { readFileSync, existsSync } from 'node:fs';
t('proof files + page links', () => {
  for (const f of ['backpack','kurti','shoe']) for (const s of ['before','after']) {
    assert.ok(existsSync(new URL(`./proofs/${f}-${s}.jpg`, import.meta.url)), `${f}-${s}`);
  }
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('See the proof first'));
  assert.equal((html.match(/proofs\//g) || []).length, 6);
  assert.ok(!/₹1,999/.test(html.split('premiumModal')[0]), 'no price before premium modal');
});
t('india portrait presets', () => {
  assert.equal(C.PRESETS.myntra.w + 'x' + C.PRESETS.myntra.h, '1500x2000');
  assert.equal(C.PRESETS.ajio.w + 'x' + C.PRESETS.ajio.h, '1600x2000');
  assert.ok(C.PRESETS.myntra.maxKB <= 950 && C.PRESETS.ajio.maxKB <= 950);
  assert.equal(C.canProcess(5, ['myntra'], false).ok, false);
  assert.equal(C.canProcess(5, ['myntra','ajio'], true).ok, true);
});
t('readiness + flag help', () => {
  assert.equal(C.readinessScore([]), 100);
  assert.ok(C.readinessScore(['possibly-blurry']) < 100);
  assert.equal(C.readinessScore(['unreadable']), 0);
  for (const f of ['low-resolution','possibly-blurry','very-dark','blown-out','product-touches-edge','possible-duplicate'])
    assert.ok(C.FLAG_HELP[f].length > 10, f);
});
t('sequence sku + manifest', () => {
  assert.equal(C.sequenceSku('kurti', 0), 'KURTI-001');
  assert.equal(C.sequenceSku('Saree Silk', 11), 'SAREE-SILK-012');
  const csv = C.manifestCsv([{output:'meesho/KURTI-001-meesho.jpg',source:'IMG,1.jpg',sku:'KURTI-001',marketplace:'Meesho',width:1080,height:1080,readiness:90,flags:['possibly-blurry']}]);
  assert.ok(csv.startsWith('output_file,source_file,sku,marketplace,width,height,readiness,flags,sha256'));
  assert.ok(csv.includes('"IMG,1.jpg"') && csv.includes('KURTI-001'));
});
t('trust copy + real sample, no cartoon', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  assert.ok(html.includes('Do not trust us. Check it yourself.'));
  assert.ok(html.includes('aeroplane mode'));
  assert.ok(app.includes("fetch('proofs/backpack-before.jpg')"));
  assert.ok(!app.includes('sample-bottle'));
  assert.ok(!/₹1,999/.test(html.split('premiumModal')[0]));
});
t('logo favicon social wired', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const f of ['logo.svg','logo-mark.svg','favicon.svg','social-preview.png','apple-touch-icon.png','favicon-32.png'])
    assert.ok(existsSync(new URL('./'+f, import.meta.url)), f);
  assert.ok(html.includes('href="favicon.svg"') && html.includes('logo-mark.svg'));
  assert.ok(html.includes('og:image') && html.includes('social-preview.png'));
  assert.ok(!html.includes("font-size='58'"), 'old S favicon gone');
});

t('batch summary + dedupe keep best + sku template', () => {
  const photos=[{width:2000,height:2000,sharpness:200,meanLuma:140,hash:'a'},
    {width:2000,height:2000,sharpness:20,meanLuma:140,hash:'a'},
    {width:600,height:600,sharpness:200,meanLuma:140,hash:'b'}];
  const sum=C.batchSummary(photos);
  assert.equal(sum.total,3); assert.equal(sum.duplicates,2); assert.ok(sum.average<100);
  assert.deepEqual(C.duplicateLosers(photos),[1]);
  assert.ok(C.skuTemplateCsv(['IMG,1.jpg']).includes('"IMG,1.jpg",'));
  assert.ok(C.qualityFlags({width:2000,height:2000,sharpness:200,meanLuma:140,occupancy:0.1}).includes('product-too-small'));
  assert.ok(C.qualityFlags({width:2000,height:2000,sharpness:200,meanLuma:140,colourCast:60}).includes('colour-cast'));
});
t('pwa + tamper lock wiring', () => {
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  const core=readFileSync(new URL('./core.js',import.meta.url),'utf8');
  for(const f of ['manifest.webmanifest','sw.js']) assert.ok(existsSync(new URL('./'+f,import.meta.url)),f);
  assert.ok(html.includes('manifest.webmanifest') && html.includes('GPS/EXIF stripped'));
  assert.ok(app.includes('await refreshPremium()') && app.includes('provenance.txt'));
  assert.ok(core.includes('ECDSA') && !core.includes('licenceChecksum'));
  assert.ok(!/₹1,999/.test(html.split('premiumModal')[0]));
});
const okKey = await C.validLicence(TEST_KEY);
assert.equal(okKey, true); n++; console.log('ok - signed licence verifies');
const tampered = 'SR2.' + Buffer.from(JSON.stringify({p:'shelfready',plan:'premium',buyer:'Attacker',email:'a@b.in',iat:1})).toString('base64url') + '.' + TEST_KEY.split('.')[2];
assert.equal(await C.validLicence(tampered), false); n++; console.log('ok - tampered licence rejected');
assert.equal(await C.validLicence('SR-ABCD-1234-XXXX'), false); n++; console.log('ok - legacy key rejected');
console.log(n + ' tests passed');
