

const CACHE = 'yugym-v3';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(()=>{}));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

let _revalAt = 0;
const REVAL_MS = 60000;

async function freshen(req, cached) {
  try {
    if (Date.now() - _revalAt < REVAL_MS) return;
    _revalAt = Date.now();
    const head = await fetch(req.url, { method: 'HEAD', cache: 'no-store' });
    if (!head || !head.ok) return;
    const now = head.headers.get('etag') || head.headers.get('last-modified') || '';
    const was = cached ? (cached.headers.get('etag') || cached.headers.get('last-modified') || '') : '';
    if (now && was && now === was) return;

    await new Promise(r => setTimeout(r, 6000));
    const res = await fetch(req, { cache: 'reload' });
    if (res && res.ok && res.status === 200) {
      const c = await caches.open(CACHE);
      await c.put(req, res.clone());
    }
  } catch (_) {}
}

self.addEventListener('fetch', e => {
  const req = e.request;

  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.search) return;

  e.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) {
      e.waitUntil(freshen(req, cached));
      return cached;
    }
    try {
      const res = await fetch(req);

      if (res && res.ok && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(()=>{});
      }
      return res;
    } catch (_) {
      return (await caches.match('./index.html')) || offlinePage(req) || Response.error();
    }
  })());
});

function offlinePage(req){
  const wantsHtml = req.mode === 'navigate'
    || (req.headers.get('accept') || '').indexOf('text/html') >= 0;
  if (!wantsHtml) return undefined;
  const html = '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>YUGYM 有肌訓練</title><style>'
    + 'body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;'
    + 'background:#F2EFE6;color:#2b2722;font-family:-apple-system,"PingFang TC","Noto Sans TC",sans-serif;}'
    + '.b{text-align:center;padding:32px 24px;max-width:320px;}'
    + 'h1{font-size:19px;margin:0 0 10px;color:#003d32;}'
    + 'p{font-size:14px;line-height:1.9;color:#6b635a;margin:0 0 22px;}'
    + 'button{font:inherit;font-size:16px;font-weight:700;color:#fff;background:#003d32;'
    + 'border:0;border-radius:12px;padding:14px 32px;cursor:pointer;}'
    + '</style></head><body><div class="b">'
    + '<h1>網路好像不太穩</h1>'
    + '<p>頁面沒有載入完整。<br>換到訊號好一點的地方，再按下面重新載入。</p>'
    + '<button onclick="location.reload()">重新載入</button>'
    + '</div></body></html>';
  return new Response(html, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
