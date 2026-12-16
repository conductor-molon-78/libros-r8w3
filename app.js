// Libros — app principal
import { initializeApp } from './lib/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut, setPersistence, browserLocalPersistence
} from './lib/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  doc, getDoc, setDoc, deleteDoc, collection, onSnapshot, writeBatch, getDocs
} from './lib/firebase-firestore.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from './lib/firebase-app-check.js';
import { firebaseConfig } from './firebase-config.js';
import { readEpub, titleFromFilename, cleanHtml } from './epub.js';

const app = initializeApp(firebaseConfig);
// App Check con reCAPTCHA Enterprise (Fraud Defense): demuestra a Google que las peticiones vienen de esta app.
// La clave del sitio es pública (no es un secreto).
const RECAPTCHA_SITE_KEY = '6LfsV0kuAAAAAEEFSxwRqvzIwTEye8vhNvtAy5ou';
try {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
} catch (e) { console.warn('App Check no se pudo iniciar', e); }
const auth = getAuth(app);
let db;
try {
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager() }) });
} catch (e) {
  db = initializeFirestore(app, {});
}

// ---------- Datos fijos ----------
const GENRES = [
  { name: 'Novela negra', bg: '#D3E3FD', fg: '#041E49', icon: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14z M16.5 16.5L21 21',
    keys: ['novela negra', 'policiac', 'policíac', 'crimen', 'crime', 'noir', 'detective', 'detectiv', 'investigación criminal'] },
  { name: 'Thriller', bg: '#FFDBCB', fg: '#341100', icon: 'M13 2L4 14h7l-1 8 9-12h-7z',
    keys: ['thriller', 'suspense', 'suspenso', 'intriga'] },
  { name: 'Misterio', bg: '#EADDFF', fg: '#21005D', icon: 'M8 14a4 4 0 1 0 0-8a4 4 0 0 0 0 8z M11 10h10 M17 10v4 M20 10v3',
    keys: ['misterio', 'mystery', 'enigma'] },
  { name: 'Terror', bg: '#E3E3E3', fg: '#1B1C1F', icon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    keys: ['terror', 'horror', 'miedo', 'fantasmas', 'sobrenatural'] },
  { name: 'Novela histórica', bg: '#F6E2A0', fg: '#261A00', icon: 'M4 21h16 M5 8h14 M12 3l8 5H4z M7 8v10 M12 8v10 M17 8v10',
    keys: ['histórica', 'historica', 'historical', 'histórico'] },
  { name: 'Novela romántica', bg: '#FFD8E4', fg: '#31111D', icon: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
    keys: ['romántica', 'romantica', 'romance', 'romantic', 'amor'] },
  { name: 'Ciencia ficción', bg: '#C2E8E8', fg: '#002020', icon: 'M12 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12z M3 15c-1-2 4-5 9-6.5s10-1.5 9 1',
    keys: ['ciencia ficción', 'ciencia ficcion', 'science fiction', 'sci-fi', 'scifi', 'distopía', 'distopia', 'dystopia'] },
  { name: 'Fantasía', bg: '#C4EED0', fg: '#072711', icon: 'M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z',
    keys: ['fantasía', 'fantasia', 'fantasy', 'fantástic', 'fantastic'] },
  { name: 'Aventuras', bg: '#FFDBCB', fg: '#341100', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M15.5 8.5l-2 5-5 2 2-5z',
    keys: ['aventura', 'adventure', 'acción', 'action'] },
  { name: 'Juvenil', bg: '#FFD8E4', fg: '#31111D', icon: 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z',
    keys: ['juvenil', 'young adult', 'adolescen', 'new adult'] },
  { name: 'Biografía', bg: '#C4EED0', fg: '#072711', icon: 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8z M4 21c1-4 4-6 8-6s7 2 8 6',
    keys: ['biografía', 'biografia', 'biography', 'memorias', 'memoir', 'autobiograf'] },
  { name: 'Divulgación', bg: '#D3E3FD', fg: '#041E49', icon: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
    keys: ['divulgación', 'divulgacion', 'popular science', 'ciencia', 'science', 'historia', 'history', 'psicología', 'psychology'] },
  { name: 'Autoayuda', bg: '#F6E2A0', fg: '#261A00', icon: 'M12 2v4 M12 18v4 M4.9 4.9l2.8 2.8 M16.3 16.3l2.8 2.8 M2 12h4 M18 12h4 M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
    keys: ['autoayuda', 'self-help', 'self help', 'desarrollo personal', 'crecimiento personal', 'hábitos', 'habitos', 'productividad'] },
  { name: 'Ensayo', bg: '#EADDFF', fg: '#21005D', icon: 'M4 20l4-1 11-11-3-3L5 16z M14 7l3 3',
    keys: ['ensayo', 'essay', 'filosofía', 'filosofia', 'philosophy', 'política', 'politica', 'sociología'] }
];
const GENRE_NAMES = GENRES.map((g) => g.name);
const COVER_COLORS = ['#2E4A62', '#1F2A36', '#7A3B2E', '#3D5A40', '#4B3F72', '#2F5D62', '#6B2737', '#7A5A22', '#34495E'];
const STATUS_LABEL = { pendiente: 'Pendiente', leyendo: 'Leyendo', leido: 'Leído' };
const COOKIE = 'M50.8 28.0 L51.7 30.5 L53.6 33.4 L54.5 36.6 L53.1 39.2 L50.0 40.7 L46.8 41.7 L45.0 43.3 L44.5 46.3 L43.8 49.8 L42.0 52.2 L39.0 52.6 L35.6 51.4 L32.8 50.4 L30.4 51.2 L28.0 53.4 L25.1 55.4 L22.2 55.3 L19.9 52.9 L18.3 49.8 L16.6 47.7 L14.0 47.3 L10.5 47.5 L7.3 46.7 L5.7 44.2 L6.0 40.7 L6.7 37.5 L6.2 35.1 L3.9 33.1 L1.2 30.8 L0.0 28.0 L1.2 25.2 L3.9 22.9 L6.2 20.9 L6.7 18.5 L6.0 15.3 L5.7 11.8 L7.3 9.3 L10.5 8.5 L14.0 8.7 L16.6 8.3 L18.3 6.2 L19.9 3.1 L22.2 0.7 L25.1 0.6 L28.0 2.6 L30.4 4.8 L32.8 5.6 L35.6 4.6 L39.0 3.4 L42.0 3.8 L43.8 6.2 L44.5 9.7 L45.0 12.7 L46.8 14.3 L50.0 15.3 L53.1 16.8 L54.5 19.4 L53.6 22.6 L51.7 25.5Z';

const I = {
  sync: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.5 6.2"/><path d="M3 12A9 9 0 0 1 18.5 5.8"/><polyline points="18.5 1.8 18.5 5.8 14.5 5.8"/><polyline points="5.5 22.2 5.5 18.2 9.5 18.2"/></svg>',
  search: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/></svg>',
  back: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="11 6 5 12 11 18"/></svg>',
  more: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="5 12 10 17 19 7"/></svg>',
  arrow: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>',
  sparkle: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"/><path d="M19 16l.7 2.1 2.1.7-2.1.7L19 21.6l-.7-2.1-2.1-.7 2.1-.7z"/></svg>',
  sort: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="7 4 7 20 3 16"/><polyline points="17 20 17 4 21 8"/></svg>',
  send: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/></svg>',
  cal: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/></svg>',
  info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="flex-shrink:0;margin-top:1px"><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="7.5" x2="12" y2="7.6"/></svg>',
  plus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  minus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  trend: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 16 10 10 14 14 20 8"/><polyline points="15 8 20 8 20 13"/></svg>'
};

// ---------- Estado ----------
const S = {
  user: null, role: null, adminUid: null, adminLastSync: null,
  books: new Map(), covers: new Map(), reading: new Map(),
  tab: 'biblioteca', sort: 'recientes', genreState: 'todos',
  layer: null, sheet: null, unsub: [], loaded: { books: false }, dataVersion: 0
};
const root = document.getElementById('app');

