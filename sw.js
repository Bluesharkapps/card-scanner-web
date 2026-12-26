const CACHE = 'cards-v13'; // change the number after you update any file
const FILES = ['./', 'index.html', 'licenses.html', 'parser.js', 'manifest.json', 'icon.png', 'eng.traineddata',
  'tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js', 'libphonenumber-max.js'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('cards-') && n !== CACHE).map(n => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener('fetch', e => e.respondWith(
  caches.match(e.request, {ignoreSearch: true}).then(hit => hit || fetch(e.request))));
