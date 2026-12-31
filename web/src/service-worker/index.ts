// Keeps the app itself on the phone, so practice opens without signal. Never stores anything personal.
import { self } from '$app/service-worker';
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';

const NAME = `tong-${version}`;
const files = [...immutable, ...assets].map((f) => '/' + f.path);

self.addEventListener('install', (e) => {
	e.waitUntil(caches.open(NAME).then((c) => c.addAll(['/', ...files])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
	e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
	const url = new URL(e.request.url);
	if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
	if (e.request.mode === 'navigate') {
		// Fresh page when there's signal, saved page when there isn't.
		e.respondWith(fetch(e.request).catch(async () => (await caches.match('/')) ?? Response.error()));
	} else if (files.includes(url.pathname)) {
		e.respondWith(caches.match(url.pathname).then((r) => r ?? fetch(e.request)));
	}
});
