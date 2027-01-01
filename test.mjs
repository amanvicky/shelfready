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
  // Proof previews are 1080x1080 files; captions must not claim they are the
  // 2000/1500 export size — export size and preview size stated separately.
  assert.ok(html.includes('Previews on this page are 1080×1080'));
  assert.ok(html.includes('Amazon India pack · exports 2000×2000'));
  assert.ok(html.includes('Flipkart pack · exports 1500×1500'));
  assert.ok(!html.includes('Amazon India pack · 2000×2000</strong>'));
  assert.ok(!html.includes('Flipkart pack · 1500×1500</strong>'));
  assert.equal((html.match(/proofs\//g) || []).length, 8); // 6 proof grid + 2 hero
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
t('premium value engine + gate moment', () => {
  const est = C.valueEstimate(87, ['meesho','amazon','flipkart','myntra','ajio']);
  assert.equal(est.outputs, 435);
  assert.equal(est.remainingAfterFree, 77);
  assert.ok(est.manualHours > 10);
  assert.equal(C.canProcess(5, ['meesho'], false, { studio: true }).ok, false);
  assert.equal(C.canProcess(5, ['meesho'], false, { backdrop: true }).ok, false);
  assert.equal(C.canProcess(5, ['meesho'], false, { logo: true }).ok, false);
  assert.equal(C.canProcess(500, ['amazon'], true, { studio: true, backdrop: true, logo: true }).ok, true);
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  assert.ok(html.includes('premiumPitch') && html.includes('freeSubsetBtn') && html.includes('compare'));
  assert.ok(app.includes('updatePremiumPitch') && app.includes('freeSubset') && app.includes('nextStep'));
  assert.ok(!/₹1,999/.test(html.split('premiumModal')[0]), 'no price before premium modal');
  assert.ok(!app.includes('1999') && !app.includes('1,999'), 'price not duplicated in app code');
});
t('hero pick + rescue + listing sheet + checklist', () => {
  const photos = [
    { name:'blur.jpg', width:2000, height:2000, sharpness:10, meanLuma:140, occupancy:0.5 },
    { name:'hero.jpg', width:2400, height:2400, sharpness:300, meanLuma:140, occupancy:0.6 },
    { name:'dark.jpg', width:2000, height:2000, sharpness:200, meanLuma:10, occupancy:0.5 }];
  assert.equal(C.heroPick(photos), 1);
  const rescue = C.rescueReport(photos);
  assert.ok(rescue.includes('hero.jpg') && rescue.includes('blur.jpg') && rescue.includes('not a marketplace acceptance guarantee'));
  const sheet = C.listingSheetCsv([{marketplace:'Amazon India',sku:'K-1',output:'amazon/00-MAIN-K-1-amazon.jpg',order:1,role:'main',readiness:100},
    {marketplace:'Amazon India',sku:'K-2',output:'amazon/K-2-amazon.jpg',order:2,role:'additional',readiness:50}]);
  assert.ok(sheet.includes('00-MAIN') && sheet.includes('fix-first') && sheet.includes('upload'));
  const check = C.uploadChecklist(['amazon','myntra'], 42);
  assert.ok(check.includes('plain white') && check.includes('950 KB') && check.includes('42'));
  assert.equal(C.marketplaceRisk(photos[1], 'amazon').level, 'ready');
  assert.equal(C.marketplaceRisk(photos[0], 'amazon').level, 'fix-first');
});
t('studio gains clamped', () => {
  const g = C.studioGains(180, 140, 90, 90); // yellow room light, dull
  assert.ok(g.b > g.r, 'blue boosted against yellow cast');
  assert.ok(g.exposure > 1 && g.exposure <= 1.28);
  const neutral = C.studioGains(138, 138, 138, 138);
  assert.ok(Math.abs(neutral.r - 1) < 0.01);
  const extreme = C.studioGains(255, 10, 10, 20);
  assert.ok(extreme.r <= 1.22 * 1.28 && extreme.g >= 0.82);
});
t('product grouping: hero per sku', () => {
  const items = [
    { name:'KURTI-TEAL-front.jpg', width:2000, height:2000, sharpness:100, meanLuma:140 },
    { name:'KURTI-TEAL-back.jpg', width:2000, height:2000, sharpness:300, meanLuma:140 },
    { name:'KURTI-TEAL-3.jpg', width:2000, height:2000, sharpness:50, meanLuma:140 },
    { name:'SAREE-RED-main.jpg', width:2000, height:2000, sharpness:200, meanLuma:140 }];
  const g = C.groupProducts(items);
  assert.equal(g.length, 2);
  assert.equal(g[0].key, 'KURTI-TEAL'); assert.deepEqual(g[0].indexes, [0,1,2]);
  assert.equal(g[0].hero, 1); assert.equal(g[1].hero, 3);
  assert.equal(C.productKey('IMG_4821.jpg'), 'IMG-4821');
  assert.equal(C.productKey('x.jpg', 'SHOE-RED-9'), 'SHOE-RED-9');
});
t('catalogue csv variants + variant sheet', () => {
  const m = C.parseCatalogueCsv('filename,sku,colour,size\nA.jpg,K-1,Teal,M\nB.jpg,K-1,Teal,L\n');
  assert.equal(m['a.jpg'].colour, 'Teal'); assert.equal(m['b.jpg'].size, 'L');
  const csv = C.variantSheetCsv([{product:'KURTI',sku:'K-1',colour:'Teal',size:'M',mainImage:'meesho/00-MAIN-K-1-meesho.jpg',images:4}]);
  assert.ok(csv.startsWith('product,sku,colour,size,main_image,images'));
  assert.ok(csv.includes('00-MAIN') && csv.includes('Teal,M'));
});
t('detail crops + size chart + feature lines', () => {
  const crops = C.detailCropRects(1000, 1400);
  assert.equal(crops.length, 2);
  for (const c of crops) { assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 1000 && c.y + c.h <= 1400); }
  assert.deepEqual(C.parseSizeChart('Size Chest Length\nS 36 25\nM,38,26\n'), [['Size','Chest','Length'],['S','36','25'],['M','38','26']]);
  assert.equal(C.featureLines('a\n\nb\nc\nd\ne\nf\ng').length, 5);
});
t('name pattern + recipe whitelist + registry', () => {
  assert.equal(C.applyNamePattern('{sku}-{colour}-{n}-{pack}', {sku:'K-1',colour:'Teal',n:2,pack:'meesho'}), 'K-1-Teal-2-meesho');
  assert.equal(C.applyNamePattern('{sku}-{colour}-{pack}', {sku:'K-1',pack:'meesho'}), 'K-1-meesho');
  const r = C.recipeClean({ tolerance:'60', presets:['meesho','bogus'], licence:'secret', photos:[1] });
  assert.deepEqual(r, { tolerance:'60', presets:['meesho'] });
  assert.deepEqual(C.alreadyProcessed(['a','b','c'], ['b','x']), [1]);
  assert.deepEqual(C.alreadyProcessed([], ['b']), []);
});
t('ultimate premium gate + wiring, no public price', () => {
  for (const o of [{detail:true},{sizeChart:true},{feature:true},{variants:true},{grouping:true},{recipe:true}])
    assert.equal(C.canProcess(5, ['meesho'], false, o).ok, false, JSON.stringify(o));
  assert.equal(C.canProcess(500, ['amazon'], true, {detail:true,grouping:true,sizeChart:true}).ok, true);
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const id of ['groupProducts','detailCrops','sizeChartText','featureText','namePattern','recipeSaveBtn','recipeLoadBtn'])
    assert.ok(html.includes(id) && app.includes(id), id);
  assert.ok(app.includes('extras/size-chart.jpg') && app.includes('extras/feature-card.jpg'));
  assert.ok(app.includes('variant-sheet.csv') && app.includes('shelfready-processed'));
  assert.ok(!/₹1,999/.test(html.split('premiumModal')[0]), 'no price before premium modal');
  assert.ok(!app.includes('1999') && !app.includes('1,999'));
});
t('marketing hook, objection, teaser, share — no fake proof, no public price', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  assert.ok(html.includes('Your product is good.') && html.includes('losing the sale'));
  assert.ok(html.includes('Try my first 10 photos free') && html.includes('hero-proof'));
  assert.ok(html.includes('free background remover') && html.includes('That is the actual evening of work'));
  assert.ok(html.includes('Free proves it. Premium finishes the catalogue.'));
  assert.ok(html.includes('wa.me') && html.includes('sticky-cta'));
  for (const id of ['tryFreeBtn','stickyTryBtn','premiumTeaserBtn'])
    assert.ok(html.includes(id) && app.includes(id), id);
  assert.ok(css.includes('.hero') && css.includes('.sticky-cta'));
  assert.ok(!/lakh sellers|10,000 sellers|trusted by|testimonial/i.test(html), 'no invented social proof');
  assert.ok(!/₹1,999/.test(html.split('premiumModal')[0]), 'no price before premium modal');
});
t('negative terms are indirect fine print only', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  assert.ok(!/no refunds|all sales are final/i.test(html), 'no prominent refund wording');
  assert.ok(html.includes('class="fineprint"') && html.includes('final basis'), 'indirect fine print present');
  assert.ok(css.includes('.fineprint{font-size:11px'), 'fine print is small');
});
const okKey = await C.validLicence(TEST_KEY);
assert.equal(okKey, true); n++; console.log('ok - signed licence verifies');
const tampered = 'SR2.' + Buffer.from(JSON.stringify({p:'shelfready',plan:'premium',buyer:'Attacker',email:'a@b.in',iat:1})).toString('base64url') + '.' + TEST_KEY.split('.')[2];
assert.equal(await C.validLicence(tampered), false); n++; console.log('ok - tampered licence rejected');
assert.equal(await C.validLicence('SR-ABCD-1234-XXXX'), false); n++; console.log('ok - legacy key rejected');
console.log(n + ' tests passed');
