// 앱 파일(index.html, app.js, styles.css 등)을 고쳐서 다시 올릴 때는 이 숫자를 꼭 올리세요.
// 그래야 아이폰·아이패드·노트북에 "새 버전이 있습니다" 알림이 뜨고 새 버전이 적용됩니다.
const VERSION = 174;
// 앱 번호 (app.js의 APP_VERSION과 똑같이 맞춰 주세요)
const APP_V = '7.11.0';
const CACHE = 'estimate-v' + VERSION;
const SHELL = [
  './', 'index.html', 'share.html', 'styles.css', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'vendor/supabase.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
];

self.addEventListener('install', e => {
  // 한 파일(특히 바깥 주소)이 안 받아져도 새 버전 설치가 통째로 실패하지 않게 합니다.
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 우리 파일은 브라우저 저장본을 건너뛰고 반드시 새로 받아옵니다 (옛 파일이 담기면 새 버전이 안 먹습니다)
    await Promise.all(SHELL.map(u => {
      const mine = !/^https?:\/\//.test(u);
      const req = mine ? new Request(u, { cache: 'reload' }) : u;
      return c.add(req).catch(err => console.warn('캐시 실패(건너뜀)', u, err));
    }));
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 데이터·AI 요청은 항상 네트워크로
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('anthropic.com')) return;
  // sw.js는 버전 확인용이라 늘 새로 받습니다
  if (url.origin === location.origin && url.pathname.endsWith('/sw.js')) return;
  // config.js는 최신 값을 우선
  if (url.origin === location.origin && url.pathname.endsWith('/config.js')) {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r; }).catch(() => caches.match(req)));
    return;
  }
  // 앱 화면
  if (req.mode === 'navigate') {
    // 손님용 공유 화면은 저장본을 쓰지 않고 늘 새로 받아옵니다 (끊겼을 때만 저장본)
    if (url.pathname.endsWith('/share.html')) {
      e.respondWith(fetch(req).catch(() => caches.match('share.html')));
      return;
    }
    e.respondWith(caches.match('index.html').then(r => r || fetch(req)));
    return;
  }
  // 나머지(앱 파일, 라이브러리, 글꼴)는 저장본 우선, 없으면 받아서 저장
  const cacheable = url.origin === location.origin || url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com');
  if (!cacheable) return;
  e.respondWith(caches.match(req, { ignoreSearch: url.origin === location.origin }).then(hit => hit || fetch(req).then(r => {
    if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return r;
  })));
});