// ---------- Utilidades ----------
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function hashColor(id) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COVER_COLORS[h % COVER_COLORS.length]; }
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function fmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const mes = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m - 1];
  return d + ' ' + mes + ' ' + y;
}
function fmtSync(ms) {
  if (!ms) return 'sin sincronizar todavía';
  const d = new Date(ms); const now = new Date();
  const hm = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) return 'sincronizado hoy, ' + hm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'sincronizado ayer, ' + hm;
  return 'sincronizado el ' + d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
}
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.append(t); setTimeout(() => t.remove(), 3200);
}
async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
function statusOf(id) {
  const r = S.reading.get(id); const b = S.books.get(id);
  if (!r || !b) return 'pendiente';
  if (r.bookAddedAt && b.addedAt && r.bookAddedAt !== b.addedAt) return 'pendiente';
  return r.status || 'pendiente';
}
function finishedOf(id) { const r = S.reading.get(id); return statusOf(id) === 'leido' ? (r.finishedAt || '') : ''; }
function dupKey(b) { return norm(b.title).replace(/[^a-z0-9]+/g, ' ').trim() + '|' + norm(b.author).replace(/[^a-z0-9]+/g, ' ').trim(); }
// Grupos de libros repetidos (mismo título y autor en archivos distintos).
function dupGroups() {
  const m = new Map();
  for (const b of S.books.values()) { const k = dupKey(b); if (!m.has(k)) m.set(k, []); m.get(k).push(b); }
  return Array.from(m.values()).filter((g) => g.length > 1);
}
// Se muestra un solo ejemplar de cada libro: el que tenga lectura marcada o, si no, el primero que se añadió.
let _visCache = null; let _visStamp = '';
function booksArr() {
  const stamp = S.books.size + ':' + S.reading.size + ':' + S.dataVersion;
  if (_visCache && _visStamp === stamp) return _visCache;
  const best = new Map();
  for (const b of S.books.values()) {
    const k = dupKey(b); const cur = best.get(k);
    if (!cur) { best.set(k, b); continue; }
    const score = (x) => (S.reading.has(x.id) ? 0 : 1) * 1e15 + (x.addedAt || 0);
    if (score(b) < score(cur) || (score(b) === score(cur) && b.id < cur.id)) best.set(k, b);
  }
  _visCache = Array.from(best.values()); _visStamp = stamp;
  return _visCache;
}
function sorted(list) {
  const arr = list.slice();
  if (S.sort === 'titulo') arr.sort((a, b) => norm(a.title).localeCompare(norm(b.title)));
  else if (S.sort === 'autor') arr.sort((a, b) => norm(a.author).localeCompare(norm(b.author)) || norm(a.title).localeCompare(norm(b.title)));
  else arr.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0) || norm(a.title).localeCompare(norm(b.title)));
  return arr;
}
function counts() {
  const c = { pendiente: 0, leyendo: 0, leido: 0 };
  for (const b of booksArr()) c[statusOf(b.id)]++;
  return c;
}
function isAdmin() { return S.role === 'admin'; }

function guessGenres(meta, relPath) {
  const out = new Set();
  const p = norm(relPath);
  if (p.includes('miedo') || p.includes('terror')) out.add('Terror');
  const subj = norm((meta.subjects || []).join(' | '));
  for (const g of GENRES) {
    if (g.keys.some((k) => subj.includes(norm(k)))) out.add(g.name);
  }
  return Array.from(out).slice(0, 4);
}

// ---------- Portadas ----------
function coverHtml(b, extraClass = '', badge = true) {
  const data = S.covers.get(b.id);
  const st = statusOf(b.id);
  const img = data && /^data:image\/jpeg;base64,/.test(data)
    ? `<img src="${data}" alt="" loading="lazy">`
    : `<span class="ph" style="background:${hashColor(b.id)}"><span class="line"></span><span class="pt">${esc(b.title)}</span><span class="pa">${esc(b.author)}</span></span>`;
  const bd = !badge ? '' : st === 'leido' ? '<span class="ribbon-read">LEÍDO</span>' : st === 'leyendo' ? '<span class="ribbon-read ribbon-reading">LEYENDO</span>' : '';
  return `<span class="cover ${extraClass}" data-cover="${esc(b.id)}">${img}${bd}</span>`;
}
function bookCard(b) {
  return `<button class="book" data-open="${esc(b.id)}" aria-label="${esc(b.title)}">${coverHtml(b)}<span class="bt">${esc(b.title)}</span><span class="ba">${esc(b.author)}</span></button>`;
}

// ---------- Pantallas de entrada ----------
function renderWelcome(error) {
  root.innerHTML = `
  <div class="welcome">
    <div class="mid">
      <img class="logo" src="icon-512.png" alt="Icono de Libros">
      <h1 class="name">Libros</h1>
      <p class="sempiterno">Sempiterno</p>
    </div>
    ${error ? `<p class="err">${esc(error)}</p>` : ''}
    <p class="dedic">Hecho para ti con todo mi cariño</p>
    <button class="btn btn-primary btn-block" data-act="login">Continuar con Google</button>
  </div>`;
}
function renderSetup() {
  root.innerHTML = `
  <div class="welcome">
    <div class="mid">
      <img class="logo" src="icon-512.png" alt="">
      <h1 class="name" style="font-size:36px;line-height:40px">Crea tu biblioteca</h1>
      <p class="sub" style="font-size:16px;line-height:24px;max-width:300px">Es la primera vez que alguien entra. Serás el administrador: podrás sincronizar los libros e invitar a otra persona.</p>
      <p class="sub" style="font-size:14px">${esc(S.user.email || '')}</p>
    </div>
    <button class="btn btn-primary btn-block" data-act="create-library">Crear mi biblioteca</button>
    <button class="btn btn-text btn-block" data-act="logout" style="margin-top:6px">No soy yo, salir</button>
  </div>`;
}
function renderJoin(error) {
  root.innerHTML = `
  <div class="welcome" style="padding-top:calc(env(safe-area-inset-top) + 28px)">
    <h1 class="h1" style="font-size:36px;line-height:40px">Únete a la biblioteca</h1>
    <p class="sub" style="font-size:16px;line-height:24px">Escribe el código de 6 letras y números que te ha dado quien gestiona la biblioteca.</p>
    <p class="sub">Has entrado como ${esc(S.user.email || '')}</p>
    <label for="code" style="margin-top:26px;font-size:14px;font-weight:600">Código de invitación</label>
    <input id="code" class="code-input" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text">
    ${error ? `<p class="err" style="color:#B3261E;margin-top:10px">${esc(error)}</p>` : ''}
    <p class="sub" style="margin-top:12px">El código sirve una sola vez. Después entrarás siempre con tu cuenta de Google.</p>
    <div style="flex:1"></div>
    <button class="btn btn-primary btn-block" data-act="join">Unirme a la biblioteca</button>
    <button class="btn btn-text btn-block" data-act="logout" style="margin-top:6px">Salir</button>
  </div>`;
}

// ---------- Pantallas principales ----------
function header(title, subtitle, withSync) {
  const initial = esc(((S.user && (S.user.displayName || S.user.email)) || '?').trim().charAt(0).toUpperCase());
  return `
  <div class="row">
    <div style="min-width:0"><h1 class="h1">${esc(title)}</h1><div class="sub">${esc(subtitle)}</div>${withSync ? `<div class="sub" style="margin-top:0">${esc(fmtSync(S.adminLastSync).replace(/^s/, 'S'))}</div>` : ''}</div>
    <div style="display:flex;gap:8px;align-items:center">
      <button class="avatar-btn" data-act="settings" aria-label="Ajustes">${initial}</button>
      ${withSync && isAdmin() ? `<button class="cookie-btn" data-act="sync" aria-label="Sincronizar"><svg class="shape" width="60" height="60" viewBox="-2 -2 60 60" aria-hidden="true"><path d="${COOKIE}"/></svg><span class="glyph" style="position:absolute;left:17px;top:17px;color:var(--on-primary-soft);display:flex">${I.sync}</span></button>` : ''}
    </div>
  </div>`;
}
function dock() {
  const t = S.tab;
  return `
  <div class="dock">
    <nav class="nav" aria-label="Secciones">
      <button class="${t === 'biblioteca' ? 'on' : ''}" data-tab="biblioteca">Biblioteca</button>
      <button class="${t === 'generos' ? 'on' : ''}" data-tab="generos">Géneros</button>
      <button class="${t === 'estadisticas' ? 'on' : ''}" data-tab="estadisticas">Estadísticas</button>
    </nav>
    <button class="search-fab" data-act="search" aria-label="Buscar">${I.search}</button>
  </div>
  <button id="toTop" class="to-top" data-act="to-top" aria-label="Volver arriba"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="6 11 12 5 18 11"/></svg>Arriba</button>`;
}

