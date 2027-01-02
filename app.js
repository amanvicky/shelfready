'use strict';
var C = window.ShelfReadyCore;
var photos = []; // {file, name, bitmap, width, height, hash, sharpness, meanLuma, touchesEdge}
var skuMap = {};
var catalogueMap = {};
var premium = false;
var logoBitmap = null;
async function refreshPremium() {
  premium = await C.validLicence(localStorage.getItem('shelfready-licence') || '');
  if (premium && window.trackLicence) { var _l=C.parseLicence(localStorage.getItem('shelfready-licence')||''); trackLicence('shelfready', localStorage.getItem('shelfready-licence'), _l&&_l.payload.buyer, _l&&_l.payload.company); }
  $('premiumBtn').textContent = premium ? 'Premium active' : 'Premium';
  return premium;
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function(){});

var $ = function (id) { return document.getElementById(id); };

Object.keys(C.PRESETS).forEach(function (key) {
  var p = C.PRESETS[key];
  var label = document.createElement('label');
  var locked = !premium && C.FREE_PRESETS.indexOf(key) < 0;
  label.innerHTML = '<input type="checkbox" value="' + key + '"' +
    (key === 'meesho' ? ' checked' : '') + '> ' + p.label + ' ' + p.w + '×' + p.h +
    (locked ? ' <span class="flag">premium</span>' : '');
  $('presets').appendChild(label);
});
refreshPremium(); restoreSettings();

// Moment-of-need pitch: the seller's own batch, in numbers, inside the
// premium card only. Price is read from the card itself, never duplicated.
function selectedPresets() {
  return Array.from($('presets').querySelectorAll('input:checked')).map(function (i) { return i.value; });
}
function updatePremiumPitch() {
  var keys = selectedPresets();
  var est = C.valueEstimate(photos.length, keys.length ? keys : Object.keys(C.PRESETS));
  var sum = C.batchSummary(photos);
  var pitch = $('premiumPitch'), anchor = $('premiumAnchor');
  if (!pitch) return;
  if (photos.length) {
    pitch.textContent = 'Your batch is already here: ' + est.photos + ' photo(s). Premium finishes ' +
      est.outputs + ' image(s) across ' + est.packs + ' pack(s) in one ZIP — roughly ' +
      (est.manualHours >= 1 ? est.manualHours + ' hours' : est.manualMinutes + ' minutes') +
      ' of resizing, renaming and checking by hand (estimate).' +
      (est.remainingAfterFree ? ' Free stops at ' + C.FREE_LIMIT + '; ' + est.remainingAfterFree + ' of your photos would be left behind.' : '') +
      (sum.needsFix ? ' ' + sum.needsFix + ' photo(s) need fixing before listing — Premium gives the rescue list and picks your hero image.' : ' Premium also picks your hero image and builds the listing sheet.') +
      ' Launch extras in the same ZIP: angles grouped per product with a hero for every SKU, detail zoom crops, size-chart image, feature card, variant sheet, and a saved recipe so the next catalogue is one click.';
    var price = Number((document.querySelector('#premiumModal .price').textContent || '').replace(/[^0-9]/g, ''));
    if (price && est.outputs) anchor.textContent = 'For this batch alone that is about ₹' +
      Math.max(1, Math.round(price / est.outputs)) + ' per finished image — then every future catalogue is ₹0 extra.';
  } else {
    pitch.textContent = 'Free covers 10 photos and the Meesho pack. Premium finishes the whole job — every photo, every marketplace, one ZIP.';
    anchor.textContent = '';
  }
  $('freeSubsetBtn').hidden = !(photos.length > C.FREE_LIMIT);
}
function openPremium() { updatePremiumPitch(); $('premiumModal').hidden = false; }

