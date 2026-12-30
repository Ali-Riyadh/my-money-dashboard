// Installing on the phone, working offline, and offering updates. Only runs when the app is opened from a web address.
export const pwa = { offline: false, canInstall: false, update: null };
let prompt = null, tell = () => {};
export const standalone = () => matchMedia('(display-mode: standalone)').matches;
export function start(onChange) {
  tell = onChange;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; pwa.canInstall = true; tell(); });
  addEventListener('appinstalled', () => { prompt = null; pwa.canInstall = false; tell(); });
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  let refreshing = false; const first = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (first && !pwa.update) return; if (!refreshing) { refreshing = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
    const ready = w => { pwa.update = w; tell(); };
    if (r.waiting && navigator.serviceWorker.controller) ready(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w); }); });
    navigator.serviceWorker.ready.then(() => { pwa.offline = true; tell(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}
export async function install() { if (!prompt) return; const p = prompt; prompt = null; pwa.canInstall = false; await p.prompt(); tell(); }
export const applyUpdate = () => pwa.update && pwa.update.postMessage('update');