function viewLibrary() {
  const all = booksArr();
  const c = counts();
  const reading = sorted(all.filter((b) => statusOf(b.id) === 'leyendo'));
  const sub = all.length + (all.length === 1 ? ' libro' : ' libros');
  let hero = '';
  if (reading.length) {
    const b = reading[0];
    hero = `<button class="hero" data-open="${esc(b.id)}">
      ${coverHtml(b, '', false)}
      <span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px">
        <span class="label">LEYENDO AHORA</span>
        <span class="title">${esc(b.title)}</span>
        <span class="author">${esc(b.author)}</span>
        ${reading.length > 1 ? `<span class="more" data-list="leyendo">+${reading.length - 1} ${reading.length - 1 === 1 ? 'libro más' : 'libros más'}</span>` : ''}
      </span></button>`;
  } else if (all.length) {
    hero = '<div class="hero-empty">Cuando empieces un libro, márcalo como «Leyendo» y aparecerá aquí.</div>';
  }
  const sortLabel = { recientes: 'Recientes', titulo: 'Título', autor: 'Autor' }[S.sort];
  const body = all.length ? `
    <div class="row" style="margin-top:16px"><h2 class="h2">Todos los libros</h2><button class="sort-chip" data-act="sort">${I.sort}${sortLabel}</button></div>
    <div class="grid">${sorted(all).map(bookCard).join('')}</div>` : `
    <div class="empty">${isAdmin() ? 'Tu biblioteca está vacía. Pulsa el botón de sincronizar, arriba a la derecha, y elige la carpeta de tus libros.' : 'La biblioteca todavía está vacía. Cuando se añadan libros, aparecerán aquí.'}</div>`;
  return `<main class="screen">
    ${header('Libros', sub, true)}
    ${all.length ? `<button class="suggest" data-act="suggest">${I.sparkle}<span class="t">¿Qué leo ahora?</span><span class="go">${I.arrow}</span></button>` : ''}
    ${hero}
    ${all.length ? `<div class="group3">
      <button data-list="pendiente"><span class="n">${c.pendiente}</span><span class="l">Pendientes</span></button>
      <button data-list="leyendo"><span class="n">${c.leyendo}</span><span class="l">Leyendo</span></button>
      <button data-list="leido"><span class="n">${c.leido}</span><span class="l">Leídos</span></button>
    </div>` : ''}
    ${body}
  </main>`;
}

function genreCounts() {
  const res = new Map(GENRE_NAMES.map((n) => [n, 0]));
  let none = 0;
  for (const b of booksArr()) {
    if (S.genreState !== 'todos' && statusOf(b.id) !== S.genreState) continue;
    const gs = (b.genres || []).filter((g) => res.has(g));
    if (!gs.length) none++;
    gs.forEach((g) => res.set(g, res.get(g) + 1));
  }
  return { res, none };
}
function viewGenres() {
  const { res, none } = genreCounts();
  const R = ['28px', '28px 28px 28px 8px', '28px 8px 28px 28px', '28px'];
  const tiles = GENRES.filter((g) => res.get(g.name) > 0).map((g, i) => `
    <button class="genre" data-genre="${esc(g.name)}" style="background:${g.bg};color:${g.fg};border-radius:${R[i % 4]}">
      <span class="gi"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${g.icon}"/></svg></span>
      <span class="gc">${res.get(g.name)} ${res.get(g.name) === 1 ? 'libro' : 'libros'}</span><span class="gn">${esc(g.name)}</span></button>`).join('');
  const noneTile = none ? `<button class="genre" data-genre="__none" style="background:var(--tonal);color:var(--text);border-radius:28px"><span class="gc">${none} ${none === 1 ? 'libro' : 'libros'}</span><span class="gn">Sin género</span></button>` : '';
  const st = S.genreState;
  return `<main class="screen">
    <h1 class="h1">Géneros</h1><div class="sub">Toca un género para ver sus libros</div>
    <div class="seg" role="group" aria-label="Filtrar por estado" style="margin-top:16px;grid-template-columns:repeat(4,minmax(0,1fr))">
      ${['todos', 'pendiente', 'leyendo', 'leido'].map((k) => `<button class="${st === k ? 'on' : ''}" data-gstate="${k}" aria-pressed="${st === k}">${{ todos: 'Todos', pendiente: 'Pendientes', leyendo: 'Leyendo', leido: 'Leídos' }[k]}</button>`).join('')}
    </div>
    ${tiles || noneTile ? `<div class="genres">${tiles}${noneTile}</div>` : '<div class="empty">No hay libros con este filtro.</div>'}
  </main>`;
}

function viewStats() {
  const c = counts();
  const total = booksArr().length;
  const year = new Date().getFullYear();
  const perYear = new Map();
  for (const b of booksArr()) {
    const f = finishedOf(b.id);
    if (f) { const y = Number(f.slice(0, 4)); perYear.set(y, (perYear.get(y) || 0) + 1); }
  }
  const thisYear = perYear.get(year) || 0;
  const lastYear = perYear.get(year - 1) || 0;
  const diff = thisYear - lastYear;
  const years = []; for (let y = year - 5; y <= year; y++) years.push(y);
  const max = Math.max(1, ...years.map((y) => perYear.get(y) || 0));
  const pct = total ? Math.round(c.leido / total * 100) : 0;
  const cmp = diff > 0 ? `${diff} más que en ${year - 1}` : diff < 0 ? `${-diff} menos que en ${year - 1}` : `igual que en ${year - 1}`;
  return `<main class="screen">
    <h1 class="h1">Estadísticas</h1><div class="sub">Tus lecturas · solo las ves tú</div>
    <section class="stat-hero">
      <div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:12px;font-weight:700;letter-spacing:1px;color:var(--hero-label)">EN ${year} HAS LEÍDO</span>
        <span class="big">${thisYear}</span><span style="font-size:16px;font-weight:600">${thisYear === 1 ? 'libro' : 'libros'}</span></div>
      <span style="align-self:flex-end;font-size:13px;font-weight:600;background:rgba(255,255,255,0.18);padding:8px 12px;border-radius:16px;display:flex;align-items:center;gap:6px">${I.trend}${cmp}</span>
    </section>
    <div class="group3">
      <button data-list="pendiente"><span class="n">${c.pendiente}</span><span class="l">Pendientes</span></button>
      <button data-list="leyendo"><span class="n">${c.leyendo}</span><span class="l">Leyendo</span></button>
      <button data-list="leido"><span class="n">${c.leido}</span><span class="l">Leídos</span></button>
    </div>
    <div class="card" style="border-radius:24px;padding:14px 18px">
      <div class="row" style="font-size:14px"><span style="font-weight:600">Has leído ${c.leido} de ${total}</span><span style="color:var(--text-3)">${pct} %</span></div>
      <div class="bar" role="img" aria-label="${pct} % de la biblioteca leída" style="margin-top:10px"><div style="width:${pct}%"></div></div>
    </div>
    <section class="card">
      <h2 class="h2" style="font-size:17px">Libros leídos por año</h2>
      <div class="chart" role="img" aria-label="${years.map((y) => y + ': ' + (perYear.get(y) || 0)).join(', ')}" style="grid-template-columns:repeat(${years.length},minmax(0,1fr))">
        ${years.map((y) => { const n = perYear.get(y) || 0; return `<div class="col">${y === year ? `<span class="v">${n}</span>` : ''}<div class="b ${y === year ? 'now' : ''}" style="height:${Math.round(n / max * 120)}px"></div></div>`; }).join('')}
      </div>
      <div class="years" style="grid-template-columns:repeat(${years.length},minmax(0,1fr))">${years.map((y) => `<span style="${y === year ? 'font-weight:700;color:var(--text)' : ''}">${y}</span>`).join('')}</div>
      <p class="sub" style="margin-top:10px">Cuenta los libros marcados como «Leído» según su fecha de fin.</p>
    </section>
  </main>`;
}

function render() {
  if (!S.user || !S.role) return;
  const scroll = window.scrollY;
  const view = S.tab === 'generos' ? viewGenres() : S.tab === 'estadisticas' ? viewStats() : viewLibrary();
  root.innerHTML = view + dock() + '<div id="layer"></div><div id="sheet"></div>';
  window.scrollTo(0, scroll);
  if (S.layer) { S.layer.keepScroll = true; renderLayer(); }
  if (S.sheet) renderSheet();
}

