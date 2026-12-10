'use strict';
// Eine Passwortseite für alle Archive: Das Passwort öffnet das Archiv, zu dem es passt.
// Jedes Archiv hat eigenes Salz, eigenen Schlüssel und eigenen Dienst-Worker.
const $ = id => document.getElementById(id);
const ARCHIVE = [
  { id: 'reuter', dir: '', db: 'archiv-tor' },
  { id: 'werner', dir: 'werner/', db: 'archiv-tor-werner' }
];
const KURZ = 12 * 3600e3, LANG = 30 * 24 * 3600e3;
const LETZT = 'archiv-zuletzt';

class GateError extends Error {}

function store(archiv, mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(archiv.db, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('s');
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new GateError('Bitte schließe andere offene Archiv-Fenster und lade neu.'));
    open.onsuccess = () => {
      const tx = open.result.transaction('s', mode);
      const req = fn(tx.objectStore('s'));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onerror = () => reject(tx.error);
    };
  });
}

async function load(archiv, file) {
  let response;
  try { response = await fetch(archiv.dir + file, { cache: 'no-store', signal: AbortSignal.timeout(15000) }); }
  catch { throw new GateError('Keine Verbindung. Bitte prüfe das Internet und versuche es noch einmal.'); }
  if (response.status === 404) return null;   // dieses Archiv gibt es (noch) nicht
  if (!response.ok) throw new GateError('Das Archiv antwortet gerade nicht. Bitte gleich noch einmal versuchen.');
  return file === 'k.json' ? response.json() : response.arrayBuffer();
}

async function derive(archiv, password) {
  const cfg = await load(archiv, 'k.json');
  if (!cfg) return null;
  const salt = Uint8Array.from(cfg.salt.match(/../g), h => parseInt(h, 16));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(cfg.caseSensitive ? password : password.toLowerCase()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: cfg.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

async function opens(archiv, key) {
  const buf = await load(archiv, 'm.bin');
  if (!buf || buf.byteLength < 28) return false;
  try { await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12)); return true; }
  catch (err) { if (err.name === 'OperationError') return false; throw err; }
}

// Dienst-Worker anmelden und warten, bis er bereit ist; dann ins Archiv.
async function enter(archiv) {
  try { localStorage.setItem(LETZT, archiv.id); } catch { /* egal */ }
  $('msg').textContent = 'Archiv wird geöffnet …';
  let reg;
  try { reg = await navigator.serviceWorker.register(archiv.dir + 'sw.js', { scope: archiv.dir || './', updateViaCache: 'none' }); }
  catch { throw new GateError('Der Browser lässt die Archivseite nicht starten. Bitte in einem normalen (nicht privaten) Fenster öffnen.'); }
  await new Promise((resolve, reject) => {
    const ready = () => reg.active && reg.active.state === 'activated' && !reg.installing && !reg.waiting;
    const timer = setTimeout(() => { clearInterval(poll); reject(new GateError('Das Öffnen dauert zu lange. Bitte lade die Seite neu.')); }, 20000);
    const poll = setInterval(() => { if (ready()) { clearInterval(poll); clearTimeout(timer); resolve(); } }, 100);
  });
  location.replace(archiv.dir + 'v/index.html');
}

async function savedEntry(archiv) {
  const saved = await store(archiv, 'readonly', s => s.get('key'));
  if (!saved) return null;
  if (!saved.key || !Number.isFinite(saved.until) || saved.until <= Date.now()) {
    await store(archiv, 'readwrite', s => s.delete('key'));
    return null;
  }
  return saved;
}

const busy = on => { $('go').disabled = on; $('pw').readOnly = on; };

async function start() {
  if (location.hash === '#sperren') {
    for (const a of ARCHIVE) await store(a, 'readwrite', s => s.delete('key'));
    try { sessionStorage.removeItem('fa-schreiben'); } catch { /* egal */ }
    history.replaceState(null, '', location.pathname);
    $('msg').textContent = 'Abgemeldet. Zum Öffnen wieder das Passwort eingeben.';
    return false;
  }
  if (location.hash === '#wechseln') { history.replaceState(null, '', location.pathname); return false; }
  let last = '';
  try { last = localStorage.getItem(LETZT) || ''; } catch { /* egal */ }
  const order = ARCHIVE.slice().sort((a, b) => (b.id === last) - (a.id === last));
  for (const a of order) {
    const saved = await savedEntry(a);
    if (!saved) continue;
    $('msg').textContent = 'Du bist noch angemeldet …';
    if (await opens(a, saved.key)) { await enter(a); return true; }
    await store(a, 'readwrite', s => s.delete('key'));
  }
  $('msg').textContent = '';
  return false;
}

$('f').addEventListener('submit', async e => {
  e.preventDefault();
  const password = $('pw').value.trim();
  if (!password || $('go').disabled) return;
  busy(true);
  $('msg').textContent = 'Passwort wird geprüft … (dauert ein paar Sekunden)';
  try {
    // Alle Archive gleichzeitig prüfen; das passende wird geöffnet.
    const tries = await Promise.all(ARCHIVE.map(async a => {
      const key = await derive(a, password);
      return key && await opens(a, key) ? { a, key } : null;
    }));
    const hit = tries.find(Boolean);
    if (!hit) {
      $('msg').textContent = 'Das Passwort passt nicht. Achte auf Groß- und Kleinschreibung.';
      busy(false);
      $('pw').select();
      return;
    }
    const until = Date.now() + ($('merken').checked ? LANG : KURZ);
    await store(hit.a, 'readwrite', s => s.put({ key: hit.key, until }, 'key'));
    await enter(hit.a);
  } catch (err) {
    console.error(err);
    $('msg').textContent = err instanceof GateError ? err.message : 'Das hat nicht geklappt. Bitte lade die Seite neu und versuche es noch einmal.';
    busy(false);
  }
});

$('zeigen').addEventListener('click', () => {
  const show = $('pw').type === 'password';
  $('pw').type = show ? 'text' : 'password';
  $('zeigen').setAttribute('aria-pressed', show);
  $('zeigen').setAttribute('aria-label', show ? 'Passwort verbergen' : 'Passwort anzeigen');
  $('pw').focus();
});
const caps = e => { if (e.getModifierState) $('gross').textContent = e.getModifierState('CapsLock') ? 'Die Feststelltaste ist an.' : ''; };
$('pw').addEventListener('keydown', caps);
$('pw').addEventListener('keyup', caps);

if (!('serviceWorker' in navigator) || !window.indexedDB || !window.crypto?.subtle) {
  $('msg').textContent = 'Dieser Browser kann das Archiv nicht öffnen. Bitte ein normales (nicht privates) Fenster in Chrome, Safari, Edge oder Firefox nutzen.';
  busy(true);
} else {
  busy(true);
  start().then(opening => { if (!opening) busy(false); }, err => {
    console.error(err);
    $('msg').textContent = err instanceof GateError ? err.message : '';
    busy(false);
  });
}