var drop = $('drop');
drop.addEventListener('click', function (ev) { if (ev.target.id !== 'sampleBtn') $('fileInput').click(); });
drop.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); $('fileInput').click(); } });
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') $('premiumModal').hidden = true; });
$('sampleBtn').addEventListener('click', function (ev) {
  ev.stopPropagation();
  setStatus('Loading a real sample photo…');
  fetch('proofs/backpack-before.jpg').then(function (r) { return r.blob(); })
    .then(function (b) { addFiles([new File([b], 'sample-backpack.jpg', { type: 'image/jpeg' })]); })
    .catch(function () { setStatus('Sample could not load. Drop any product photo instead.'); });
});
['dragover', 'dragenter'].forEach(function (e) {
  drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add('over'); });
});
['dragleave', 'drop'].forEach(function (e) {
  drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove('over'); });
});
drop.addEventListener('drop', function (ev) { addFiles(ev.dataTransfer.files); });
$('fileInput').addEventListener('change', function (ev) { addFiles(ev.target.files); });
$('skuInput').addEventListener('change', function (ev) {
  var f = ev.target.files[0]; if (!f) return;
  f.text().then(function (t) { skuMap = C.parseSkuCsv(t); catalogueMap = C.parseCatalogueCsv(t);
    var variants = Object.values(catalogueMap).filter(function (r) { return r.colour || r.size; }).length;
    setStatus('SKU list loaded: ' + Object.keys(skuMap).length + ' entries' +
      (variants ? ', ' + variants + ' with colour/size variants (premium variant sheet).' : '.')); });
});
$('clearBtn').addEventListener('click', function () {
  photos.forEach(function(p){ if(p.bitmap.close)p.bitmap.close(); if(p.url)URL.revokeObjectURL(p.url); });
  photos = []; skuMap = {}; $('grid').innerHTML = ''; $('report').hidden = true; $('controls').hidden = true;
  if ($('nextStep')) $('nextStep').hidden = true;
  $('fileInput').value=''; $('skuInput').value=''; $('watermark').value=''; if($('prefixInput'))$('prefixInput').value=''; setStatus('');
});
$('premiumBtn').addEventListener('click', openPremium);
if ($('premiumTeaserBtn')) $('premiumTeaserBtn').addEventListener('click', openPremium);
['tryFreeBtn','stickyTryBtn'].forEach(function (id) {
  if ($(id)) $(id).addEventListener('click', function () {
    $('drop').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('fileInput').click();
  });
});
$('presets').addEventListener('change', function (ev) {
  // Desire first: keep the locked pack ticked, show what it unlocks for this batch.
  if (!premium && ev.target.checked && C.FREE_PRESETS.indexOf(ev.target.value) < 0) openPremium();
});
['groupProducts', 'detailCrops'].forEach(function (id) {
  document.addEventListener('change', function (ev) {
    if (ev.target.id === id && !premium && ev.target.checked) openPremium();
  });
});
['sizeChartText', 'featureText', 'namePattern'].forEach(function (id) {
  document.addEventListener('input', function (ev) {
    if (ev.target.id === id && !premium && ev.target.value.trim()) openPremium();
  });
});
function collectRecipe() {
  return C.recipeClean({ tolerance: $('tolerance').value, padRange: $('padRange').value,
    qualityRange: $('qualityRange').value, shadow: $('shadow').checked,
    brighten: $('brighten').checked, studioFix: $('studioFix').checked,
    backdropSel: $('backdropSel').value, brandColour: $('brandColour').value,
    watermark: $('watermark').value, prefixInput: $('prefixInput').value,
    detailCrops: $('detailCrops').checked, groupProducts: $('groupProducts').checked,
    presets: selectedPresets() });
}
$('recipeSaveBtn').addEventListener('click', async function () {
  await refreshPremium();
  if (!premium) { openPremium(); return; }
  try { localStorage.setItem('shelfready-recipe', JSON.stringify(collectRecipe()));
    setStatus('Recipe saved on this device' + ($('recipeName').value.trim() ? ' as "' + $('recipeName').value.trim() + '"' : '') +
      '. Next catalogue: drop photos, load recipe, one click.'); }
  catch (e) { setStatus('Could not save the recipe on this device.'); }
});
$('recipeLoadBtn').addEventListener('click', async function () {
  await refreshPremium();
  if (!premium) { openPremium(); return; }
  var r = null;
  try { r = C.recipeClean(JSON.parse(localStorage.getItem('shelfready-recipe') || 'null')); } catch (e) {}
  if (!r || !Object.keys(r).length) { setStatus('No saved recipe yet — set up once and save it.'); return; }
  ['tolerance','padRange','qualityRange','backdropSel','brandColour','watermark','prefixInput']
    .forEach(function (id) { if (r[id] != null && $(id)) $(id).value = r[id]; });
  ['shadow','brighten','studioFix','detailCrops','groupProducts']
    .forEach(function (id) { if (typeof r[id] === 'boolean' && $(id)) $(id).checked = r[id]; });
  if (r.presets && r.presets.length)
    Array.from($('presets').querySelectorAll('input')).forEach(function (i) {
      i.checked = r.presets.indexOf(i.value) >= 0; });
  syncSettingLabels();
  setStatus('Recipe loaded — your packs, backdrop, watermark and extras are set. Just press Make my packs.');
});
['studioFix', 'backdropSel'].forEach(function (id) {
  document.addEventListener('change', function (ev) {
    if (ev.target.id !== id || premium) return;
    if (id === 'studioFix' ? ev.target.checked : ev.target.value) openPremium();
  });
});
document.addEventListener('change', async function (ev) {
  if (ev.target.id !== 'logoInput') return;
  var f = ev.target.files[0]; if (!f) { logoBitmap = null; return; }
  try { logoBitmap = await createImageBitmap(f); setStatus('Shop logo ready — it goes on Meesho/WhatsApp/Instagram packs.'); }
  catch (e) { logoBitmap = null; setStatus('Could not read that logo image.'); }
  if (!premium && logoBitmap) openPremium();
});
$('freeSubsetBtn').addEventListener('click', function () {
  $('premiumModal').hidden = true;
  processAll({ freeSubset: true });
});
$('closePremium').addEventListener('click', function () { $('premiumModal').hidden = true; });
$('activateBtn').addEventListener('click', async function () {
  if (await C.validLicence($('licenceInput').value)) {
    premium = true; localStorage.setItem('shelfready-licence', $('licenceInput').value.trim());
    if (window.trackLicence) { var _l2=C.parseLicence($('licenceInput').value); trackLicence('shelfready', $('licenceInput').value, _l2&&_l2.payload.buyer, _l2&&_l2.payload.company); }
    $('premiumBtn').textContent = 'Premium active';
    $('licenceStatus').textContent = 'Activated. Thank you.';
    setTimeout(function () { $('premiumModal').hidden = true; }, 700);
  } else {
    $('licenceStatus').textContent = 'That key does not check out — signed keys cannot be edited. Check you pasted the whole key, or email us.';
  }
});
$('templateBtn').addEventListener('click', function () {
  var blob = new Blob([C.skuTemplateCsv(photos.map(function(p){return p.name;}))], {type:'text/csv'});
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'shelfready-sku-template.csv'; a.click();
  setStatus('Template downloaded — fill the sku column, then load it above.');
});
$('dedupeBtn').addEventListener('click', function () {
  var losers = C.duplicateLosers(photos);
  if (!losers.length) { setStatus('No duplicates found.'); return; }
  losers.forEach(function(i){ var p = photos[i];
    if (p.bitmap.close) p.bitmap.close(); if (p.url) URL.revokeObjectURL(p.url);
    photos.splice(i,1); });
  renderGrid(); setStatus('Removed ' + losers.length + ' weaker duplicate(s), kept the sharpest.');
});
$('sortBtn').addEventListener('click', function () {
  photos.sort(function(a,b){ return C.readinessScore(C.qualityFlags(a)) - C.readinessScore(C.qualityFlags(b)); });
  renderGrid(); setStatus('Sorted worst first — fix or remove the top tiles.');
});
$('processBtn').addEventListener('click', function () { processAll(); });

