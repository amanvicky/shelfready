'use strict';
var C = window.CatalogueCore;
var photos = []; // {file, name, bitmap, width, height, hash, sharpness, meanLuma, touchesEdge}
var skuMap = {};
var premium = localStorage.getItem('cpp-premium') === '1';

var $ = function (id) { return document.getElementById(id); };

Object.keys(C.PRESETS).forEach(function (key) {
  var p = C.PRESETS[key];
  var label = document.createElement('label');
  var locked = !premium && C.FREE_PRESETS.indexOf(key) < 0;
  label.innerHTML = '<input type="checkbox" value="' + key + '"' +
    (key === 'amazon' ? ' checked' : '') + '> ' + p.label + ' ' + p.w + '×' + p.h +
    (locked ? ' <span class="flag">premium</span>' : '');
  $('presets').appendChild(label);
});
if (premium) $('premiumBtn').textContent = 'Premium active';

var drop = $('drop');
drop.addEventListener('click', function () { $('fileInput').click(); });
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
  photos = []; $('grid').innerHTML = ''; $('report').hidden = true; $('controls').hidden = true; setStatus('');
});
$('premiumBtn').addEventListener('click', function () { $('premiumModal').hidden = false; });
$('closePremium').addEventListener('click', function () { $('premiumModal').hidden = true; });
$('activateBtn').addEventListener('click', function () {
  if (C.validLicence($('licenceInput').value)) {
    premium = true; localStorage.setItem('cpp-premium', '1');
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
  for (var i = 0; i < files.length; i++) {
    try {
      var bmp = await createImageBitmap(files[i]);
      var stats = measure(bmp);
      photos.push({ file: files[i], name: files[i].name, bitmap: bmp,
        width: bmp.width, height: bmp.height, hash: stats.hash,
        sharpness: stats.sharpness, meanLuma: stats.meanLuma, touchesEdge: stats.touchesEdge });
    } catch (e) { /* unreadable file: skip, reported in grid count */ }
  }
  $('controls').hidden = false;
  renderGrid();
  setStatus(photos.length + ' photo(s) ready.' +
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
  return { sharpness: n ? lap / n : 0, meanLuma: mean, hash: hash, touchesEdge: false };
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
    img.src = URL.createObjectURL(p.file); img.alt = p.name;
    var cap = document.createElement('p');
    cap.innerHTML = '<strong></strong><br>' + p.width + '×' + p.height + '<br>' +
      (flags.length ? '<span class="flag">' + flags.join(', ') + '</span>' : '<span class="ok">looks fine</span>');
    cap.querySelector('strong').textContent = p.name;
    tile.appendChild(img); tile.appendChild(cap);
    $('grid').appendChild(tile);
  });
}

// Remove plain background: sample the four corners, fade pixels close to that colour.
function cleanedCanvas(photo, tolerance) {
  var maxSide = 2400;
  var scale = Math.min(1, maxSide / Math.max(photo.width, photo.height));
  var w = Math.round(photo.width * scale), h = Math.round(photo.height * scale);
  var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  var ctx = cv.getContext('2d'); ctx.drawImage(photo.bitmap, 0, 0, w, h);
  var img = ctx.getImageData(0, 0, w, h), d = img.data;
  var corners = [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]];
  var bg = [0, 0, 0];
  corners.forEach(function (c) {
    var i = (c[1] * w + c[0]) * 4;
    bg[0] += d[i] / 4; bg[1] += d[i + 1] / 4; bg[2] += d[i + 2] / 4;
  });
  var minX = w, minY = h, maxX = 0, maxY = 0;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var i2 = (y * w + x) * 4;
    var dist = C.colourDist(d[i2], d[i2 + 1], d[i2 + 2], bg[0], bg[1], bg[2]);
    d[i2 + 3] = C.bgAlpha(dist, tolerance);
    if (d[i2 + 3] > 40) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (maxX <= minX || maxY <= minY) return { canvas: cv, box: { x: 0, y: 0, w: w, h: h } };
  return { canvas: cv, box: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } };
}

async function processAll() {
  var presetKeys = Array.from($('presets').querySelectorAll('input:checked')).map(function (i) { return i.value; });
  if (!presetKeys.length) { setStatus('Pick at least one marketplace pack.'); return; }
  var gate = C.canProcess(photos.length, presetKeys, premium);
  if (!gate.ok) { $('premiumModal').hidden = false; setStatus('That is a premium batch — see the premium card.'); return; }
  var watermark = $('watermark').value.trim();
  if (watermark && !premium) { $('premiumModal').hidden = false; return; }
  var tolerance = Number($('tolerance').value);
  var outFiles = [], reportLines = [];
  $('processBtn').disabled = true;
  for (var i = 0; i < photos.length; i++) {
    setStatus('Working on ' + (i + 1) + ' of ' + photos.length + '…');
    await new Promise(function (r) { setTimeout(r, 0); });
    var p = photos[i];
    var cleaned = cleanedCanvas(p, tolerance);
    var sku = skuMap[p.name.toLowerCase()];
    for (var k = 0; k < presetKeys.length; k++) {
      var key = presetKeys[k], preset = C.PRESETS[key];
      var cv = document.createElement('canvas'); cv.width = preset.w; cv.height = preset.h;
      var ctx = cv.getContext('2d');
      if (preset.bg === 'white') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, preset.w, preset.h); }
      var rect = C.fitRect(cleaned.box.w, cleaned.box.h, preset);
      if ($('shadow').checked && preset.bg === 'white') {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.ellipse(rect.x + rect.w / 2, rect.y + rect.h + preset.h * 0.012, rect.w * 0.36, preset.h * 0.014, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.restore();
      }
      ctx.drawImage(cleaned.canvas, cleaned.box.x, cleaned.box.y, cleaned.box.w, cleaned.box.h,
        rect.x, rect.y, rect.w, rect.h);
      if (watermark) {
        ctx.font = '600 ' + Math.round(preset.w * 0.028) + 'px sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.textAlign = 'right';
        ctx.fillText(watermark, preset.w - preset.w * 0.03, preset.h - preset.h * 0.03);
      }
      var blob = await new Promise(function (res) {
        cv.toBlob(res, preset.bg === 'transparent' ? 'image/png' : 'image/jpeg', 0.92);
      });
      var bytes = new Uint8Array(await blob.arrayBuffer());
      outFiles.push({ name: key + '/' + C.skuName(p.name, sku, key), bytes: bytes });
    }
    var flags = C.qualityFlags(p);
    reportLines.push(p.name + ' — ' + (flags.length ? flags.join(', ') : 'ok'));
  }
  if (premium) {
    outFiles.push({ name: 'quality-report.txt',
      bytes: new TextEncoder().encode('Catalogue Photo Pack quality check\n\n' + reportLines.join('\n') + '\n') });
  }
  var zip = C.zipStore(outFiles);
  var url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
  var a = document.createElement('a');
  a.href = url; a.download = 'catalogue-photo-pack.zip'; a.click();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  $('report').hidden = false;
  $('reportBody').innerHTML = reportLines.map(function (l) {
    var d = document.createElement('div'); d.textContent = l; return d.outerHTML;
  }).join('');
  setStatus('Done — ' + outFiles.length + ' file(s) in catalogue-photo-pack.zip');
  $('processBtn').disabled = false;
}
