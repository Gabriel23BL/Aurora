// Service worker mínimo: Android solo permite mostrar notificaciones desde uno
// (la de «Aurora está escuchando») y reabrir la app al tocarla. No guarda nada en caché.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {}); // pasa todo a la red (algunas versiones de Chrome lo exigen para instalar)
self.addEventListener('notificationclick', e => {
  e.waitUntil(self.clients.matchAll({ type: 'window' })
    .then(cs => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))));
});
