// Extra abilities inside the Android app: a private second copy, automatic backup files, and the phone's own save window.
// In a browser `native` is null and nothing here runs.
const A = window.AndroidApp, waiting = {}; let n = 0;
// When the app itself opens the phone's file or scan window, leaving for that window must not lock the app
export const trip = { at: 0 };
window.nativeDone = (id, result) => { const f = waiting[id]; delete waiting[id]; if (f) f(result); };
export const native = A ? {
  readCopy: () => A.readCopy() || null,
  keepCopy: text => A.keepCopy(text),
  autoBackup: (name, text) => A.autoBackup(name, text), // returns '' or the reason it failed
  saveFile: (name, type, text) => new Promise(done => { trip.at = Date.now(); waiting[++n] = done; A.saveFile(n, name, type, text); }),
  // Fingerprint or face. bio: 'ok', 'none' (nothing saved on the phone yet) or 'no'. askBio: 'ok', 'cancel' (the person), 'gone' (the phone closed it) or 'wait' (too many tries)
  bio: () => A.bioState ? A.bioState() : 'no',
  askBio: (title, no) => new Promise(done => { waiting[++n] = done; A.askBio(n, title, no); }),
  hidePreview: on => A.hidePreview && A.hidePreview(on), // no picture of the app in the recent-apps view
  lang: l => A.setLang && A.setLang(l), // the phone's own calendar window follows the app's language
  leave: () => A.leave(),
  // Bank alerts: kept by the Android side from the chosen apps only, until they are checked here
  alertInfo: () => A.alertInfo ? JSON.parse(A.alertInfo()) : null, // {allowed, apps: [{p, l}]}
  appList: () => JSON.parse(A.appList()), setAlertApps: list => A.setAlertApps(JSON.stringify(list)),
  alerts: () => { try { return JSON.parse(A.alerts()); } catch (e) { return []; } }, dropAlerts: ids => A.dropAlerts && A.dropAlerts(JSON.stringify(ids)), returnAlerts: list => A.returnAlerts(JSON.stringify(list)),
  askAlerts: () => A.askAlerts(), appInfo: () => A.appInfo(),
  bars: dark => A.setBars(dark)
} : null;
