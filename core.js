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
    transparent: { label: 'Transparent PNG', w: 2000, h: 2000, bg: 'transparent', pad: 0.06 }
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
    'unreadable': 'Could not read this file. Export it as JPG and try again.'
  };
  function readinessScore(flags) {
    var score = 100, weights = { 'unreadable': 100, 'low-resolution': 25, 'possibly-blurry': 25,
      'very-dark': 20, 'blown-out': 20, 'product-touches-edge': 15, 'possible-duplicate': 10 };
    (flags || []).forEach(function (f) { score -= weights[f] || 10; });
    return Math.max(0, score);
  }
  function sequenceSku(prefix, index) {
    var base = String(prefix || 'ITEM').replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'ITEM';
    return base.toUpperCase() + '-' + String(index + 1).padStart(3, '0');
  }
  function manifestCsv(rows) {
    function q(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = ['output_file,source_file,sku,marketplace,width,height,readiness,flags'];
    rows.forEach(function (r) { lines.push([r.output, r.source, r.sku || '', r.marketplace,
      r.width, r.height, r.readiness, (r.flags || []).join(';')].map(q).join(',')); });
    return lines.join('\n') + '\n';
  }

  // Licence key: SR-XXXX-XXXX-XXXX with a checksum block. Offline check only;
  // keys are issued per buyer after payment and bound by the issuer record.
  function licenceChecksum(body) {
    var h = 2166136261;
    for (var i = 0; i < body.length; i++) { h ^= body.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4);
  }
  function validLicence(key) {
    var m = /^SR-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/.exec(String(key || '').trim().toUpperCase());
    if (!m) return false;
    return licenceChecksum(m[1] + m[2]) === m[3];
  }

  function canProcess(count, presetKeys, premium, opts) {
    if (premium) return { ok: true };
    if (opts && (opts.watermark || opts.sku)) return { ok: false, reason: 'premium-option' };
    if (count > FREE_LIMIT) return { ok: false, reason: 'free-limit', limit: FREE_LIMIT };
    var locked = presetKeys.filter(function (k) { return FREE_PRESETS.indexOf(k) < 0; });
    if (locked.length) return { ok: false, reason: 'premium-preset', locked: locked };
    return { ok: true };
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
    bgAlpha: bgAlpha, validLicence: validLicence, licenceChecksum: licenceChecksum,
    canProcess: canProcess, crc32: crc32, zipStore: zipStore, FLAG_HELP: FLAG_HELP,
    readinessScore: readinessScore, sequenceSku: sequenceSku, manifestCsv: manifestCsv,
    uniqueName: function (name, seen) { if (!seen[name]) { seen[name]=1; return name; }
      var dot=name.lastIndexOf('.'), stem=dot>0?name.slice(0,dot):name, ext=dot>0?name.slice(dot):'', i=++seen[name];
      var out=stem+'-'+i+ext; while(seen[out]) out=stem+'-'+(++i)+ext; seen[out]=1; return out; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ShelfReadyCore = api; root.CatalogueCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