// ---------- Capas: ficha, listas, búsqueda ----------
function renderLayer() {
  const el = document.getElementById('layer');
  if (!el) return;
  const L = S.layer;
  if (!L) { el.innerHTML = ''; return; }
  const keep = el.querySelector('.layer') ? el.querySelector('.layer').scrollTop : 0;
  let html = '';
  if (L.type === 'detail') html = layerDetail(L.id);
  else if (L.type === 'list') html = layerList(L);
  else if (L.type === 'search') html = layerSearch();
  el.innerHTML = html;
  const ly = el.querySelector('.layer');
  if (ly && L.keepScroll) ly.scrollTop = keep;
  L.keepScroll = false;
  if (L.type === 'search') {
    const inp = document.getElementById('q');
    inp.value = L.q || '';
    if (!L.focused) { inp.focus(); L.focused = true; }
    inp.addEventListener('input', () => { L.q = inp.value; document.getElementById('results').innerHTML = searchResults(L.q); });
  }
}
function layerDetail(id) {
  const b = S.books.get(id);
  if (!b) return '';
  const st = statusOf(id);
  const fin = finishedOf(id);
  const syn = (b.synopsis || '').trim();
  const src = { epub: 'Descripción del propio libro', manual: 'Escrita a mano', 'epub+ia': 'Descripción del propio libro, resumida con IA', 'googlebooks+ia': 'Google Books, resumida con IA' }[b.synopsisSource] || '';
  return `<div class="layer" role="dialog" aria-label="${esc(b.title)}"><div class="layer-inner">
    <div class="row">
      <button class="icon-btn" data-act="close-layer" aria-label="Volver">${I.back}</button>
      ${isAdmin() ? `<button class="icon-btn" data-act="edit-book" data-id="${esc(id)}" aria-label="Editar sinopsis y géneros">${I.more}</button>` : ''}
    </div>
    <div class="detail-cover-wrap">
      <svg viewBox="-2 -2 60 60" aria-hidden="true"><path d="${COOKIE}"/></svg>
      <span class="detail-cover" style="view-transition-name:bookcover">${coverHtml(b, '', false)}</span>
    </div>
    <h1 class="detail-title">${esc(b.title)}</h1>
    <p class="detail-author">${esc(b.author)}</p>
    <div class="chips">${(b.genres || []).length ? b.genres.map((g) => `<span class="chip">${esc(g)}</span>`).join('') : '<span class="chip off">Sin género</span>'}</div>
    <div class="seg big" role="group" aria-label="Estado de lectura" style="margin-top:22px;grid-template-columns:repeat(3,minmax(0,1fr))">
      ${['pendiente', 'leyendo', 'leido'].map((k) => `<button class="${st === k ? 'on' : ''}" aria-pressed="${st === k}" data-status="${k}" data-id="${esc(id)}">${st === k ? I.check : ''}${STATUS_LABEL[k]}</button>`).join('')}
    </div>
    ${st === 'leido' ? `<div class="finished">${I.cal}<span>Terminado el ${esc(fmtDate(fin) || 'sin fecha')}</span>
      <label class="date-link">Cambiar<input type="date" value="${esc(fin)}" max="${today()}" data-finish="${esc(id)}" aria-label="Fecha de fin"></label></div>` : ''}
    <section class="synopsis">
      <h2 class="h2" style="font-size:18px">De qué va</h2>
      ${syn ? `<p class="${syn.length > 600 ? 'clamp' : ''}" id="syn">${esc(syn)}</p>${syn.length > 600 ? '<button class="btn btn-text" style="padding:0;height:40px" data-act="syn-more">Leer más</button>' : ''}${src ? `<div class="src">Fuente: ${esc(src)}</div>` : ''}`
        : '<p style="color:var(--text-3)">Sinopsis pendiente. No hemos encontrado una descripción fiable de este libro todavía.</p>'}
    </section>
    ${isAdmin() ? `<button class="btn btn-tonal btn-block" style="margin-top:16px" data-act="kindle" data-id="${esc(id)}">${I.send}Enviar a Kindle</button>` : ''}
  </div></div>`;
}
function filteredFor(L) {
  let list = booksArr();
  if (L.status) list = list.filter((b) => statusOf(b.id) === L.status);
  if (L.genre === '__none') list = list.filter((b) => !(b.genres || []).length);
  else if (L.genre) list = list.filter((b) => (b.genres || []).includes(L.genre));
  if (L.genre && S.genreState !== 'todos' && !L.status) list = list.filter((b) => statusOf(b.id) === S.genreState);
  return sorted(list);
}
function layerList(L) {
  const list = filteredFor(L);
  const title = L.genre ? (L.genre === '__none' ? 'Sin género' : L.genre) : { pendiente: 'Pendientes', leyendo: 'Leyendo', leido: 'Leídos' }[L.status];
  return `<div class="layer"><div class="layer-inner">
    <button class="icon-btn" data-act="close-layer" aria-label="Volver">${I.back}</button>
    <h1 class="h1" style="margin-top:16px;font-size:34px;line-height:38px">${esc(title)}</h1>
    <div class="sub">${list.length} ${list.length === 1 ? 'libro' : 'libros'}</div>
    ${list.length ? `<div class="grid">${list.map(bookCard).join('')}</div>` : '<div class="empty">No hay libros aquí todavía.</div>'}
  </div></div>`;
}
function searchResults(q) {
  const n = norm(q).trim();
  if (!n) return '<p class="sub" style="margin-top:18px">Escribe parte del título o del autor.</p>';
  const list = sorted(booksArr().filter((b) => norm(b.title + ' ' + b.author).includes(n)));
  return list.length ? `<div class="grid">${list.map(bookCard).join('')}</div>` : '<p class="sub" style="margin-top:18px">No hay ningún libro que coincida.</p>';
}
function layerSearch() {
  return `<div class="layer"><div class="layer-inner">
    <button class="icon-btn" data-act="close-layer" aria-label="Volver">${I.back}</button>
    <label class="search-box">${I.search}<input id="q" type="search" placeholder="Buscar título o autor" aria-label="Buscar título o autor" autocomplete="off"></label>
    <div id="results">${searchResults(S.layer.q || '')}</div>
  </div></div>`;
}
function openLayer(L, fromEl) {
  const doIt = () => { S.layer = L; renderLayer(); };
  if (L.type === 'detail' && document.startViewTransition && fromEl) {
    const cov = fromEl.querySelector('.cover');
    if (cov) cov.style.viewTransitionName = 'bookcover';
    document.startViewTransition(() => { if (cov) cov.style.viewTransitionName = ''; doIt(); });
  } else doIt();
}
function closeLayer() {
  if (S.layer && S.layer.prev) { S.layer = S.layer.prev; S.layer.keepScroll = false; renderLayer(); return; }
  S.layer = null; renderLayer();
}

