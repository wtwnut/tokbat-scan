/* =====================================================================
 * sw.js — ให้หน้าลงเวลาเปิดได้ตอนไม่มีสัญญาณ (r33, 6/12/2569 ผู้ใช้สั่ง)
 * วางไว้ข้าง index.html (new-customer.mjs publish ส่งขึ้นทั้ง scan.tokbat.app และลิงก์ GitHub ของบริษัทเรา)
 *   - ไฟล์ของหน้าเว็บเอง (index.html, customers.js): ดึงจากเน็ตก่อนเสมอ (ได้รุ่นใหม่ทันที)
 *     ถ้าไม่มีสัญญาณ / ช้าเกิน SLOW_MS ใช้ฉบับที่จำไว้ • ตัด ?c= ?t= ออกตอนจำ (หน้าเดียวกันทุกบริษัท)
 *   - ไลบรารีจดจำใบหน้าและฟอนต์จาก CDN (ระบุรุ่นตายตัวในลิงก์): ใช้ฉบับที่จำไว้ก่อน ไม่มีค่อยดึงจากเน็ต
 *   - ไม่แตะคำขอไปเซิร์ฟเวอร์ (Apps Script) และคำขอที่ไม่ใช่ GET เลย
 * ===================================================================*/
const SHELL = 'faceatt-shell-v1';
const LIB = 'faceatt-lib-v1';
const LIB_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const SLOW_MS = 5000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL)
    .then((c) => Promise.all(['./', 'customers.js'].map((u) =>
      fetch(new Request(u, { cache: 'reload' })).then((r) => (r.ok ? c.put(shellKey(new URL(u, self.registration.scope)), r) : null))
        .catch(() => null))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => /^faceatt-/.test(k) && k !== SHELL && k !== LIB).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith('/sw.js')) return;
    e.respondWith(networkFirst(req, url));
  } else if (LIB_HOSTS.indexOf(url.hostname) >= 0) {
    e.respondWith(cacheFirst(req));
  }
});

/** ชื่อที่ใช้จำไฟล์ของหน้าเว็บ: ตัด ?… และ #… ออก • index.html = หน้าหลักของโฟลเดอร์ */
function shellKey(url) {
  const u = new URL(url.href);
  u.search = ''; u.hash = '';
  if (u.pathname.endsWith('/index.html')) u.pathname = u.pathname.slice(0, -'index.html'.length);
  return u.href;
}

async function networkFirst(req, url) {
  const cache = await caches.open(SHELL);
  const key = shellKey(url);
  const net = fetch(req).then((res) => {
    if (res && res.ok) cache.put(key, res.clone()).catch(() => { });
    return res;
  });
  const saved = await cache.match(key);
  if (!saved) return net;
  // มีฉบับที่จำไว้: รอเน็ตไม่เกิน SLOW_MS (สัญญาณอ่อนที่ไซต์งาน) แล้วใช้ฉบับที่จำไว้ — เน็ตมาทีหลังก็ยังจำรุ่นใหม่ไว้ให้รอบหน้า
  return Promise.race([
    net.catch(() => saved),
    new Promise((resolve) => setTimeout(() => resolve(saved), SLOW_MS)),
  ]);
}

async function cacheFirst(req) {
  const cache = await caches.open(LIB);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => { });
  return res;
}
