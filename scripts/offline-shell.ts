import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

export function offlineShell(): Plugin {
  return {
    name: 'metroai-offline-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files = Object.keys(bundle).filter(file => /\.(?:js|css|woff2|svg|html)$/u.test(file)).sort()
        const edition = createHash('sha256')
        for (const name of files) {
          const result = bundle[name]
          edition.update(result.type === 'asset' ? result.source : result.code)
        }
        const publicAssets = ['/models/metroai-guide.webp', '/maps/doha-basemap.geojson']
        for (const asset of publicAssets) {
          edition.update(readFileSync(new URL(`../public${asset}`, import.meta.url)))
        }
        const cache = JSON.stringify(`metroai-shell-${edition.digest('hex').slice(0, 16)}`)
        const assets = JSON.stringify([...new Set(['/index.html', ...publicAssets, ...files.map(file => `/${file}`)])])
        this.emitFile({ type: 'asset', fileName: 'offline.js', source: `
const cache = ${cache};
const assets = new Set(${assets});
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cache).then(store => store.addAll(assets)));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('metroai-shell-') && key !== cache).map(key => caches.delete(key))))
  ]));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(event.request).catch(() => caches.open(cache).then(store => store.match('/index.html'))));
  } else if (assets.has(url.pathname) && !url.search) {
    event.respondWith(caches.open(cache).then(async store => await store.match(url.pathname) ?? fetch(event.request)));
  }
});
` })
      },
    },
  }
}