// ---------- Hojas ----------
function renderSheet() {
  const el = document.getElementById('sheet');
  if (!el) return;
  const sh = S.sheet;
  if (!sh) { el.innerHTML = ''; return; }
  let body = '';
  if (sh.type === 'summary') body = sheetSummary(sh);
  else if (sh.type === 'progress') body = `<h2>Sincronizando…</h2><p class="lead">No cierres la app hasta que termine.</p><div class="bar" style="margin-top:18px"><div style="width:${Math.round(sh.done / Math.max(1, sh.total) * 100)}%"></div></div><p class="progress-num">${sh.done} de ${sh.total} · ${esc(sh.current || '')}</p>`;
  else if (sh.type === 'done') body = sheetDone(sh);
  else if (sh.type === 'settings') body = sheetSettings();
  else if (sh.type === 'invite') body = `<h2>Invita a tu pareja</h2><p class="lead">Dale este código. Tiene que entrar en la app con su cuenta de Google y escribirlo. Sirve una sola vez y caduca en 7 días.</p><div class="code-big">${esc(sh.code)}</div><button class="btn btn-primary btn-block" style="margin-top:18px" data-act="close-sheet">Hecho</button>`;
  else if (sh.type === 'suggest') body = sheetSuggest(sh);
  else if (sh.type === 'edit') body = sheetEdit(sh);
  else if (sh.type === 'kindle') body = `<h2>Enviar a Kindle</h2><p class="lead">Elige el archivo de «${esc(sh.title)}» en Archivos → Dropbox → Libros. Después se abrirá el menú Compartir: elige Gmail y escribe la dirección del Kindle.</p>
      ${sh.file ? `<button class="btn btn-primary btn-block" style="margin-top:18px" data-act="kindle-share">${I.send}Compartir «${esc(sh.file.name)}»</button>` : `<button class="btn btn-primary btn-block" style="margin-top:18px" data-act="kindle-pick">Elegir el archivo</button>`}
      <button class="btn btn-text btn-block" data-act="close-sheet">Cancelar</button>`;
  else if (sh.type === 'waiting') body = `<h2>Elige la carpeta</h2><p class="lead">En Archivos: Explorar → Dropbox → Libros y toca «Abrir».</p><p class="note">${I.info}<span>Después, el iPhone descargará los libros de Dropbox. Con muchos libros puede tardar unos minutos: deja la pantalla encendida y no cierres la app. Cuando termine, verás el resumen de cambios.</span></p><button class="btn btn-text btn-block" style="margin-top:12px" data-act="close-sheet">Cancelar</button>`;
  else if (sh.type === 'dups') body = `<h2>Libros repetidos</h2><p class="lead">Estos libros están en más de un archivo de tu carpeta Libros. En la app solo se muestra uno, pero para limpiarlo del todo borra en Dropbox la copia que sobre y vuelve a sincronizar.</p>
      <div class="list">${dupGroups().map((g) => `<div class="li" style="flex-direction:column;align-items:flex-start;gap:4px"><b style="font-size:15px">${esc(g[0].title)}</b>${g.map((b) => `<span style="font-size:13px;color:var(--text-3);word-break:break-all">Libros/${esc(b.path || '')}</span>`).join('')}</div>`).join('')}</div>
      <button class="btn btn-primary btn-block" style="margin-top:18px" data-act="close-sheet">Entendido</button>`;
  else if (sh.type === 'aiprogress') body = `<h2>Escribiendo sinopsis…</h2><p class="lead">Deja la app abierta y la pantalla encendida. Si se corta, vuelve a pulsar «Completar sinopsis» y seguirá donde lo dejó.</p><div class="bar" style="margin-top:18px"><div style="width:${Math.round(sh.done / Math.max(1, sh.total) * 100)}%"></div></div><p class="progress-num">${sh.done} de ${sh.total} · ${sh.made} escritas${sh.noSource ? ' · ' + sh.noSource + ' sin información' : ''}</p><p class="progress-num" style="font-size:13px">${esc(sh.current || '')}</p><button class="btn btn-text btn-block" style="margin-top:8px" data-act="ai-stop">Parar</button>`;
  else if (sh.type === 'message') body = `<h2>${esc(sh.title)}</h2><p class="lead">${esc(sh.text)}</p><button class="btn btn-primary btn-block" style="margin-top:18px" data-act="close-sheet">Entendido</button>`;
  el.innerHTML = `<div class="scrim" data-act="${sh.type === 'progress' || sh.type === 'aiprogress' ? '' : 'close-sheet'}"></div><section class="sheet" role="dialog"><div class="handle"></div>${body}</section>`;
}
function liRow(kind, title, sub, n, names) {
  const map = { add: ['var(--ok-chip)', 'var(--on-ok)', I.plus], mod: ['var(--primary-soft)', 'var(--on-primary-soft)', I.sync.replace('width="26" height="26"', 'width="20" height="20"')], del: ['var(--danger-chip)', 'var(--on-danger)', I.minus], same: ['var(--tonal)', 'var(--text)', I.check] }[kind];
  return `<div class="li ${kind === 'del' && n ? 'danger' : ''}" style="flex-wrap:wrap">
    <span class="ic" style="background:${map[0]};color:${map[1]}">${map[2]}</span>
    <span class="tx"><b>${esc(title)}</b><span>${esc(sub)}</span></span><span class="num">${n}</span>
    ${names && names.length ? `<ul class="names" style="width:100%">${names.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  </div>`;
}
function sheetSummary(sh) {
  const d = sh.diff;
  const newNames = d.added.slice(0, 8).map((f) => titleFromFilename(f.file.name));
  if (d.added.length > 8) newNames.push('y ' + (d.added.length - 8) + ' más');
  const delNames = d.removed.map((b) => b.title + (b.author ? ' · ' + b.author : ''));
  const nothing = !d.added.length && !d.modified.length && !d.removed.length;
  return `<h2>Revisa los cambios</h2><p class="lead">Carpeta «${esc(sh.folder)}» · ${d.total} libros encontrados</p>
    <div class="list">
      ${liRow('add', 'Nuevos', 'Se añadirán como pendientes', d.added.length, newNames)}
      ${liRow('mod', 'Modificados', 'Se actualizarán sus datos', d.modified.length)}
      ${liRow('del', 'Eliminados', 'Se quitarán con sus lecturas', d.removed.length, delNames)}
      ${liRow('same', 'Sin cambios', 'Se quedan como están', d.same)}
    </div>
    ${d.removed.length ? `<p class="note">${I.info}<span>Si salen muchos eliminados sin motivo, cancela y comprueba que elegiste la carpeta correcta.</span></p>` : ''}
    ${nothing ? '<p class="note">' + I.info + '<span>No hay nada que cambiar: tu biblioteca ya está al día.</span></p>' : ''}
    <button class="btn btn-primary btn-block" style="margin-top:18px" data-act="${nothing ? 'sync-nothing' : 'sync-apply'}">${nothing ? 'Hecho' : d.removed.length >= 10 ? 'Aplicar y eliminar ' + d.removed.length + ' libros' : 'Aplicar cambios'}</button>
    ${nothing ? '' : '<button class="btn btn-text btn-block" style="margin-top:6px" data-act="close-sheet">Cancelar</button>'}`;
}
function sheetDone(sh) {
  return `<h2>¡Listo!</h2><p class="lead">${sh.added} añadidos · ${sh.modified} actualizados · ${sh.removed} eliminados</p>
    ${sh.errors.length ? `<p class="note">${I.info}<span>No se pudieron leer ${sh.errors.length} archivos: ${esc(sh.errors.slice(0, 5).join(', '))}${sh.errors.length > 5 ? '…' : ''}</span></p>` : ''}
    <button class="btn btn-primary btn-block" style="margin-top:18px" data-act="close-sheet">Ver mi biblioteca</button>`;
}
function sheetSettings() {
  return `<h2>Ajustes</h2><p class="lead">${esc(S.user.displayName || '')} · ${esc(S.user.email || '')}<br>${isAdmin() ? 'Administrador de la biblioteca' : 'Lector'}</p>
    <div class="list">
      ${isAdmin() ? `<button class="li" style="border:none;text-align:left;color:var(--text)" data-act="invite"><span class="tx"><b>Invitar a tu pareja</b><span>Crea un código de invitación de un solo uso</span></span></button>` : ''}
      ${isAdmin() && pendingAiCount() ? `<button class="li" style="border:none;text-align:left;color:var(--text)" data-act="ai-run"><span class="tx"><b>Completar sinopsis con IA (${pendingAiCount()})</b><span>Resume la descripción de cada libro en 6-8 líneas, sin spoilers</span></span></button>` : ''}
      ${isAdmin() && dupGroups().length ? `<button class="li" style="border:none;text-align:left;color:var(--text)" data-act="dups"><span class="tx"><b>Libros repetidos (${dupGroups().length})</b><span>Ver dónde está cada copia en Dropbox</span></span></button>` : ''}
      <button class="li" style="border:none;text-align:left;color:var(--text)" data-act="backup"><span class="tx"><b>Copia de seguridad</b><span>Guarda tus lecturas${isAdmin() ? ' y el catálogo' : ''} en un archivo</span></span></button>
      <button class="li" style="border:none;text-align:left;color:var(--text)" data-act="logout"><span class="tx"><b>Cerrar sesión</b><span>Podrás volver a entrar con Google</span></span></button>
      <p style="margin:14px 4px 0;font-size:12px;color:var(--text-2,#666)">Protegido por reCAPTCHA de Google: <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Privacidad</a> · <a href="https://policies.google.com/terms" target="_blank" rel="noopener">Condiciones</a></p>
    </div>
    <button class="btn btn-text btn-block" style="margin-top:10px" data-act="close-sheet">Cerrar</button>`;
}
function sheetSuggest(sh) {
  const pend = booksArr().filter((b) => statusOf(b.id) === 'pendiente');
  const avail = GENRE_NAMES.filter((g) => pend.some((b) => (b.genres || []).includes(g)));
  const chips = ['Cualquiera'].concat(avail).map((g) => `<button class="chip ${sh.genre === g ? 'on' : 'off'}" data-sgenre="${esc(g)}">${esc(g)}</button>`).join('');
  const picks = sh.picks.map((id) => S.books.get(id)).filter(Boolean);
  return `<h2>¿Qué te apetece leer?</h2><p class="lead">Elige un género y te propongo libros que tienes pendientes.</p>
    <div class="chips" style="justify-content:flex-start">${chips}</div>
    ${picks.length ? `<div class="grid" style="margin-top:18px">${picks.map(bookCard).join('')}</div>` : `<p class="note">${I.info}<span>No quedan libros pendientes${sh.genre !== 'Cualquiera' ? ' de este género' : ''}.</span></p>`}
    <button class="btn btn-tonal btn-block" style="margin-top:18px" data-act="reshuffle">Otras sugerencias</button>
    <button class="btn btn-text btn-block" data-act="close-sheet">Cerrar</button>`;
}
function pickSuggestions(genre) {
  let pend = booksArr().filter((b) => statusOf(b.id) === 'pendiente');
  if (genre && genre !== 'Cualquiera') pend = pend.filter((b) => (b.genres || []).includes(genre));
  for (let i = pend.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pend[i], pend[j]] = [pend[j], pend[i]]; }
  return pend.slice(0, 3).map((b) => b.id);
}
function sheetEdit(sh) {
  return `<h2>Editar libro</h2><p class="lead">${esc(sh.title)}</p>
    <h3 style="margin:18px 0 0;font-size:16px">Géneros</h3>
    <div class="chips" style="justify-content:flex-start">${GENRE_NAMES.map((g) => `<button class="chip ${sh.genres.includes(g) ? 'on' : 'off'}" data-egenre="${esc(g)}" aria-pressed="${sh.genres.includes(g)}">${esc(g)}</button>`).join('')}</div>
    <h3 style="margin:18px 0 0;font-size:16px">Sinopsis</h3>
    <textarea class="edit" id="editSyn" aria-label="Sinopsis">${esc(sh.synopsis)}</textarea>
    <button class="btn btn-primary btn-block" style="margin-top:16px" data-act="save-edit">Guardar</button>
    <button class="btn btn-text btn-block" data-act="close-sheet">Cancelar</button>`;
}
function openSheet(s) { S.sheet = s; renderSheet(); }
function closeSheet() { S.sheet = null; renderSheet(); }

// ---------- Sincronización (solo administrador) ----------
async function onFolderPicked(fileList) {
  const files = Array.from(fileList || []).filter((f) => /\.epub$/i.test(f.name) && !f.name.startsWith('._') && !f.name.startsWith('.'));
  if (!files.length) {
    openSheet({ type: 'message', title: 'No hay libros', text: 'En esa carpeta no he encontrado ningún archivo EPUB. Comprueba que elegiste la carpeta de tus libros.' });
    return;
  }
  const first = files[0].webkitRelativePath || '';
  const folder = first.includes('/') ? first.split('/')[0] : 'elegida';
  const entries = [];
  for (const f of files) {
    const rel = (f.webkitRelativePath || f.name).split('/').slice(f.webkitRelativePath ? 1 : 0).join('/') || f.name;
    entries.push({ file: f, rel, id: await sha(rel.normalize('NFC').toLowerCase()) });
  }
  const seen = new Set();
  const added = []; const modified = []; let same = 0;
  for (const e of entries) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const b = S.books.get(e.id);
    if (!b) added.push(e);
    else if (b.size !== e.file.size || b.mtime !== e.file.lastModified) modified.push(e);
    else same++;
  }
  const removed = Array.from(S.books.values()).filter((b) => !seen.has(b.id));
  openSheet({ type: 'summary', folder, diff: { added, modified, removed, same, total: seen.size } });
}

async function applySync(diff) {
  const work = diff.added.concat(diff.modified);
  const total = work.length;
  const errors = [];
  let done = 0; let nAdded = 0; let nMod = 0;
  openSheet({ type: 'progress', done: 0, total, current: '' });
  let batch = writeBatch(db); let ops = 0;
  const flush = async () => { if (ops) { await batch.commit(); batch = writeBatch(db); ops = 0; } };
  for (const e of work) {
    const prev = S.books.get(e.id);
    S.sheet = { type: 'progress', done, total, current: titleFromFilename(e.file.name) }; renderSheet();
    try {
      const meta = await readEpub(e.file);
      const now = Date.now();
      const keepSyn = prev && prev.synopsisSource === 'manual';
      const keepGen = prev && prev.genresEdited;
      const book = {
        id: e.id,
        title: (meta.title || titleFromFilename(e.file.name)).slice(0, 300),
        author: (meta.author || '').slice(0, 200),
        genres: keepGen ? prev.genres : guessGenres(meta, e.rel),
        genresEdited: !!keepGen,
        synopsis: keepSyn ? prev.synopsis : (meta.description || '').slice(0, 4000),
        synopsisSource: keepSyn ? 'manual' : (meta.description ? 'epub' : ''),
        subjects: (meta.subjects || []).slice(0, 12).map((s) => s.slice(0, 80)),
        isbn: meta.isbn || '', language: meta.language || '',
        path: e.rel.slice(0, 500), size: e.file.size, mtime: e.file.lastModified,
        addedAt: prev ? prev.addedAt : now, updatedAt: now
      };
      batch.set(doc(db, 'books', e.id), book); ops++;
      if (meta.cover) { batch.set(doc(db, 'covers', e.id), { data: meta.cover }); ops++; }
      if (prev) nMod++; else nAdded++;
      if (ops >= 16) await flush();
    } catch (err) {
      errors.push(e.file.name);
    }
    done++;
  }
  await flush();
  for (const b of diff.removed) {
    batch.delete(doc(db, 'books', b.id)); batch.delete(doc(db, 'covers', b.id));
    batch.delete(doc(db, 'users', S.user.uid, 'reading', b.id)); ops += 3;
    if (ops >= 450) await flush();
  }
  await flush();
  await setDoc(doc(db, 'members', S.user.uid), { lastSync: Date.now() }, { merge: true });
  openSheet({ type: 'done', added: nAdded, modified: nMod, removed: diff.removed.length, errors });
}

// Un selector nuevo en cada uso evita que el iPhone se quede bloqueado con el anterior.
function freshInput(id, folder) {
  const old = document.getElementById(id);
  if (old) old.remove();
  const inp = document.createElement('input');
  inp.type = 'file'; inp.id = id;
  if (folder) { inp.setAttribute('webkitdirectory', ''); inp.multiple = true; }
  else inp.accept = '.epub,application/epub+zip';
  inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
  inp.addEventListener('cancel', () => { if (S.sheet && S.sheet.type === 'waiting') closeSheet(); });
  document.body.append(inp);
  return inp;
}
function pickFolder() {
  const inp = freshInput('folderInput', true);
  openSheet({ type: 'waiting' });
  inp.click();
}

// ---------- Sinopsis con IA (solo administrador) ----------
const AI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'];
let _aiModel = null; let _aiModelIdx = 0;
async function aiModel() {
  if (_aiModel) return _aiModel;
  const m = await import('./lib/firebase-ai.js');
  const ai = m.getAI(app, { backend: new m.GoogleAIBackend() });
  const S_ = m.Schema;
  _aiModel = m.getGenerativeModel(ai, {
    model: AI_MODELS[_aiModelIdx],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseSchema: S_.array({ items: S_.object({ properties: {
        id: S_.string(), sinopsis: S_.string(), generos: S_.array({ items: S_.string() })
      } }) })
    }
  });
  return _aiModel;
}
function needsSynopsis(b) { return b.synopsisSource !== 'manual' && !b.aiDone; }
function pendingAiCount() { return booksArr().filter(needsSynopsis).length; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function similar(a, b) {
  const wa = norm(a).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3);
  const nb = norm(b);
  if (!wa.length) return norm(a).trim() === nb.trim();
  const hit = wa.filter((w) => nb.includes(w)).length;
  return hit / wa.length >= 0.6;
}
async function googleBooksDescription(b) {
  const tries = [];
  if (b.isbn) tries.push('isbn:' + b.isbn);
  const t = (b.title || '').replace(/[\[\](){}:]/g, ' ').trim();
  const lastName = (b.author || '').split(/\s+/).pop() || '';
  if (t) tries.push('intitle:"' + t + '"' + (lastName ? ' inauthor:' + lastName : ''));
  for (const q of tries) {
    try {
      const r = await withTimeout(fetch('https://www.googleapis.com/books/v1/volumes?maxResults=5&printType=books&q=' + encodeURIComponent(q)), 12000, 'Google Books');
      if (!r.ok) continue;
      const j = await r.json();
      for (const it of (j.items || [])) {
        const v = it.volumeInfo || {};
        if (!v.description) continue;
        const okTitle = similar(b.title, (v.title || '') + ' ' + (v.subtitle || ''));
        const okAuthor = !lastName || (v.authors || []).some((a) => norm(a).includes(norm(lastName)));
        if (q.startsWith('isbn:') || (okTitle && okAuthor)) {
          return { text: cleanHtml(v.description).slice(0, 4000), categories: v.categories || [] };
        }
      }
    } catch (e) { /* se prueba la siguiente búsqueda */ }
  }
  return null;
}
function aiPrompt(items) {
  return `Eres un librero que escribe sinopsis en español de España para ayudar a decidir qué libro leer.
Para cada libro te doy un TEXTO DE ORIGEN (descripción de la editorial o de Google Books). Escribe una sinopsis siguiendo estas reglas:
- Usa SOLO la información del texto de origen. No añadas datos, nombres ni hechos que no estén en él. No uses lo que tú sepas del libro.
- Entre 70 y 110 palabras, en uno o dos párrafos, en tercera persona y con un tono atractivo.
- Explica de qué trata y presenta el planteamiento, sin spoilers: nunca reveles finales, muertes, culpables, giros ni secretos.
- Quita frases de marketing (premios, ventas, «el gran éxito de…») y citas de prensa.
- Si el texto de origen no describe la trama o el contenido del libro (por ejemplo, solo habla del autor o es demasiado pobre), devuelve sinopsis vacía "".
- En "generos" elige de 0 a 3 géneros SOLO de esta lista y solo si el texto lo justifica: ${GENRE_NAMES.join(', ')}.
Devuelve un array JSON con un objeto por libro: {"id", "sinopsis", "generos"}.

${items.map((x) => `### id: ${x.id}\nTítulo: ${x.title}\nAutor: ${x.author || 'desconocido'}\nTEXTO DE ORIGEN:\n${x.text}`).join('\n\n')}`;
}
function withTimeout(p, ms, label) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(label + ': no responde (tiempo agotado)')), ms))]);
}
function aiStatus(text) { if (S.sheet && S.sheet.type === 'aiprogress') { S.sheet.current = text; renderSheet(); } }
async function aiCall(items) {
  let lastErr = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      aiStatus('Esperando a la IA (' + AI_MODELS[_aiModelIdx] + ', intento ' + (attempt + 1) + ')…');
      const model = await withTimeout(aiModel(), 20000, 'Carga de la IA');
      const res = await withTimeout(model.generateContent(aiPrompt(items)), 90000, 'IA');
      const arr = JSON.parse(res.response.text());
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      lastErr = e;
      const msg = String(e && (e.message || e.code) || e);
      if (/404|not found|not supported|is not available/i.test(msg) && _aiModelIdx < AI_MODELS.length - 1) { _aiModelIdx++; _aiModel = null; continue; }
      if (/429|quota|exhausted|rate/i.test(msg) && attempt < 3) {
        for (let w = 30; w > 0; w -= 5) { aiStatus('Google pide ir más despacio: reintento en ' + w + ' s'); await sleep(5000); if (S.aiStop) throw new Error('Parado'); }
        continue;
      }
      throw e;
    }
  }
  throw lastErr || new Error('La IA no responde ahora mismo');
}
async function runSynopses() {
  S.aiStop = false;
  const list = booksArr().filter(needsSynopsis);
  const total = list.length;
  let done = 0; let made = 0; let noSource = 0;
  const show = (current) => { S.sheet = { type: 'aiprogress', done, total, made, noSource, current }; renderSheet(); };
  show('Comprobando la conexión con la IA…');
  await aiCall([{ id: 'prueba', title: 'Prueba', author: '', text: 'Un joven marinero naufraga en una isla desierta y aprende a sobrevivir con lo que encuentra mientras espera ser rescatado.' }]);
  show('Preparando…');
  // 1. Buscar el texto de origen de cada libro
  const ready = [];
  for (const b of list) {
    if (S.aiStop) break;
    let text = (b.synopsis || '').trim(); let origin = 'epub'; let cats = [];
    if (text.length < 120) {
      show('Buscando: ' + b.title);
      const gb = await googleBooksDescription(b);
      if (gb && gb.text.length >= 120) { text = gb.text; origin = 'googlebooks'; cats = gb.categories; } else text = '';
    }
    if (!text) {
      noSource++; done++;
      try { await setDoc(doc(db, 'books', b.id), { ...b, aiDone: true, synopsisSource: b.synopsis ? b.synopsisSource : '' }); } catch (e) { /* se reintentará */ }
      continue;
    }
    ready.push({ b, text, origin, cats });
    if (ready.length >= 6) { await processBatch(ready.splice(0)); }
  }
  if (ready.length && !S.aiStop) await processBatch(ready.splice(0));
  async function processBatch(batch) {
    show(batch.map((x) => x.b.title).join(' · '));
    const out = await aiCall(batch.map((x) => ({ id: x.b.id, title: x.b.title, author: x.b.author, text: x.text })));
    const byId = new Map(out.map((o) => [o.id, o]));
    const wb = writeBatch(db);
    for (const x of batch) {
      const o = byId.get(x.b.id) || {};
      const syn = String(o.sinopsis || '').trim();
      const gens = (o.generos || []).filter((g) => GENRE_NAMES.includes(g));
      const genres = x.b.genresEdited ? x.b.genres : Array.from(new Set([...(x.b.genres || []), ...gens])).slice(0, 4);
      const upd = { ...x.b, genres, aiDone: true, sourceText: x.text.slice(0, 4000), updatedAt: Date.now() };
      if (syn) { upd.synopsis = syn.slice(0, 1500); upd.synopsisSource = x.origin + '+ia'; made++; }
      else if (x.origin === 'googlebooks') { upd.synopsis = ''; upd.synopsisSource = ''; }
      wb.set(doc(db, 'books', x.b.id), upd);
      done++;
    }
    await wb.commit();
    show('');
    await sleep(4500);
  }
  S.sheet = { type: 'message', title: S.aiStop ? 'Parado' : 'Sinopsis listas', text: `${made} sinopsis nuevas o mejoradas. ${noSource ? noSource + ' libros siguen pendientes porque no hay información fiable sobre ellos.' : ''}`.trim() };
  renderSheet();
}

// ---------- Lecturas ----------
async function setStatus(id, status) {
  const b = S.books.get(id);
  const ref = doc(db, 'users', S.user.uid, 'reading', id);
  if (status === 'pendiente') { S.reading.delete(id); await deleteDoc(ref); return; }
  const prev = S.reading.get(id) || {};
  const data = { status, bookAddedAt: b.addedAt || 0, updatedAt: Date.now(), finishedAt: status === 'leido' ? (prev.status === 'leido' && prev.finishedAt ? prev.finishedAt : today()) : null };
  if (status === 'leyendo') data.startedAt = prev.startedAt || today();
  S.reading.set(id, data);
  await setDoc(ref, data);
}

// ---------- Copia de seguridad ----------
async function backup() {
  const data = {
    app: 'Libros', version: 1, exportedAt: new Date().toISOString(), user: S.user.email,
    readings: Object.fromEntries(Array.from(S.reading.entries()).map(([id, r]) => [id, { ...r, title: S.books.get(id)?.title || '' }])),
    catalog: isAdmin() ? booksArr() : undefined
  };
  const name = 'libros-copia-' + today() + '.json';
  const file = new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- Invitaciones ----------
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint32Array(6));
  return Array.from(r, (n) => A[n % A.length]).join('');
}
async function createInvite() {
  const code = newCode();
  await setDoc(doc(db, 'invites', code), { createdBy: S.user.uid, used: false, createdAt: new Date(), expiresAt: new Date(Date.now() + 7 * 864e5) });
  openSheet({ type: 'invite', code });
}
async function joinWithCode(raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return renderJoin('El código tiene 6 letras y números.');
  try {
    const inv = await getDoc(doc(db, 'invites', code));
    if (!inv.exists()) return renderJoin('Ese código no existe. Revísalo con quien te lo dio.');
    const d = inv.data();
    if (d.used) return renderJoin('Ese código ya se ha usado. Pide uno nuevo.');
    if (d.expiresAt && d.expiresAt.toDate() < new Date()) return renderJoin('Ese código ha caducado. Pide uno nuevo.');
    const batch = writeBatch(db);
    batch.update(doc(db, 'invites', code), { used: true, usedBy: S.user.uid, usedAt: new Date() });
    batch.set(doc(db, 'members', S.user.uid), { role: 'reader', inviteCode: code, name: S.user.displayName || '', email: S.user.email || '', joinedAt: Date.now() });
    await batch.commit();
    await enterApp('reader');
  } catch (e) {
    renderJoin('No se ha podido usar el código. Inténtalo de nuevo.');
  }
}

// ---------- Arranque y sesión ----------
function stopListeners() { S.unsub.forEach((u) => { try { u(); } catch (e) { /* nada */ } }); S.unsub = []; }
async function enterApp(role) {
  S.role = role;
  stopListeners();
  S.books.clear(); S.covers.clear(); S.reading.clear();
  render();
  let t = null;
  const later = () => { S.dataVersion++; clearTimeout(t); t = setTimeout(() => render(), 60); };
  S.unsub.push(onSnapshot(collection(db, 'books'), (snap) => {
    snap.docChanges().forEach((ch) => { if (ch.type === 'removed') S.books.delete(ch.doc.id); else S.books.set(ch.doc.id, { ...ch.doc.data(), id: ch.doc.id }); });
    S.loaded.books = true; later();
  }));
  S.unsub.push(onSnapshot(collection(db, 'covers'), (snap) => {
    snap.docChanges().forEach((ch) => { if (ch.type === 'removed') S.covers.delete(ch.doc.id); else S.covers.set(ch.doc.id, ch.doc.data().data); });
    later();
  }));
  S.unsub.push(onSnapshot(collection(db, 'users', S.user.uid, 'reading'), (snap) => {
    snap.docChanges().forEach((ch) => { if (ch.type === 'removed') S.reading.delete(ch.doc.id); else S.reading.set(ch.doc.id, ch.doc.data()); });
    later();
  }));
  if (S.adminUid) {
    S.unsub.push(onSnapshot(doc(db, 'members', S.adminUid), (d) => { S.adminLastSync = d.exists() ? d.data().lastSync || null : null; later(); }, () => {}));
  }
}
async function route(user) {
  S.user = user;
  if (!user) { stopListeners(); S.role = null; renderWelcome(); return; }
  try {
    const cfg = await getDoc(doc(db, 'config', 'library'));
    if (!cfg.exists()) { renderSetup(); return; }
    S.adminUid = cfg.data().adminUid;
    let me = null;
    try { me = await getDoc(doc(db, 'members', user.uid)); } catch (err) {
      if (err && err.code === 'permission-denied') { renderJoin(); return; }
      throw err;
    }
    if (me.exists()) { await enterApp(me.data().role === 'admin' ? 'admin' : 'reader'); return; }
    renderJoin();
  } catch (e) {
    renderWelcome('No se ha podido conectar. Comprueba la conexión a internet e inténtalo de nuevo.');
  }
}
async function createLibrary() {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'config', 'library'), { adminUid: S.user.uid, createdAt: Date.now() });
    batch.set(doc(db, 'members', S.user.uid), { role: 'admin', name: S.user.displayName || '', email: S.user.email || '', joinedAt: Date.now() });
    await batch.commit();
    S.adminUid = S.user.uid;
    await enterApp('admin');
  } catch (e) {
    toast('No se ha podido crear la biblioteca. Puede que ya tenga administrador.');
    route(S.user);
  }
}
async function login() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = e && e.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
      try { await signInWithRedirect(auth, provider); return; } catch (e2) { renderWelcome('No se ha podido entrar (' + (e2.code || 'error') + ').'); return; }
    }
    renderWelcome('No se ha podido entrar (' + (code || 'error') + '). Inténtalo de nuevo.');
  }
}

// ---------- Eventos ----------
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('[data-act],[data-tab],[data-open],[data-list],[data-genre],[data-gstate],[data-status],[data-sgenre],[data-egenre]');
  if (!t) return;
  const d = t.dataset;
  if (d.tab) { if (S.tab === d.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; } S.tab = d.tab; window.scrollTo(0, 0); render(); return; }
  if (d.open) {
    ev.stopPropagation();
    const prev = S.layer && S.layer.type !== 'detail' ? { ...S.layer, keepScroll: true } : (S.layer && S.layer.prev) || null;
    if (S.sheet) closeSheet();
    openLayer({ type: 'detail', id: d.open, prev }, t);
    return;
  }
  if (d.list) { ev.stopPropagation(); openLayer({ type: 'list', status: d.list }); return; }
  if (d.genre) { openLayer({ type: 'list', genre: d.genre }); return; }
  if (d.gstate) { S.genreState = d.gstate; render(); return; }
  if (d.status) { await setStatus(d.id, d.status); S.layer.keepScroll = true; renderLayer(); return; }
  if (d.sgenre) { S.sheet.genre = d.sgenre; S.sheet.picks = pickSuggestions(d.sgenre); renderSheet(); return; }
  if (d.egenre) {
    const g = d.egenre; const arr = S.sheet.genres;
    S.sheet.genres = arr.includes(g) ? arr.filter((x) => x !== g) : arr.concat(g);
    S.sheet.synopsis = document.getElementById('editSyn').value;
    renderSheet(); return;
  }
  switch (d.act) {
    case 'login': login(); break;
    case 'logout': closeSheet(); stopListeners(); await signOut(auth); break;
    case 'create-library': createLibrary(); break;
    case 'join': joinWithCode(document.getElementById('code').value); break;
    case 'sync': pickFolder(); break;
    case 'sync-apply': { const diff = S.sheet.diff; try { await applySync(diff); } catch (e) { openSheet({ type: 'message', title: 'Se ha cortado', text: 'La sincronización no ha terminado. Lo que ya se guardó está a salvo; vuelve a pulsar sincronizar para continuar.' }); } break; }
    case 'sync-nothing': await setDoc(doc(db, 'members', S.user.uid), { lastSync: Date.now() }, { merge: true }); closeSheet(); break;
    case 'close-sheet': if (S.sheet && S.sheet.type !== 'progress' && S.sheet.type !== 'aiprogress') closeSheet(); break;
    case 'close-layer': closeLayer(); break;
    case 'search': openLayer({ type: 'search', q: '' }); break;
    case 'sort': S.sort = { recientes: 'titulo', titulo: 'autor', autor: 'recientes' }[S.sort]; render(); break;
    case 'settings': openSheet({ type: 'settings' }); break;
    case 'dups': openSheet({ type: 'dups' }); break;
    case 'ai-run': try { await runSynopses(); } catch (e) { openSheet({ type: 'message', title: S.aiStop ? 'Parado' : 'Se ha parado', text: S.aiStop ? 'Lo ya hecho está guardado. Puedes seguir cuando quieras desde Ajustes.' : 'La IA no ha podido seguir. Lo ya hecho está guardado. Detalle del error: ' + String((e && (e.code ? e.code + ' — ' : '') + (e.message || '')) || e).slice(0, 400) }); } break;
    case 'ai-stop': S.aiStop = true; toast('Parando al terminar este grupo…'); break;
    case 'to-top': { const ly = document.querySelector('#layer .layer'); if (ly) ly.scrollTo({ top: 0, behavior: 'smooth' }); else window.scrollTo({ top: 0, behavior: 'smooth' }); break; }
    case 'invite': try { await createInvite(); } catch (e) { toast('No se ha podido crear el código.'); } break;
    case 'backup': closeSheet(); backup(); break;
    case 'suggest': openSheet({ type: 'suggest', genre: 'Cualquiera', picks: pickSuggestions('Cualquiera') }); break;
    case 'reshuffle': S.sheet.picks = pickSuggestions(S.sheet.genre); renderSheet(); break;
    case 'syn-more': { const p = document.getElementById('syn'); if (p) p.classList.remove('clamp'); t.remove(); break; }
    case 'edit-book': { const b = S.books.get(d.id); openSheet({ type: 'edit', id: b.id, title: b.title, genres: (b.genres || []).slice(), synopsis: b.synopsis || '' }); break; }
    case 'save-edit': {
      const sh = S.sheet; const syn = document.getElementById('editSyn').value.trim();
      const b = S.books.get(sh.id);
      const upd = { ...b, genres: sh.genres, genresEdited: true, synopsis: syn, synopsisSource: syn === (b.synopsis || '') ? (b.synopsisSource || '') : (syn ? 'manual' : ''), updatedAt: Date.now() };
      try { await setDoc(doc(db, 'books', sh.id), upd); S.books.set(sh.id, upd); closeSheet(); S.layer.keepScroll = true; renderLayer(); toast('Guardado'); } catch (e) { toast('No se ha podido guardar.'); }
      break;
    }
    case 'kindle': { const b = S.books.get(d.id); openSheet({ type: 'kindle', id: b.id, title: b.title, file: null }); break; }
    case 'kindle-pick': freshInput('kindleInput', false).click(); break;
    case 'kindle-share': {
      const f = S.sheet.file;
      try { await navigator.share({ files: [f] }); closeSheet(); } catch (e) { if (e.name !== 'AbortError') toast('Este iPhone no permite compartir el archivo desde aquí.'); }
      break;
    }
    default: break;
  }
});
document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.id === 'folderInput') { await onFolderPicked(t.files); return; }
  if (t.id === 'kindleInput') { const f = t.files && t.files[0]; if (f && S.sheet && S.sheet.type === 'kindle') { S.sheet.file = f; renderSheet(); } return; }
  if (t.dataset && t.dataset.finish) {
    const id = t.dataset.finish; const r = S.reading.get(id);
    if (!r || !t.value) return;
    const data = { ...r, finishedAt: t.value, updatedAt: Date.now() };
    S.reading.set(id, data);
    await setDoc(doc(db, 'users', S.user.uid, 'reading', id), data);
    S.layer.keepScroll = true; renderLayer();
  }
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'editSyn' && S.sheet && S.sheet.type === 'edit') S.sheet.synopsis = ev.target.value;
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') { if (S.sheet) closeSheet(); else if (S.layer) closeLayer(); }
  if (ev.key === 'Enter' && ev.target.id === 'code') joinWithCode(ev.target.value);
});

function updateToTop() {
  const btn = document.getElementById('toTop'); if (!btn) return;
  const ly = document.querySelector('#layer .layer');
  const y = ly ? ly.scrollTop : window.scrollY;
  btn.classList.toggle('show', y > 900);
}
window.addEventListener('scroll', updateToTop, { passive: true });
document.addEventListener('scroll', (e) => { if (e.target && e.target.classList && e.target.classList.contains('layer')) updateToTop(); }, { passive: true, capture: true });

(async () => {
  try { await setPersistence(auth, browserLocalPersistence); } catch (e) { /* nada */ }
  try { await getRedirectResult(auth); } catch (e) { /* se mostrará la entrada */ }
  onAuthStateChanged(auth, (u) => { route(u); });
})();