function setStatus(t) { $('status').textContent = t; }
function restoreSettings() {
  try { var st = JSON.parse(localStorage.getItem('shelfready-settings') || '{}');
    ['tolerance','padRange','qualityRange'].forEach(function(id){ if (st[id] && $(id)) $(id).value = st[id]; });
    ['shadow','brighten'].forEach(function(id){ if (typeof st[id] === 'boolean' && $(id)) $(id).checked = st[id]; });
  } catch(e) {}
  syncSettingLabels();
}
function saveSettings() {
  try { localStorage.setItem('shelfready-settings', JSON.stringify({
    tolerance: $('tolerance').value, padRange: $('padRange').value,
    qualityRange: $('qualityRange').value, shadow: $('shadow').checked,
    brighten: $('brighten').checked })); } catch(e) {}
  syncSettingLabels();
}
function syncSettingLabels() {
  if ($('padVal')) $('padVal').textContent = $('padRange').value + '%';
  if ($('qualityVal')) $('qualityVal').textContent = $('qualityRange').value + '%';
}
['tolerance','padRange','qualityRange','shadow','brighten'].forEach(function(id){
  document.addEventListener('change', function(ev){ if (ev.target.id === id) saveSettings(); });
  document.addEventListener('input', function(ev){ if (ev.target.id === id) syncSettingLabels(); });
});
async function sha256Hex(bytes) {
  var h = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(h)).map(function(b){ return b.toString(16).padStart(2,'0'); }).join('');
}

