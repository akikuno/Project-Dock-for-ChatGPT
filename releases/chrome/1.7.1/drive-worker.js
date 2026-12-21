// Use a distinct entry point when upgrading from the pre-Drive worker.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
importScripts('sync.js');
