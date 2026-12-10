// Service worker desativado: ele atrapalhava os áudios no Safari do iPhone.
// Este arquivo só existe para remover a versão antiga de quem já abriu o app.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  const abas = await self.clients.matchAll({ type: 'window' });
  abas.forEach((aba) => aba.navigate(aba.url));
})()));