async function addFiles(fileList) {
  var files = Array.from(fileList).filter(function (f) { return /^image\//.test(f.type); });
  if (!files.length) { setStatus('No image files found in that drop.'); return; }
  var skipped = [];
  for (var i = 0; i < files.length; i++) {
    try {
      var bmp;
      try { bmp = await createImageBitmap(files[i], { imageOrientation: 'from-image' }); }
      catch (e2) { bmp = await createImageBitmap(files[i]); }
      var stats = measure(bmp);
      photos.push({ file: files[i], name: files[i].name, bitmap: bmp,
        width: bmp.width, height: bmp.height, hash: stats.hash,
        sharpness: stats.sharpness, meanLuma: stats.meanLuma, touchesEdge: stats.touchesEdge,
        occupancy: stats.occupancy, colourCast: stats.colourCast,
        avgR: stats.avgR, avgG: stats.avgG, avgB: stats.avgB });
    } catch (e) { skipped.push(files[i].name); }
  }
  $('controls').hidden = false;
  renderGrid();
  var seenBefore = [];
  try { seenBefore = C.alreadyProcessed(photos.map(function (p) { return p.hash; }),
    JSON.parse(localStorage.getItem('shelfready-processed') || '[]')); } catch (e) {}
  setStatus(photos.length + ' photo(s) ready.' +
    (premium && seenBefore.length ? ' ' + seenBefore.length +
      ' of these were already processed in an earlier catalogue — check before listing twice.' : '') +
    (skipped.length ? ' Could not read: ' + skipped.join(', ') + ' (HEIC: export as JPG first).' : '') +
    (!premium && photos.length > C.FREE_LIMIT ? ' Free covers ' + C.FREE_LIMIT + ' — premium does the whole batch.' : ''));
}

function measure(bmp) {
  var w = 160, h = Math.max(1, Math.round(160 * bmp.height / bmp.width));
  var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  var ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0, w, h);
  var d = ctx.getImageData(0, 0, w, h).data;
  var luma = new Float32Array(w * h), sum = 0;
  for (var i = 0; i < w * h; i++) {
    luma[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    sum += luma[i];
  }
  var lap = 0, n = 0;
  for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
    var idx = y * w + x;
    lap += Math.abs(4 * luma[idx] - luma[idx - 1] - luma[idx + 1] - luma[idx - w] - luma[idx + w]);
    n++;
  }
  // 8x8 average hash for duplicate detection
  var hash = '', cellW = w / 8, cellH = h / 8, mean = sum / (w * h);
  for (var cy = 0; cy < 8; cy++) for (var cx = 0; cx < 8; cx++) {
    var s = 0, c = 0;
    for (var yy = Math.floor(cy * cellH); yy < (cy + 1) * cellH; yy++)
      for (var xx = Math.floor(cx * cellW); xx < (cx + 1) * cellW; xx++) { s += luma[yy * w + xx]; c++; }
    hash += (s / c > mean ? '1' : '0');
  }
  var corner = (luma[0] + luma[w-1] + luma[(h-1)*w] + luma[h*w-1]) / 4, edgeDiff = 0, edgeN = 0;
  for (var ex = 0; ex < w; ex++) { [ex, (h-1)*w+ex].forEach(function(i){ edgeN++; if (Math.abs(luma[i]-corner) > 45) edgeDiff++; }); }
  for (var ey = 0; ey < h; ey++) { [ey*w, ey*w+w-1].forEach(function(i){ edgeN++; if (Math.abs(luma[i]-corner) > 45) edgeDiff++; }); }
  var rSum=0,gSum=0,bSum=0,fg=0;
  for (var q=0;q<w*h;q++){ rSum+=d[q*4]; gSum+=d[q*4+1]; bSum+=d[q*4+2]; if (Math.abs(luma[q]-corner)>38) fg++; }
  return { sharpness: n ? lap / n : 0, meanLuma: mean, hash: hash,
    touchesEdge: edgeN && edgeDiff / edgeN > 0.18,
    occupancy: fg/(w*h), colourCast: Math.abs(rSum-bSum)/(w*h),
    avgR: rSum/(w*h), avgG: gSum/(w*h), avgB: bSum/(w*h) };
}

function renderGrid() {
  var sum = C.batchSummary(photos);
  if ($('batchSummary')) $('batchSummary').textContent = photos.length ?
    sum.total + ' photo(s) · average readiness ' + sum.average + '/100 · ' +
    sum.ready + ' ready · ' + sum.needsFix + ' to fix' +
    (sum.duplicates ? ' · ' + sum.duplicates + ' in duplicate groups' : '') : '';
  var dupes = {};
  C.duplicateGroups(photos).forEach(function (g) { g.forEach(function (i) { dupes[i] = true; }); });
  $('grid').innerHTML = '';
  photos.forEach(function (p, i) {
    var flags = C.qualityFlags(p);
    if (dupes[i]) flags.push('possible-duplicate');
    var tile = document.createElement('div'); tile.className = 'tile';
    var img = document.createElement('img');
    if (!p.url) p.url = URL.createObjectURL(p.file); img.src = p.url; img.alt = p.name;
    var cap = document.createElement('p');
    var score = C.readinessScore(flags);
    cap.innerHTML = '<strong></strong><br>' + p.width + '×' + p.height +
      ' · <span class="score">readiness ' + score + '/100</span><br>' +
      (flags.length ? '<span class="flag">' + flags.join(', ') + '</span><br><span class="small">' +
        flags.map(function(f){return C.FLAG_HELP[f]||'';}).join(' ') + '</span>'
        : '<span class="ok">looks fine</span>');
    cap.querySelector('strong').textContent = p.name;
    var rm = document.createElement('button'); rm.className='remove ghost'; rm.textContent='Remove';
    rm.addEventListener('click', function(){ if(p.bitmap.close)p.bitmap.close(); if(p.url)URL.revokeObjectURL(p.url);
      photos.splice(i,1); renderGrid(); if(!photos.length)$('controls').hidden=true;
      setStatus(photos.length+' photo(s) ready.'); });
    var rot = document.createElement('button'); rot.className='ghost'; rot.textContent='Rotate 90°';
    rot.addEventListener('click', async function(){
      var cv=document.createElement('canvas'); cv.width=p.height; cv.height=p.width;
      var cx=cv.getContext('2d'); cx.translate(cv.width/2,cv.height/2); cx.rotate(Math.PI/2);
      cx.drawImage(p.bitmap,-p.width/2,-p.height/2);
      var bmp=await createImageBitmap(cv);
      if(p.bitmap.close)p.bitmap.close();
      p.bitmap=bmp; p.width=bmp.width; p.height=bmp.height;
      var st=measure(bmp); p.hash=st.hash; p.sharpness=st.sharpness; p.meanLuma=st.meanLuma;
      p.touchesEdge=st.touchesEdge; p.occupancy=st.occupancy; p.colourCast=st.colourCast;
      p.avgR=st.avgR; p.avgG=st.avgG; p.avgB=st.avgB;
      cv.toBlob(function(b){ if(p.url)URL.revokeObjectURL(p.url);
        p.file=new File([b],p.name,{type:'image/jpeg'}); p.url=URL.createObjectURL(p.file); renderGrid(); },'image/jpeg',0.95);
    });
    tile.appendChild(rm); tile.appendChild(img); tile.appendChild(cap); tile.appendChild(rot);
    if (p.previewUrl) {
      img.src = p.previewUrl;
      var cmp = document.createElement('button'); cmp.className = 'ghost'; cmp.textContent = 'See before';
      cmp.addEventListener('click', function () {
        var showingAfter = img.src === p.previewUrl;
        if (!p.origUrl) p.origUrl = URL.createObjectURL(p.file);
        img.src = showingAfter ? p.origUrl : p.previewUrl;
        cmp.textContent = showingAfter ? 'See after' : 'See before';
      });
      tile.appendChild(cmp);
    }
    $('grid').appendChild(tile);
  });
}

// Remove plain background: flood-fill from the borders through pixels close
// to a corner colour (wall/table/sheet can differ), stopping at sharp edges
// so a white sole or steel body is not eaten. Enclosed background (inside a
// handle loop) close to a corner colour is cleared too.
function cleanedCanvas(photo, tolerance) {
  var maxSide = 1600;
  var scale = Math.min(1, maxSide / Math.max(photo.width, photo.height));
  var w = Math.round(photo.width * scale), h = Math.round(photo.height * scale);
  var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  var ctx = cv.getContext('2d'); ctx.drawImage(photo.bitmap, 0, 0, w, h);
  var img = ctx.getImageData(0, 0, w, h), d = img.data;
  var corners = [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]].map(function (c) {
    var i = (c[1] * w + c[0]) * 4; return [d[i], d[i + 1], d[i + 2]];
  });
  var tol = tolerance + 27, n = w * h;
  var cand = new Uint8Array(n), near = new Uint8Array(n);
  for (var p = 0; p < n; p++) {
    var i = p * 4, best = 1e9;
    for (var k = 0; k < 4; k++) {
      var dist = C.colourDist(d[i], d[i + 1], d[i + 2], corners[k][0], corners[k][1], corners[k][2]);
      if (dist < best) best = dist;
    }
    if (best < tol) cand[p] = 1;
    if (best < 45) near[p] = 1;
  }
  var bg = new Uint8Array(n), queue = new Int32Array(n), head = 0, tail = 0;
  function seed(p) { if (cand[p] && !bg[p]) { bg[p] = 1; queue[tail++] = p; } }
  for (var x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (var y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (head < tail) {
    var cur = queue[head++], cx = cur % w, cy = (cur - cx) / w, ci = cur * 4;
    var nb = [cx > 0 ? cur - 1 : -1, cx < w - 1 ? cur + 1 : -1,
              cy > 0 ? cur - w : -1, cy < h - 1 ? cur + w : -1];
    for (var j = 0; j < 4; j++) {
      var q = nb[j];
      if (q < 0 || bg[q] || !cand[q]) continue;
      var qi = q * 4;
      if (C.colourDist(d[qi], d[qi + 1], d[qi + 2], d[ci], d[ci + 1], d[ci + 2]) < 42) {
        bg[q] = 1; queue[tail++] = q;
      }
    }
  }
  var minX = w, minY = h, maxX = 0, maxY = 0;
  for (var p2 = 0; p2 < n; p2++) {
    d[p2 * 4 + 3] = (bg[p2] || near[p2]) ? 0 : 255;
    if (d[p2 * 4 + 3] > 40) {
      var px = p2 % w, py = (p2 - px) / w;
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (maxX <= minX || maxY <= minY) return { canvas: cv, box: { x: 0, y: 0, w: w, h: h } };
  return { canvas: cv, box: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } };
}

// Premium studio fix: per-photo exposure + white-balance gains, then a
// gentle unsharp pass. Clamped in core so colour is corrected, not invented.
function applyStudioFix(cleaned, photo) {
  var cv = cleaned.canvas, ctx = cv.getContext('2d');
  var img = ctx.getImageData(0, 0, cv.width, cv.height), d = img.data;
  var g = C.studioGains(photo.avgR || 128, photo.avgG || 128, photo.avgB || 128, photo.meanLuma);
  for (var i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    d[i] = Math.min(255, d[i] * g.r);
    d[i + 1] = Math.min(255, d[i + 1] * g.g);
    d[i + 2] = Math.min(255, d[i + 2] * g.b);
  }
  ctx.putImageData(img, 0, 0);
  // Unsharp mask via blurred copy difference, kept subtle.
  try {
    var blur = document.createElement('canvas'); blur.width = cv.width; blur.height = cv.height;
    var bctx = blur.getContext('2d'); bctx.filter = 'blur(2px)'; bctx.drawImage(cv, 0, 0);
    var bd = bctx.getImageData(0, 0, cv.width, cv.height).data;
    var out = ctx.getImageData(0, 0, cv.width, cv.height), od = out.data;
    for (var j = 0; j < od.length; j += 4) {
      if (!od[j + 3]) continue;
      for (var c = 0; c < 3; c++)
        od[j + c] = Math.max(0, Math.min(255, od[j + c] + (od[j + c] - bd[j + c]) * 0.55));
    }
    ctx.putImageData(out, 0, 0);
  } catch (e) { /* sharpening is best-effort; gains already applied */ }
  return cleaned;
}
function drawBackdrop(ctx, preset, mode, brandColour) {
  if (mode === 'brand') {
    ctx.fillStyle = brandColour || '#f3e2cf'; ctx.fillRect(0, 0, preset.w, preset.h);
    var grad = ctx.createLinearGradient(0, 0, 0, preset.h);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.72, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, preset.w, preset.h);
  } else { // soft studio
    var g2 = ctx.createLinearGradient(0, 0, 0, preset.h);
    g2.addColorStop(0, '#f7f3ec'); g2.addColorStop(0.7, '#efe7da'); g2.addColorStop(1, '#e2d5c2');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, preset.w, preset.h);
  }
}

async function processAll(opts) {
  opts = opts || {};
  await refreshPremium(); // tamper lock: re-verify signed key before every batch
  var freeSubset = !!opts.freeSubset && !premium;
  var batch = freeSubset ? photos.slice(0, C.FREE_LIMIT) : photos;
  var presetKeys = freeSubset ? ['meesho'] : selectedPresets();
  if (!presetKeys.length) { setStatus('Pick at least one marketplace pack.'); return; }
  var watermark = freeSubset ? '' : $('watermark').value.trim();
  var prefix = freeSubset ? '' : ($('prefixInput') ? $('prefixInput').value.trim() : '');
  var studio = !freeSubset && $('studioFix') && $('studioFix').checked;
  var backdrop = freeSubset ? '' : ($('backdropSel') ? $('backdropSel').value : '');
  var grouping = !freeSubset && $('groupProducts') && $('groupProducts').checked;
  var detail = !freeSubset && $('detailCrops') && $('detailCrops').checked;
  var sizeRows = freeSubset ? [] : C.parseSizeChart($('sizeChartText') ? $('sizeChartText').value : '');
  var featLines = freeSubset ? [] : C.featureLines($('featureText') ? $('featureText').value : '');
  var namePattern = freeSubset ? '' : ($('namePattern') ? $('namePattern').value.trim() : '');
  var hasVariants = Object.values(catalogueMap).some(function (r) { return r.colour || r.size; });
  var gate = C.canProcess(batch.length, presetKeys, premium,
    { watermark: !!watermark, sku: !freeSubset && (Object.keys(skuMap).length > 0 || !!prefix),
      studio: studio, backdrop: !!backdrop, logo: !freeSubset && !!logoBitmap,
      detail: detail, sizeChart: sizeRows.length > 0, feature: featLines.length > 0,
      variants: !freeSubset && hasVariants, grouping: grouping });
  if (!gate.ok) { openPremium(); setStatus('That is a premium batch — your numbers are on the premium card.'); return; }
  var tolerance = Number($('tolerance').value);
  var heroIdx = premium ? C.heroPick(batch) : -1;
  var groups = [], heroSet = {}, groupOf = {}, orderInGroup = {};
  if (premium && grouping) {
    groups = C.groupProducts(batch.map(function (p, i) {
      return Object.assign({}, p, { sku: skuMap[p.name.toLowerCase()] ||
        (prefix ? C.sequenceSku(prefix, i) : '') });
    }));
    groups.forEach(function (g) {
      heroSet[g.hero] = g.key;
      var rest = g.indexes.filter(function (i) { return i !== g.hero; });
      orderInGroup[g.hero] = 1;
      rest.forEach(function (i, j) { orderInGroup[i] = j + 2; });
      g.indexes.forEach(function (i) { groupOf[i] = g.key; });
    });
  } else if (premium && heroIdx >= 0) { heroSet[heroIdx] = ''; orderInGroup[heroIdx] = 1; }
  var variantRows = [], heroCleaned = null;
  var outFiles = [], reportLines = [], seenNames = {}, manifestRows = [], listingRows = [];
  $('processBtn').disabled = true;
  try {
  for (var i = 0; i < batch.length; i++) {
    setStatus('Working on ' + (i + 1) + ' of ' + batch.length + '…');
    $('progressWrap').hidden=false; $('progressBar').style.width=Math.round(i/batch.length*100)+'%';
    await new Promise(function (r) { setTimeout(r, 0); });
    var p = batch[i];
    var cleaned = cleanedCanvas(p, tolerance);
    if (studio) cleaned = applyStudioFix(cleaned, p);
    var sku = freeSubset ? '' : (skuMap[p.name.toLowerCase()] || (prefix ? C.sequenceSku(prefix, i) : ''));
    if (premium && (i in heroSet) && !heroCleaned) heroCleaned = cleaned;
    if (premium && detail && (i in heroSet)) {
      var crops = C.detailCropRects(cleaned.box.w, cleaned.box.h);
      for (var dc = 0; dc < crops.length; dc++) {
        var dcv = document.createElement('canvas'); dcv.width = 1080; dcv.height = 1080;
        var dctx = dcv.getContext('2d');
        dctx.fillStyle = '#ffffff'; dctx.fillRect(0, 0, 1080, 1080);
        dctx.drawImage(cleaned.canvas, cleaned.box.x + crops[dc].x, cleaned.box.y + crops[dc].y,
          crops[dc].w, crops[dc].h, 0, 0, 1080, 1080);
        var dblob = await new Promise(function (res) { dcv.toBlob(res, 'image/jpeg', 0.92); });
        if (dblob) outFiles.push({ name: C.uniqueName('extras/' +
          (groupOf[i] || C.productKey(p.name, sku)) + '-' + crops[dc].label + '.jpg', seenNames),
          bytes: new Uint8Array(await dblob.arrayBuffer()) });
      }
    }
    for (var k = 0; k < presetKeys.length; k++) {
      var key = presetKeys[k], preset = C.PRESETS[key];
      var cv = document.createElement('canvas'); cv.width = preset.w; cv.height = preset.h;
      var ctx = cv.getContext('2d');
      var strictPack = C.STRICT_PACKS.indexOf(key) >= 0;
      if (preset.bg !== 'transparent') {
        if (backdrop && !strictPack) drawBackdrop(ctx, preset, backdrop, $('brandColour') ? $('brandColour').value : '');
        else { ctx.fillStyle = preset.bg === 'white' ? '#ffffff' : preset.bg; ctx.fillRect(0, 0, preset.w, preset.h); }
      }
      var rect = C.fitRect(cleaned.box.w, cleaned.box.h,
        Object.assign({}, preset, { pad: Number($('padRange').value)/100 }));
      if ($('shadow').checked && preset.bg !== 'transparent' && key !== 'amazon' && key !== 'flipkart') {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.ellipse(rect.x + rect.w / 2, rect.y + rect.h + preset.h * 0.012, rect.w * 0.36, preset.h * 0.014, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.restore();
      }
      if ($('brighten') && $('brighten').checked) { try { ctx.filter = 'brightness(1.06) contrast(1.05)'; } catch(e){} }
      ctx.drawImage(cleaned.canvas, cleaned.box.x, cleaned.box.y, cleaned.box.w, cleaned.box.h,
        rect.x, rect.y, rect.w, rect.h);
      try { ctx.filter = 'none'; } catch(e){}
      if (watermark && key !== 'amazon' && key !== 'flipkart' && key !== 'myntra' && key !== 'ajio') {
        ctx.font = '600 ' + Math.round(preset.w * 0.028) + 'px sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.textAlign = 'right';
        ctx.fillText(watermark, preset.w - preset.w * 0.03, preset.h - preset.h * 0.03);
      }
      if (!freeSubset && logoBitmap && !strictPack && preset.bg !== 'transparent') {
        var lw = preset.w * 0.18, lh = lw * logoBitmap.height / logoBitmap.width;
        ctx.save(); ctx.globalAlpha = 0.92;
        ctx.drawImage(logoBitmap, preset.w - lw - preset.w * 0.03, preset.h - lh - preset.h * 0.03, lw, lh);
        ctx.restore();
      }
      var blob = null, quality = Number($('qualityRange').value)/100;
      for (var attempt = 0; attempt < 6; attempt++) {
        blob = await new Promise(function (res) {
          cv.toBlob(res, preset.bg === 'transparent' ? 'image/png' : 'image/jpeg', quality);
        });
        if (!blob || !preset.maxKB || blob.size <= preset.maxKB * 1024) break;
        quality = Math.max(0.45, quality - 0.12);
      }
      if (!blob) throw new Error('Could not encode ' + p.name);
      var bytes = new Uint8Array(await blob.arrayBuffer());
      var isHero = premium && (i in heroSet);
      var cat = catalogueMap[p.name.toLowerCase()] || {};
      var fileBase = namePattern
        ? C.applyNamePattern(namePattern, { sku: sku || C.productKey(p.name), colour: cat.colour,
            size: cat.size, n: orderInGroup[i] || i + 1, pack: key }) +
          (preset.bg === 'transparent' ? '.png' : '.jpg')
        : C.skuName(p.name, sku, key);
      var outName = C.uniqueName(key + '/' + (isHero ? '00-MAIN-' : '') + fileBase, seenNames);
      outFiles.push({ name: outName, bytes: bytes });
      var pflags = C.qualityFlags(p);
      manifestRows.push({ output: outName, source: p.name, sku: sku, marketplace: preset.label,
        width: preset.w, height: preset.h, readiness: C.readinessScore(pflags), flags: pflags,
        sha256: await sha256Hex(bytes) });
      listingRows.push({ marketplace: preset.label, sku: sku, output: outName,
        order: orderInGroup[i] || i + 2, role: isHero ? 'main' : 'additional',
        readiness: C.readinessScore(pflags) });
      if (k === 0 && premium && (grouping || hasVariants)) {
        var existing = variantRows.filter(function (r) {
          return r.product === (groupOf[i] || C.productKey(p.name, sku)) &&
            r.colour === (cat.colour || '') && r.size === (cat.size || ''); })[0];
        if (!existing) { existing = { product: groupOf[i] || C.productKey(p.name, sku),
          sku: sku, colour: cat.colour || '', size: cat.size || '', mainImage: '', images: 0 };
          variantRows.push(existing); }
        existing.images++;
        if (isHero) existing.mainImage = outName;
      }
      if (k === 0) { if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        p.previewUrl = URL.createObjectURL(blob); }
    }
    var flags = C.qualityFlags(p);
    reportLines.push(p.name + ' — readiness ' + C.readinessScore(flags) + '/100 — ' + (flags.length ? flags.join(', ') : 'ok'));
  }
  if (premium) {
    outFiles.push({ name: 'listing-manifest.csv',
      bytes: new TextEncoder().encode(C.manifestCsv(manifestRows)) });
    outFiles.push({ name: 'quality-report.txt',
      bytes: new TextEncoder().encode('ShelfReady quality check\n\n' + reportLines.join('\n') + '\n') });
    outFiles.push({ name: 'listing-sheet.csv',
      bytes: new TextEncoder().encode(C.listingSheetCsv(listingRows)) });
    outFiles.push({ name: 'listing-rescue.txt',
      bytes: new TextEncoder().encode(C.rescueReport(batch)) });
    outFiles.push({ name: 'upload-checklist.txt',
      bytes: new TextEncoder().encode(C.uploadChecklist(presetKeys, batch.length)) });
    if (variantRows.length) outFiles.push({ name: 'variant-sheet.csv',
      bytes: new TextEncoder().encode(C.variantSheetCsv(variantRows)) });
    if (sizeRows.length) {
      var scv = document.createElement('canvas'); scv.width = 1080; scv.height = 1350;
      var sctx = scv.getContext('2d');
      sctx.fillStyle = '#ffffff'; sctx.fillRect(0, 0, 1080, 1350);
      sctx.fillStyle = '#16202c'; sctx.textAlign = 'center';
      sctx.font = '700 64px sans-serif'; sctx.fillText('Size chart', 540, 130);
      sctx.font = '400 34px sans-serif'; sctx.fillStyle = '#5b636c';
      sctx.fillText('Please check your size before ordering', 540, 190);
      var cols = Math.max.apply(null, sizeRows.map(function (r) { return r.length; }));
      var rowH = Math.min(96, 980 / sizeRows.length), top = 280;
      sizeRows.forEach(function (row, ri) {
        var y = top + ri * rowH;
        sctx.fillStyle = ri === 0 ? '#16202c' : (ri % 2 ? '#f6f2ea' : '#ffffff');
        sctx.fillRect(90, y, 900, rowH);
        sctx.fillStyle = ri === 0 ? '#ffffff' : '#16202c';
        sctx.font = (ri === 0 ? '700 ' : '400 ') + Math.min(44, rowH * 0.5) + 'px sans-serif';
        row.forEach(function (cell, ci) {
          sctx.fillText(cell, 90 + (ci + 0.5) * (900 / cols), y + rowH * 0.66); });
      });
      var sblob = await new Promise(function (res) { scv.toBlob(res, 'image/jpeg', 0.92); });
      if (sblob) outFiles.push({ name: 'extras/size-chart.jpg',
        bytes: new Uint8Array(await sblob.arrayBuffer()) });
    }
    if (featLines.length && heroCleaned) {
      var fcv = document.createElement('canvas'); fcv.width = 1080; fcv.height = 1350;
      var fctx = fcv.getContext('2d');
      fctx.fillStyle = '#ffffff'; fctx.fillRect(0, 0, 1080, 1350);
      var hrect = C.fitRect(heroCleaned.box.w, heroCleaned.box.h,
        { w: 1080, h: 880, pad: 0.05 });
      fctx.drawImage(heroCleaned.canvas, heroCleaned.box.x, heroCleaned.box.y,
        heroCleaned.box.w, heroCleaned.box.h, hrect.x, hrect.y, hrect.w, hrect.h);
      fctx.fillStyle = '#16202c'; fctx.fillRect(0, 900, 1080, 450);
      fctx.fillStyle = '#ffffff'; fctx.textAlign = 'left';
      featLines.forEach(function (line, li) {
        fctx.font = '600 46px sans-serif';
        fctx.fillText('✓  ' + line, 80, 990 + li * 78); });
      var fblob = await new Promise(function (res) { fcv.toBlob(res, 'image/jpeg', 0.92); });
      if (fblob) outFiles.push({ name: 'extras/feature-card.jpg',
        bytes: new Uint8Array(await fblob.arrayBuffer()) });
    }
    try { var reg = JSON.parse(localStorage.getItem('shelfready-processed') || '[]');
      batch.forEach(function (p) { if (p.hash && reg.indexOf(p.hash) < 0) reg.push(p.hash); });
      localStorage.setItem('shelfready-processed', JSON.stringify(reg.slice(-5000))); } catch (e) {}
    var lic = C.parseLicence(localStorage.getItem('shelfready-licence') || '');
    outFiles.push({ name: 'provenance.txt', bytes: new TextEncoder().encode(
      'ShelfReady provenance\nGenerated: ' + new Date().toISOString() +
      '\nLicensed to: ' + (lic ? lic.payload.buyer + ' <' + lic.payload.email + '>' : 'premium') +
      '\nPhotos: ' + batch.length + ' · Packs: ' + presetKeys.join(', ') +
      '\nProcessed locally in the browser. Outputs re-encoded; EXIF/GPS stripped.' +
      '\nFile fingerprints (SHA-256) are in listing-manifest.csv.\n') });
  }
  var zip = C.zipStore(outFiles);
  var url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
  var a = document.createElement('a');
  a.href = url; a.download = 'shelfready.zip'; a.click();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  $('report').hidden = false;
  $('reportBody').innerHTML = reportLines.map(function (l) {
    var d = document.createElement('div'); d.textContent = l; return d.outerHTML;
  }).join('');
  $('progressBar').style.width='100%';
  setStatus('Done — ' + outFiles.length + ' file(s) in shelfready.zip. Check one pack before uploading the full catalogue.');
  photos.forEach(function(p){ if(p.previewUrl){ p.url=p.previewUrl; } }); renderGrid();
  var ns = $('nextStep');
  if (ns) {
    if (!premium) {
      var left = photos.length - batch.length;
      var otherPacks = Object.keys(C.PRESETS).filter(function (k) { return presetKeys.indexOf(k) < 0; })
        .map(function (k) { return C.PRESETS[k].label; });
      ns.innerHTML = '<h2>Meesho pack done. The catalogue is not finished.</h2><p>' +
        (left > 0 ? left + ' photo(s) are still unprocessed. ' : '') +
        'The same photos still need ' + otherPacks.join(', ') +
        ' — plus studio fix, hero pick, listing sheet and rescue report. Premium does all of it in one ZIP, for this and every future catalogue.</p>' +
        '<p><button id="nextStepBtn" class="primary" type="button">Finish the whole catalogue</button></p>';
      ns.hidden = false;
      $('nextStepBtn').addEventListener('click', openPremium);
    } else {
      ns.innerHTML = '<h2>Launch pack ready.</h2><p>Upload 00-MAIN first in each marketplace folder, ' +
        'follow listing-sheet.csv order, add extras/ (detail crops, size chart, feature card) as additional images, ' +
        'and clear anything in listing-rescue.txt before bulk upload.</p>';
      ns.hidden = false;
    }
  }
  } catch (err) { setStatus('Stopped: ' + err.message + ' Nothing was downloaded; try a smaller batch.'); }
  $('processBtn').disabled = false;
}
