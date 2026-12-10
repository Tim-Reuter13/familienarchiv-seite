'use strict';
// Liefert unter v/… die entschlüsselten Dateien aus. Entschlüsselt wird nur im Browser.
const ROOT = new URL('./', self.location).href;
const VIEW = ROOT + 'v/';
const WERNER = new URL(ROOT).pathname.endsWith('/werner/');
// Gemeinsame Passwortseite für alle Archive
const GATE = WERNER ? new URL('../', ROOT).href : ROOT;
let cache = { at: 0, files: null };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

function savedKey() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(WERNER ? 'archiv-tor-werner' : 'archiv-tor', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('s');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = open.result.transaction('s').objectStore('s').get('key');
      req.onsuccess = () => { open.result.close(); resolve(req.result); };
      req.onerror = () => reject(req.error);
    };
  });
}

async function open(file, key, init) {
  const res = await fetch(ROOT + file, init);
  if (!res.ok) throw new Error('fehlt');
  const buf = await res.arrayBuffer();
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
}

async function serve(request) {
  const saved = await savedKey();
  if (!saved || saved.until < Date.now()) return Response.redirect(GATE, 302);
  let name = decodeURIComponent(new URL(request.url).pathname.slice(new URL(VIEW).pathname.length)).normalize('NFC');
  if (name === '') name = 'index.html';
  const list = async () => {
    cache = { at: Date.now(), files: JSON.parse(new TextDecoder().decode(await open('m.bin', saved.key, { cache: 'no-store' }))) };
  };
  const find = () => Object.hasOwn(cache.files, name) ? cache.files[name] : null;
  try {
    // Beim Seitenwechsel höchstens 30 s alte Inhaltsliste verwenden.
    if (!cache.files || (request.mode === 'navigate' && Date.now() - cache.at > 30000)) await list();
    let entry = find(), body = null;
    if (entry) body = await open('d/' + entry.f, saved.key).catch(e => { if (e.message !== 'fehlt') throw e; return null; });
    if (!body) {
      // Die Seite wurde gerade neu veröffentlicht oder die Datei ist neu.
      await list();
      entry = find();
      if (!entry) return new Response('Nicht gefunden', { status: 404 });
      body = await open('d/' + entry.f, saved.key);
    }
    if (entry.t.startsWith('text/html') && !new TextDecoder().decode(body.slice(0, 200)).includes('data-eigene-sperre')) {
      const lock = `<a href="${GATE}#sperren" style="position:fixed;left:10px;bottom:10px;z-index:99999;padding:6px 11px;border-radius:20px;background:#201c18;border:1px solid #66583f;color:#e2c29b;font:13px system-ui;text-decoration:none">🔒 Sperren</a>`;
      const html = new TextDecoder().decode(body);
      body = html.includes('</body>') ? html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => lock + '</body>') : html + lock;
    }
    return new Response(body, { headers: { 'Content-Type': entry.t, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  } catch (e) {
    cache.files = null;
    // Nur wenn der Schlüssel nicht mehr passt, wird gesperrt – nicht bei Netzproblemen.
    if (e.name === 'OperationError') return Response.redirect(GATE + '#sperren', 302);
    return new Response('Gerade nicht erreichbar. Bitte gleich neu laden.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

self.addEventListener('fetch', e => {
  if (e.request.url.startsWith(VIEW)) e.respondWith(serve(e.request));
});
