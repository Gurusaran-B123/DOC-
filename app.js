const $ = id => document.getElementById(id);
const items = [];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
let busy = false;
$('year').textContent = new Date().getFullYear();
$('quality').oninput = e => $('qv').textContent = e.target.value;

const size = b => b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB';

function addFiles(files) {
  if (busy) return;
  for (const file of files) {
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)) continue;
    const li = document.createElement('li');
    const img = new Image();
    img.src = URL.createObjectURL(file);
    img.alt = '';
    const info = document.createElement('div');
    info.className = 'info';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = file.name;
    const meta = document.createElement('small');
    meta.textContent = size(file.size);
    info.append(name, meta);
    const tick = document.createElement('i');
    tick.className = 'bi bi-check-circle-fill tick';
    tick.setAttribute('role', 'img');
    tick.setAttribute('aria-label', 'Selected');
    li.append(img, info, tick);
    $('list').append(li);
    items.push({ file, li, img, meta, blob: null, outName: '' });
  }
  refresh();
}

function refresh() {
  const n = items.length;
  $('drop').classList.toggle('chosen', n > 0);
  $('dropIcon').className = n ? 'bi bi-check-circle-fill' : 'bi bi-cloud-arrow-up';
  $('dropText').textContent = n ? `${n} image${n > 1 ? 's' : ''} selected. Tap to add more` : 'Choose images';
  $('convert').disabled = busy || !items.length;
  $('clear').disabled = busy || !items.length;
  $('zip').disabled = busy || !items.some(i => i.blob);
}

$('file').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
const drop = $('drop');
['dragover', 'dragenter'].forEach(n => drop.addEventListener(n, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(n => drop.addEventListener(n, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => e.preventDefault());

async function convert(file) {
  const bmp = await createImageBitmap(file);
  const chosen = $('format').value;
  const target = parseFloat($('target')?.value) * 1024 || 0;
  let type = chosen !== 'same' ? chosen : (EXT[file.type] ? file.type : 'image/png');
  if (target && type === 'image/png') type = 'image/jpeg';  // PNG has no quality setting
  const max = parseInt($('width')?.value, 10);
  const scale = max > 0 && max < bmp.width ? max / bmp.width : 1;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = c.getContext('2d');
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  if (type === 'image/png' && $('pngSmall')?.checked) {
    const d = ctx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i++) {
      if (i % 4 !== 3) d.data[i] = Math.round(d.data[i] / 17) * 17;
    }
    ctx.putImageData(d, 0, 0);
  }
  let blob = await new Promise(r => c.toBlob(r, type, $('quality').value / 100));
  if (!blob || blob.type !== type) throw new Error('This browser cannot create that format');
  if (target) blob = await fitToSize(c, type, target);
  // never hand back a bigger file when only compressing
  if (type === file.type && scale === 1 && blob.size >= file.size) blob = file;
  return { blob, ext: EXT[type] };
}

// Find the best quality that fits; shrink the picture if quality alone is not enough
async function fitToSize(source, type, target) {
  let canvas = source;
  const encode = q => new Promise(r => canvas.toBlob(r, type, q));
  for (;;) {
    let low = 0.3, high = 0.95, best = null;
    for (let i = 0; i < 7; i++) {
      const q = (low + high) / 2;
      const b = await encode(q);
      if (b.size <= target) { best = b; low = q; } else high = q;
    }
    if (!best) {
      const b = await encode(0.3);
      if (b.size <= target) best = b;
    }
    if (best) return best;
    if (canvas.width <= 16 || canvas.height <= 16) throw new Error('Target size is too small');
    const next = document.createElement('canvas');
    next.width = Math.round(canvas.width * 0.85);
    next.height = Math.round(canvas.height * 0.85);
    next.getContext('2d').drawImage(canvas, 0, 0, next.width, next.height);
    canvas = next;
  }
}

function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

$('convert').onclick = async () => {
  busy = true; refresh();
  let done = 0, adDue = false;
  const used = new Set();
  for (const item of items) {
    $('status').textContent = `Converting ${done + 1} of ${items.length}…`;
    item.li.querySelector('.icon')?.remove();
    item.blob = null;
    try {
      const { blob, ext } = await convert(item.file);
      const base = item.file.name.replace(/\.[^.]+$/, '');
      let name = `${base}.${ext}`, n = 2;
      while (used.has(name.toLowerCase())) name = `${base}-${n++}.${ext}`;
      used.add(name.toLowerCase());
      item.blob = blob; item.outName = name;
      const diff = Math.round((1 - blob.size / item.file.size) * 100);
      item.meta.textContent = `${size(item.file.size)} → ${size(blob.size)} ` +
        (blob === item.file ? '(already optimized)' : diff >= 0 ? `(${diff}% smaller)` : `(${-diff}% larger)`);
      const b = document.createElement('button');
      b.className = 'icon';
      b.setAttribute('aria-label', 'Download ' + name);
      b.innerHTML = '<i class="bi bi-download"></i>';
      b.onclick = () => save(item.blob, item.outName);
      item.li.append(b);
      if (countConversion()) adDue = true;
    } catch (err) {
      item.meta.textContent = 'Failed: ' + err.message;
    }
    done++;
  }
  busy = false; refresh();
  $('status').textContent = `Done: ${items.filter(i => i.blob).length} of ${items.length} converted.`;
  if (adDue) showVignette();  // one request per batch, after the work is finished
};

$('clear').onclick = () => {
  items.forEach(i => URL.revokeObjectURL(i.img.src));
  items.length = 0;
  $('list').innerHTML = '';
  $('status').textContent = '';
  refresh();
};

/* Minimal ZIP writer (no compression: images are already compressed) */
const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(a) {
  let c = 0xffffffff;
  for (const x of a) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function makeZip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const name = new TextEncoder().encode(f.outName);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);   // UTF-8 names
    local.setUint16(12, 33, true);      // date 1980-01-01
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(14, 33, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    parts.push(local, name, data);
    central.push(cen, name);
    offset += 30 + name.length + data.length;
  }
  const cenSize = central.reduce((s, p) => s + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
$('zip').onclick = async () => save(await makeZip(items.filter(i => i.blob)), 'images.zip');
