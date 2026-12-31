'use strict';
var C = window.ShelfReadyCore;
var photos = []; // {file, name, bitmap, width, height, hash, sharpness, meanLuma, touchesEdge}
var skuMap = {};
var premium = C.validLicence(localStorage.getItem('shelfready-licence') || '');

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
if (premium) $('premiumBtn').textContent = 'Premium active';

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
  f.text().then(function (t) { skuMap = C.parseSkuCsv(t); setStatus('SKU list loaded: ' + Object.keys(skuMap).length + ' entries.'); });
});
$('clearBtn').addEventListener('click', function () {
  photos.forEach(function(p){ if(p.bitmap.close)p.bitmap.close(); if(p.url)URL.revokeObjectURL(p.url); });
  photos = []; skuMap = {}; $('grid').innerHTML = ''; $('report').hidden = true; $('controls').hidden = true;
  $('fileInput').value=''; $('skuInput').value=''; $('watermark').value=''; if($('prefixInput'))$('prefixInput').value=''; setStatus('');
});
$('premiumBtn').addEventListener('click', function () { $('premiumModal').hidden = false; });
$('closePremium').addEventListener('click', function () { $('premiumModal').hidden = true; });
$('activateBtn').addEventListener('click', function () {
  if (C.validLicence($('licenceInput').value)) {
    premium = true; localStorage.setItem('shelfready-licence', $('licenceInput').value.trim().toUpperCase());
    $('premiumBtn').textContent = 'Premium active';
    $('licenceStatus').textContent = 'Activated. Thank you.';
    setTimeout(function () { $('premiumModal').hidden = true; }, 700);
  } else {
    $('licenceStatus').textContent = 'That key does not check out. Check for typos, or email us.';
  }
});
$('processBtn').addEventListener('click', processAll);

function setStatus(t) { $('status').textContent = t; }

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
        sharpness: stats.sharpness, meanLuma: stats.meanLuma, touchesEdge: stats.touchesEdge });
    } catch (e) { skipped.push(files[i].name); }
  }
  $('controls').hidden = false;
  renderGrid();
  setStatus(photos.length + ' photo(s) ready.' +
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
  return { sharpness: n ? lap / n : 0, meanLuma: mean, hash: hash, touchesEdge: edgeN && edgeDiff / edgeN > 0.18 };
}

function renderGrid() {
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
    tile.appendChild(rm); tile.appendChild(img); tile.appendChild(cap);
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

async function processAll() {
  var presetKeys = Array.from($('presets').querySelectorAll('input:checked')).map(function (i) { return i.value; });
  if (!presetKeys.length) { setStatus('Pick at least one marketplace pack.'); return; }
  var watermark = $('watermark').value.trim();
  var prefix = $('prefixInput') ? $('prefixInput').value.trim() : '';
  var gate = C.canProcess(photos.length, presetKeys, premium,
    { watermark: !!watermark, sku: Object.keys(skuMap).length > 0 || !!prefix });
  if (!gate.ok) { $('premiumModal').hidden = false; setStatus('That is a premium batch — see the premium card.'); return; }
  var tolerance = Number($('tolerance').value);
  var outFiles = [], reportLines = [], seenNames = {}, manifestRows = [];
  $('processBtn').disabled = true;
  try {
  for (var i = 0; i < photos.length; i++) {
    setStatus('Working on ' + (i + 1) + ' of ' + photos.length + '…');
    $('progressWrap').hidden=false; $('progressBar').style.width=Math.round(i/photos.length*100)+'%';
    await new Promise(function (r) { setTimeout(r, 0); });
    var p = photos[i];
    var cleaned = cleanedCanvas(p, tolerance);
    var sku = skuMap[p.name.toLowerCase()] || (prefix ? C.sequenceSku(prefix, i) : '');
    for (var k = 0; k < presetKeys.length; k++) {
      var key = presetKeys[k], preset = C.PRESETS[key];
      var cv = document.createElement('canvas'); cv.width = preset.w; cv.height = preset.h;
      var ctx = cv.getContext('2d');
      if (preset.bg !== 'transparent') { ctx.fillStyle = preset.bg === 'white' ? '#ffffff' : preset.bg; ctx.fillRect(0, 0, preset.w, preset.h); }
      var rect = C.fitRect(cleaned.box.w, cleaned.box.h, preset);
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
      var blob = null, quality = 0.92;
      for (var attempt = 0; attempt < 6; attempt++) {
        blob = await new Promise(function (res) {
          cv.toBlob(res, preset.bg === 'transparent' ? 'image/png' : 'image/jpeg', quality);
        });
        if (!blob || !preset.maxKB || blob.size <= preset.maxKB * 1024) break;
        quality = Math.max(0.45, quality - 0.12);
      }
      if (!blob) throw new Error('Could not encode ' + p.name);
      var bytes = new Uint8Array(await blob.arrayBuffer());
      var outName = C.uniqueName(key + '/' + C.skuName(p.name, sku, key), seenNames);
      outFiles.push({ name: outName, bytes: bytes });
      var pflags = C.qualityFlags(p);
      manifestRows.push({ output: outName, source: p.name, sku: sku, marketplace: preset.label,
        width: preset.w, height: preset.h, readiness: C.readinessScore(pflags), flags: pflags });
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
  } catch (err) { setStatus('Stopped: ' + err.message + ' Nothing was downloaded; try a smaller batch.'); }
  $('processBtn').disabled = false;
}
