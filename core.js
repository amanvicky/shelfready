// ShelfReady - shared logic. Runs in the browser and in tests.
(function (root) {
  'use strict';
  // India first: Meesho, Amazon India and Flipkart are the focus.
  var PRESETS = {
    meesho:  { label: 'Meesho',       w: 1080, h: 1080, bg: 'white',       pad: 0.06 },
    amazon:  { label: 'Amazon India', w: 2000, h: 2000, bg: 'white',       pad: 0.06 },
    flipkart:{ label: 'Flipkart',     w: 1500, h: 1500, bg: 'white',       pad: 0.06 },
    myntra:  { label: 'Myntra',       w: 1500, h: 2000, bg: '#f2f2f2',     pad: 0.06, maxKB: 950 },
    ajio:    { label: 'AJIO',         w: 1600, h: 2000, bg: 'white',       pad: 0.06, maxKB: 950 },
    transparent: { label: 'Transparent PNG', w: 2000, h: 2000, bg: 'transparent', pad: 0.06 },
    whatsapp: { label: 'WhatsApp catalogue', w: 1080, h: 1080, bg: 'white', pad: 0.06 },
    instagram: { label: 'Instagram post', w: 1080, h: 1350, bg: 'white', pad: 0.06 }
  };
  var FREE_LIMIT = 10;
  var FREE_PRESETS = ['meesho'];

  function skuName(filename, sku, presetKey, index) {
    var base = (sku && String(sku).trim()) || String(filename || 'photo').replace(/\.[^.]+$/, '');
    base = base.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'photo';
    var ext = PRESETS[presetKey] && PRESETS[presetKey].bg === 'transparent' ? 'png' : 'jpg';
    var n = index ? '-' + index : '';
    return base + n + '-' + presetKey + '.' + ext;
  }

  function parseSkuCsv(text) {
    var map = {};
    String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).forEach(function (line) {
      var parts = [], cur = '', q = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (q) { if (ch === '"') { if (line[i+1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
        else if (ch === '"') q = true;
        else if (ch === ',' || ch === ';') { parts.push(cur); cur = ''; }
        else cur += ch;
      }
      parts.push(cur);
      parts = parts.map(function (s) { return s.trim(); });
      if (parts.length >= 2 && parts[0] && parts[1] && !/^file(name)?$/i.test(parts[0])) {
        map[parts[0].toLowerCase()] = parts[1];
      }
    });
    return map;
  }

  // pixels: {width,height,sharpness (0..), meanLuma}
  function qualityFlags(p) {
    var flags = [];
    if (!p || !p.width) return ['unreadable'];
    if (Math.min(p.width, p.height) < 800) flags.push('low-resolution');
    if (typeof p.sharpness === 'number' && p.sharpness < 60) flags.push('possibly-blurry');
    if (typeof p.meanLuma === 'number' && p.meanLuma < 35) flags.push('very-dark');
    if (typeof p.meanLuma === 'number' && p.meanLuma > 245) flags.push('blown-out');
    if (p.touchesEdge) flags.push('product-touches-edge');
    if (typeof p.occupancy === 'number' && p.occupancy > 0 && p.occupancy < 0.18) flags.push('product-too-small');
    if (typeof p.colourCast === 'number' && p.colourCast > 42) flags.push('colour-cast');
    return flags;
  }

  function duplicateGroups(items) {
    var byHash = {};
    items.forEach(function (it, i) {
      if (!it.hash) return;
      (byHash[it.hash] = byHash[it.hash] || []).push(i);
    });
    return Object.keys(byHash).filter(function (k) { return byHash[k].length > 1; })
      .map(function (k) { return byHash[k]; });
  }

  // Fit source box inside preset canvas with padding. Returns draw rect.
  function fitRect(srcW, srcH, preset) {
    srcW = Math.max(1, srcW || 1); srcH = Math.max(1, srcH || 1);
    var availW = preset.w * (1 - preset.pad * 2);
    var availH = preset.h * (1 - preset.pad * 2);
    var scale = Math.min(availW / srcW, availH / srcH);
    var w = Math.round(srcW * scale), h = Math.round(srcH * scale);
    return { x: Math.round((preset.w - w) / 2), y: Math.round((preset.h - h) / 2), w: w, h: h };
  }

  // Colour distance used by background removal.
  function colourDist(r1, g1, b1, r2, g2, b2) {
    var dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  }
  // Alpha for a pixel given distance to background colour and tolerance.
  function bgAlpha(dist, tolerance) {
    var feather = 28;
    if (dist <= tolerance) return 0;
    if (dist >= tolerance + feather) return 255;
    return Math.round(255 * (dist - tolerance) / feather);
  }

  var FLAG_HELP = {
    'low-resolution': 'Photo is small. Shoot closer or use the rear camera at full size.',
    'possibly-blurry': 'Looks soft. Tap to focus, hold steady, shoot again.',
    'very-dark': 'Too dark. Shoot near a window in daylight.',
    'blown-out': 'Too bright, detail is lost. Avoid direct flash/sun.',
    'product-touches-edge': 'Product is cut at the edge. Step back, keep margin all around.',
    'possible-duplicate': 'Looks like another photo in this batch. Keep one.',
    'unreadable': 'Could not read this file. Export it as JPG and try again.',
    'product-too-small': 'Product fills little of the frame. Move closer so buyers can see detail.',
    'colour-cast': 'Strong yellow/blue tint from room light. Shoot in daylight for true colour.'
  };
  function readinessScore(flags) {
    var score = 100, weights = { 'unreadable': 100, 'low-resolution': 25, 'possibly-blurry': 25,
      'very-dark': 20, 'blown-out': 20, 'product-touches-edge': 15, 'possible-duplicate': 10, 'product-too-small': 12, 'colour-cast': 10 };
    (flags || []).forEach(function (f) { score -= weights[f] || 10; });
    return Math.max(0, score);
  }
  function sequenceSku(prefix, index) {
    var base = String(prefix || 'ITEM').replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'ITEM';
    return base.toUpperCase() + '-' + String(index + 1).padStart(3, '0');
  }
  function manifestCsv(rows) {
    function q(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = ['output_file,source_file,sku,marketplace,width,height,readiness,flags,sha256'];
    rows.forEach(function (r) { lines.push([r.output, r.source, r.sku || '', r.marketplace,
      r.width, r.height, r.readiness, (r.flags || []).join(';'), r.sha256 || ''].map(q).join(',')); });
    return lines.join('\n') + '\n';
  }

  function batchSummary(photos) {
    var dupes = {}; duplicateGroups(photos || []).forEach(function(g){ g.forEach(function(i){ dupes[i]=1; }); });
    var ready=0, fix=0, scores=[];
    (photos||[]).forEach(function(p,i){ var f=qualityFlags(p); if(dupes[i]) f.push('possible-duplicate');
      var sc=readinessScore(f); scores.push(sc); if(sc>=85) ready++; else fix++; });
    return { total:(photos||[]).length, ready:ready, needsFix:fix,
      duplicates:Object.keys(dupes).length,
      average: scores.length ? Math.round(scores.reduce(function(a,b){return a+b;},0)/scores.length) : 0 };
  }
  // Indexes to remove: keep the sharpest/largest of each duplicate group.
  function duplicateLosers(photos) {
    var losers=[];
    duplicateGroups(photos||[]).forEach(function(g){
      var best=g[0];
      g.forEach(function(i){ var a=photos[i], b=photos[best];
        if ((a.sharpness||0)+(a.width||0)/100 > (b.sharpness||0)+(b.width||0)/100) best=i; });
      g.forEach(function(i){ if(i!==best) losers.push(i); });
    });
    return losers.sort(function(a,b){return b-a;});
  }
  function skuTemplateCsv(names) {
    return 'filename,sku\n' + (names||[]).map(function(n){ return '"' + String(n).replace(/"/g,'""') + '",'; }).join('\n') + '\n';
  }

  // Signed licence (tamper lock): SR2.<payload>.<signature>, ECDSA P-256.
  // Only the public key ships in the app; editing the payload (buyer/plan)
  // breaks the signature, and the old checksum format is rejected outright.
  // Honest limit: no client-side gate stops patching the JS itself.
  var LICENCE_PUBLIC_KEY = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE8/1rTKAvvgOxsFzBghNEdR+CA1grwaa36eAy3p9gkibC3YGtPSUjs+JorRzgNbA8xgLVe5+47ijMZPiUWSW2RQ==';
  function b64urlToBytes(t) {
    t = String(t).replace(/-/g,'+').replace(/_/g,'/');
    while (t.length % 4) t += '=';
    var bin = atob(t), out = new Uint8Array(bin.length);
    for (var i=0;i<bin.length;i++) out[i]=bin.charCodeAt(i);
    return out;
  }
  function parseLicence(key) {
    var m = /^SR2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(key||'').trim());
    if (!m) return null;
    try { return { body:m[1], sig:m[2],
      payload: JSON.parse(new TextDecoder().decode(b64urlToBytes(m[1]))) }; }
    catch(e) { return null; }
  }
  async function validLicence(key) {
    var parsed = parseLicence(key);
    if (!parsed || !parsed.payload || parsed.payload.p !== 'shelfready' ||
        parsed.payload.plan !== 'premium' || !parsed.payload.buyer || !parsed.payload.email) return false;
    try {
      var pub = await crypto.subtle.importKey('spki', b64urlToBytes(
        LICENCE_PUBLIC_KEY.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')),
        { name:'ECDSA', namedCurve:'P-256' }, false, ['verify']);
      return await crypto.subtle.verify({ name:'ECDSA', hash:'SHA-256' }, pub,
        b64urlToBytes(parsed.sig), new TextEncoder().encode('SR2.' + parsed.body));
    } catch(e) { return false; }
  }

  function canProcess(count, presetKeys, premium, opts) {
    if (premium) return { ok: true };
    if (opts && (opts.watermark || opts.sku || opts.studio || opts.backdrop || opts.logo ||
        opts.detail || opts.sizeChart || opts.feature || opts.variants || opts.grouping || opts.recipe))
      return { ok: false, reason: 'premium-option' };
    if (count > FREE_LIMIT) return { ok: false, reason: 'free-limit', limit: FREE_LIMIT };
    var locked = presetKeys.filter(function (k) { return FREE_PRESETS.indexOf(k) < 0; });
    if (locked.length) return { ok: false, reason: 'premium-preset', locked: locked };
    return { ok: true };
  }

  // --- Premium value engine: turn the seller's own batch into the pitch.
  // Manual estimate is deliberately conservative and labelled an estimate
  // in the UI: ~2 minutes per finished image to resize, rename, check
  // background/size rules and file it in the right folder by hand.
  var MANUAL_MIN_PER_IMAGE = 2;
  function valueEstimate(count, presetKeys) {
    var packs = (presetKeys && presetKeys.length) ? presetKeys.length : Object.keys(PRESETS).length;
    var outputs = Math.max(0, count || 0) * packs;
    var minutes = outputs * MANUAL_MIN_PER_IMAGE;
    return { photos: count || 0, packs: packs, outputs: outputs,
      manualMinutes: minutes,
      manualHours: Math.round(minutes / 6) / 10,
      remainingAfterFree: Math.max(0, (count || 0) - FREE_LIMIT) };
  }
  // Best main/hero image: readiness first, then sharpness, then frame fill.
  function heroPick(photos) {
    var best = -1, bestScore = -1;
    (photos || []).forEach(function (p, i) {
      var s = readinessScore(qualityFlags(p)) * 1000 + (p.sharpness || 0) +
        Math.round((p.occupancy || 0) * 100);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    return best;
  }
  // Per-marketplace listing risk, in plain words. Never a guarantee:
  // it names what a seller panel commonly rejects so it can be fixed first.
  var STRICT_PACKS = ['amazon', 'flipkart', 'myntra', 'ajio'];
  function marketplaceRisk(photo, presetKey) {
    var flags = qualityFlags(photo || {});
    var reasons = flags.map(function (f) { return FLAG_HELP[f] || f; });
    var preset = PRESETS[presetKey];
    if (preset && photo && Math.min(photo.width || 0, photo.height || 0) < preset.w / 2)
      reasons.push('Source photo is much smaller than the ' + preset.label +
        ' canvas — it may look soft when buyers zoom. Shoot closer.');
    return { level: reasons.length ? 'fix-first' : 'ready', reasons: reasons,
      strict: STRICT_PACKS.indexOf(presetKey) >= 0 };
  }
  function rescueReport(photos) {
    var lines = ['ShelfReady listing rescue — fix these before you upload', ''];
    var hero = heroPick(photos);
    if (hero >= 0 && photos[hero])
      lines.push('Main/hero image pick: ' + photos[hero].name +
        ' (highest readiness in this batch — put it first in every listing)', '');
    var fix = 0;
    (photos || []).forEach(function (p) {
      var flags = qualityFlags(p);
      if (!flags.length) return;
      fix++;
      lines.push(p.name + ' — readiness ' + readinessScore(flags) + '/100');
      flags.forEach(function (f) { lines.push('  - ' + f + ': ' + (FLAG_HELP[f] || '')); });
    });
    if (!fix) lines.push('Nothing flagged. Still open one output at full size before a big upload.');
    lines.push('', 'This is a pre-upload check, not a marketplace acceptance guarantee. Confirm live category rules in your seller panel.');
    return lines.join('\n') + '\n';
  }
  function listingSheetCsv(rows) {
    function q(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = ['marketplace,sku,image_file,image_order,role,readiness,action'];
    rows.forEach(function (r) { lines.push([r.marketplace, r.sku || '', r.output,
      r.order || '', r.role || 'additional', r.readiness,
      r.readiness >= 85 ? 'upload' : 'fix-first'].map(q).join(',')); });
    return lines.join('\n') + '\n';
  }
  function uploadChecklist(presetKeys, count) {
    var lines = ['ShelfReady upload checklist', '',
      'Photos in batch: ' + count, ''];
    (presetKeys || []).forEach(function (k) {
      var p = PRESETS[k]; if (!p) return;
      lines.push(p.label + ' (' + p.w + 'x' + p.h + ')');
      if (k === 'amazon' || k === 'flipkart')
        lines.push('  - Main image is plain white, no watermark, no shadow (applied automatically).');
      if (k === 'myntra') lines.push('  - Light-grey 3:4 portrait, file kept under about 950 KB.');
      if (k === 'ajio') lines.push('  - 4:5 portrait, file kept under about 950 KB.');
      lines.push('  - Upload 00-MAIN first, then the rest in listing-sheet.csv order.');
      lines.push('  - Open one image at full size and check edges/colour before bulk upload.');
    });
    lines.push('', 'Rules differ by category and change — confirm the live rule in your seller panel.');
    return lines.join('\n') + '\n';
  }
  // Studio fix maths: gentle exposure + grey-world white balance gains,
  // clamped so product colour is corrected, never reinvented.
  function studioGains(avgR, avgG, avgB, meanLuma) {
    var grey = (avgR + avgG + avgB) / 3 || 1;
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    var exposure = clamp(138 / Math.max(30, meanLuma || 138), 0.92, 1.28);
    return { r: clamp(grey / Math.max(1, avgR), 0.82, 1.22) * exposure,
      g: clamp(grey / Math.max(1, avgG), 0.82, 1.22) * exposure,
      b: clamp(grey / Math.max(1, avgB), 0.82, 1.22) * exposure,
      exposure: exposure };
  }

  // --- Ultimate premium: the whole listing job, not just resized photos.
  // Sellers shoot 4-6 angles per product. Group angles into products so
  // every SKU gets its own hero/main image and upload order, variants get
  // a sheet, and the extras buyers actually look at (detail zoom, size
  // chart, feature card) are generated in the same ZIP.
  var ANGLE_WORDS = ['front','back','side','detail','closeup','close-up','zoom','top','bottom','left','right','main','angle','view','shot','img','image','photo','pic'];
  function productKey(name, sku) {
    if (sku && String(sku).trim())
      return String(sku).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'PRODUCT';
    var base = String(name || 'photo').replace(/\.[^.]+$/, '');
    var parts = base.toLowerCase().split(/[-_\s]+/).filter(Boolean);
    while (parts.length > 1) {
      var last = parts[parts.length - 1];
      if (/^\d{1,3}$/.test(last) || ANGLE_WORDS.indexOf(last) >= 0) parts.pop();
      else break;
    }
    return parts.join('-').toUpperCase() || 'PRODUCT';
  }
  // items: [{name, sku, ...photo stats}] -> [{key, indexes, hero}] in
  // first-seen order; hero is the best angle of that product.
  function groupProducts(items) {
    var order = [], byKey = {};
    (items || []).forEach(function (it, i) {
      var key = productKey(it.name, it.sku);
      if (!byKey[key]) { byKey[key] = { key: key, indexes: [], hero: i }; order.push(byKey[key]); }
      byKey[key].indexes.push(i);
    });
    order.forEach(function (g) {
      var best = g.indexes[0], bestScore = -1;
      g.indexes.forEach(function (i) {
        var p = items[i];
        var s = readinessScore(qualityFlags(p)) * 1000 + (p.sharpness || 0) +
          Math.round((p.occupancy || 0) * 100);
        if (s > bestScore) { bestScore = s; best = i; }
      });
      g.hero = best;
    });
    return order;
  }
  // Extended catalogue CSV: filename,sku,colour,size (colour/size optional).
  function parseCatalogueCsv(text) {
    var map = {};
    String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).forEach(function (line) {
      if (!line.trim()) return;
      var parts = [], cur = '', q = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (q) { if (ch === '"') { if (line[i+1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
        else if (ch === '"') q = true;
        else if (ch === ',' || ch === ';') { parts.push(cur); cur = ''; }
        else cur += ch;
      }
      parts.push(cur);
      parts = parts.map(function (s) { return s.trim(); });
      if (parts.length >= 2 && parts[0] && parts[1] && !/^file(name)?$/i.test(parts[0]))
        map[parts[0].toLowerCase()] = { sku: parts[1], colour: parts[2] || '', size: parts[3] || '' };
    });
    return map;
  }
  function variantSheetCsv(rows) {
    function q(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = ['product,sku,colour,size,main_image,images'];
    rows.forEach(function (r) { lines.push([r.product, r.sku || '', r.colour || '', r.size || '',
      r.mainImage || '', r.images || 0].map(q).join(',')); });
    return lines.join('\n') + '\n';
  }
  // Detail zoom crops from the cleaned product box: centre texture crop
  // and a lower-third crop (stitching/sole/hem), as fractions of the box.
  function detailCropRects(boxW, boxH) {
    boxW = Math.max(1, boxW || 1); boxH = Math.max(1, boxH || 1);
    function rect(cx, cy, frac, label) {
      var side = Math.max(8, Math.round(Math.min(boxW, boxH) * frac));
      return { label: label, w: side, h: side,
        x: Math.max(0, Math.min(boxW - side, Math.round(boxW * cx - side / 2))),
        y: Math.max(0, Math.min(boxH - side, Math.round(boxH * cy - side / 2))) };
    }
    return [rect(0.5, 0.45, 0.55, 'detail-centre'), rect(0.5, 0.78, 0.45, 'detail-lower')];
  }
  // Size chart text: one size per line, "M 38 26" or "M,38,26" etc.
  function parseSizeChart(text) {
    var rows = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var cells = line.split(/[,\t]+|\s{2,}|\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (cells.length >= 2) rows.push(cells.slice(0, 5));
    });
    return rows.slice(0, 12);
  }
  function featureLines(text) {
    return String(text || '').split(/\r?\n/).map(function (s) { return s.trim(); })
      .filter(Boolean).slice(0, 5).map(function (s) { return s.slice(0, 60); });
  }
  // Naming pattern: {sku} {colour} {size} {n} {pack}
  function applyNamePattern(pattern, vars) {
    var out = String(pattern || '{sku}-{pack}');
    ['sku','colour','size','pack'].forEach(function (k) {
      out = out.split('{' + k + '}').join(vars && vars[k] ? String(vars[k]) : '');
    });
    out = out.split('{n}').join(vars && vars.n != null ? String(vars.n) : '');
    return out.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '') || 'photo';
  }
  // Shop recipe: whitelist only known settings, never licence or photos.
  var RECIPE_KEYS = ['tolerance','padRange','qualityRange','shadow','brighten','studioFix',
    'backdropSel','brandColour','watermark','prefixInput','detailCrops','groupProducts','presets'];
  function recipeClean(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    RECIPE_KEYS.forEach(function (k) {
      if (k === 'presets') {
        if (Array.isArray(obj.presets))
          out.presets = obj.presets.filter(function (p) { return !!PRESETS[p]; });
      } else if (typeof obj[k] === 'string' || typeof obj[k] === 'boolean' ||
                 typeof obj[k] === 'number') out[k] = obj[k];
    });
    return out;
  }
  // Processed-photo registry: which of these hashes were already done in
  // an earlier catalogue, so the seller does not re-list the same photo.
  function alreadyProcessed(hashes, seen) {
    var set = {};
    (seen || []).forEach(function (h) { set[h] = 1; });
    var out = [];
    (hashes || []).forEach(function (h, i) { if (h && set[h]) out.push(i); });
    return out;
  }

  // --- Minimal ZIP writer (stored, no compression) so exports need no library.
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(files) { // files: [{name, bytes:Uint8Array}]
    if (files.length > 65535) throw new Error('Too many files for one ZIP - split the batch.');
    var enc = new TextEncoder();
    var chunks = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name);
      var crc = crc32(f.bytes);
      var head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true);
      head.setUint16(8, 0, true); // stored
      head.setUint32(14, crc, true);
      head.setUint32(18, f.bytes.length, true); head.setUint32(22, f.bytes.length, true);
      head.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(head.buffer), name, f.bytes);
      var cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, f.bytes.length, true); cen.setUint32(24, f.bytes.length, true);
      cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + f.bytes.length;
    });
    var centralSize = central.reduce(function (a, c) { return a + c.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
    var all = chunks.concat(central, [new Uint8Array(end.buffer)]);
    var total = all.reduce(function (a, c) { return a + c.length; }, 0);
    var out = new Uint8Array(total), pos = 0;
    all.forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }

  var api = { PRESETS: PRESETS, FREE_LIMIT: FREE_LIMIT, FREE_PRESETS: FREE_PRESETS,
    skuName: skuName, parseSkuCsv: parseSkuCsv, qualityFlags: qualityFlags,
    duplicateGroups: duplicateGroups, fitRect: fitRect, colourDist: colourDist,
    bgAlpha: bgAlpha, validLicence: validLicence, parseLicence: parseLicence, batchSummary: batchSummary,
    duplicateLosers: duplicateLosers, skuTemplateCsv: skuTemplateCsv,
    canProcess: canProcess, crc32: crc32, zipStore: zipStore, FLAG_HELP: FLAG_HELP,
    readinessScore: readinessScore, sequenceSku: sequenceSku, manifestCsv: manifestCsv,
    valueEstimate: valueEstimate, heroPick: heroPick, marketplaceRisk: marketplaceRisk,
    rescueReport: rescueReport, listingSheetCsv: listingSheetCsv,
    uploadChecklist: uploadChecklist, studioGains: studioGains, STRICT_PACKS: STRICT_PACKS,
    productKey: productKey, groupProducts: groupProducts, parseCatalogueCsv: parseCatalogueCsv,
    variantSheetCsv: variantSheetCsv, detailCropRects: detailCropRects,
    parseSizeChart: parseSizeChart, featureLines: featureLines,
    applyNamePattern: applyNamePattern, recipeClean: recipeClean,
    alreadyProcessed: alreadyProcessed,
    uniqueName: function (name, seen) { if (!seen[name]) { seen[name]=1; return name; }
      var dot=name.lastIndexOf('.'), stem=dot>0?name.slice(0,dot):name, ext=dot>0?name.slice(dot):'', i=++seen[name];
      var out=stem+'-'+i+ext; while(seen[out]) out=stem+'-'+(++i)+ext; seen[out]=1; return out; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ShelfReadyCore = api; root.CatalogueCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
