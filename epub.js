// Lectura de archivos EPUB en el propio iPhone: título, autor, descripción, temas y portada.
// No modifica el archivo: solo lo lee.

const DC = 'http://purl.org/dc/elements/1.1/';

function parseXml(text) {
  return new DOMParser().parseFromString(text, 'application/xml');
}

function dirOf(path) {
  const i = path.lastIndexOf('/');
  return i === -1 ? '' : path.slice(0, i + 1);
}

function resolvePath(base, href) {
  if (!href) return null;
  let h = href.split('#')[0];
  try { h = decodeURIComponent(h); } catch (e) { /* se deja tal cual */ }
  const parts = (base + h).split('/');
  const out = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p !== '.' && p !== '') out.push(p);
  }
  return out.join('/');
}

function findFile(zip, path) {
  if (!path) return null;
  const f = zip.file(path);
  if (f) return f;
  const lower = path.toLowerCase();
  const name = Object.keys(zip.files).find((n) => n.toLowerCase() === lower);
  return name ? zip.file(name) : null;
}

function textOf(el) {
  return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
}

export function cleanHtml(text) {
  if (!text) return '';
  const doc = new DOMParser().parseFromString('<div>' + text + '</div>', 'text/html');
  doc.querySelectorAll('br, p, div, li').forEach((n) => n.append(' '));
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

function niceAuthor(raw) {
  const a = (raw || '').trim();
  if (!a) return '';
  const parts = a.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 2 && !/\s&\s|\sy\s/.test(a)) return parts[1] + ' ' + parts[0];
  return a;
}

export function titleFromFilename(name) {
  return name
    .replace(/\.epub$/i, '')
    .replace(/\((z-library|z-lib\.[a-z]+|[^)]*z-lib[^)]*)\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\(r\d+(\.\d+)?\)/gi, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function findCoverFile(zip, opf, opfDir) {
  const items = Array.from(opf.getElementsByTagName('item'));
  const byId = (id) => items.find((it) => it.getAttribute('id') === id);
  const isImg = (it) => /^image\//.test(it.getAttribute('media-type') || '');

  // 1. EPUB 3: propiedad cover-image
  let item = items.find((it) => (it.getAttribute('properties') || '').split(/\s+/).includes('cover-image'));
  // 2. EPUB 2: <meta name="cover" content="id">
  if (!item) {
    const meta = Array.from(opf.getElementsByTagName('meta')).find((m) => m.getAttribute('name') === 'cover');
    if (meta) {
      const cand = byId(meta.getAttribute('content'));
      if (cand && isImg(cand)) item = cand;
    }
  }
  if (item) {
    const f = findFile(zip, resolvePath(opfDir, item.getAttribute('href')));
    if (f) return f;
  }
  // 3. <guide><reference type="cover"> que apunta a una página con la imagen
  const ref = Array.from(opf.getElementsByTagName('reference')).find((r) => (r.getAttribute('type') || '').toLowerCase() === 'cover');
  if (ref) {
    const pagePath = resolvePath(opfDir, ref.getAttribute('href'));
    const page = findFile(zip, pagePath);
    if (page) {
      const html = parseXml(await page.async('text'));
      const img = html.getElementsByTagName('img')[0];
      const svgImg = html.getElementsByTagName('image')[0];
      const src = img ? img.getAttribute('src') : svgImg ? (svgImg.getAttribute('xlink:href') || svgImg.getAttribute('href')) : null;
      const f = findFile(zip, resolvePath(dirOf(pagePath), src));
      if (f) return f;
    }
  }
  // 4. Una imagen cuyo nombre contenga "cover" o "portada"
  item = items.find((it) => isImg(it) && /cover|portada/i.test((it.getAttribute('id') || '') + ' ' + (it.getAttribute('href') || '')));
  // 5. La primera imagen del libro
  if (!item) item = items.find(isImg);
  if (item) return findFile(zip, resolvePath(opfDir, item.getAttribute('href')));
  return null;
}

function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagen')); };
    img.src = url;
  });
}

// Portada reducida (unos 30-60 KB) para guardar en la base de datos compartida.
export async function makeThumb(blob, maxW = 360, maxH = 540) {
  const img = await loadImage(blob);
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  let q = 0.78;
  let data = canvas.toDataURL('image/jpeg', q);
  while (data.length > 120000 && q > 0.4) { q -= 0.12; data = canvas.toDataURL('image/jpeg', q); }
  return data;
}

export async function readEpub(file) {
  const zip = await window.JSZip.loadAsync(file);
  const containerFile = findFile(zip, 'META-INF/container.xml');
  if (!containerFile) throw new Error('No es un EPUB válido');
  const container = parseXml(await containerFile.async('text'));
  const rootfile = container.getElementsByTagName('rootfile')[0];
  const opfPath = rootfile && rootfile.getAttribute('full-path');
  const opfFile = findFile(zip, opfPath);
  if (!opfFile) throw new Error('No se encuentra la ficha del libro');
  const opf = parseXml(await opfFile.async('text'));
  const opfDir = dirOf(opfPath);

  const dc = (tag) => Array.from(opf.getElementsByTagNameNS(DC, tag));
  const title = textOf(dc('title')[0]);
  const creators = dc('creator').map(textOf).filter(Boolean).map(niceAuthor);
  const description = cleanHtml(textOf(dc('description')[0]) ? dc('description')[0].textContent : '');
  const subjects = dc('subject').map(textOf).filter(Boolean);
  const language = textOf(dc('language')[0]);
  const ids = dc('identifier').map(textOf);
  const isbn = (ids.map((s) => s.replace(/[^0-9Xx]/g, '')).find((s) => s.length === 13 || s.length === 10)) || '';

  let cover = null;
  try {
    const coverFile = await findCoverFile(zip, opf, opfDir);
    if (coverFile) {
      const ext = (coverFile.name.split('.').pop() || '').toLowerCase();
      const type = ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml' : 'image/jpeg';
      const raw = await coverFile.async('arraybuffer');
      cover = await makeThumb(new Blob([raw], { type }));
    }
  } catch (e) { cover = null; }

  return { title, author: creators.slice(0, 2).join(' y '), description, subjects, language, isbn, cover };
}
