// Service worker do Ponte: permite instalar o app na tela de início e abrir mesmo com internet fraca.
// Estratégia "rede primeiro": sempre tenta a versão mais nova; se estiver sem internet, usa a cópia guardada.
const CACHE = 'ponte-v2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // áudio fica de fora: o Safari precisa falar direto com o servidor para tocar MP3 em pedaços
  const caminho = new URL(req.url).pathname;
  if (req.headers.has('range') || req.destination === 'audio' || caminho.endsWith('.mp3')) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.status === 200) {
        const copia = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copia));
      }
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('./')))
  );
});
