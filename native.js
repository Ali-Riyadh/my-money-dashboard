// Extra abilities inside the Android app: a private second copy, automatic backup files, and the phone's own save window.
// In a browser `native` is null and nothing here runs.
const A = window.AndroidApp, waiting = {}; let n = 0;
window.nativeDone = (id, ok) => { const f = waiting[id]; delete waiting[id]; if (f) f(ok); };
export const native = A ? {
  readCopy: () => A.readCopy() || null,
  keepCopy: text => A.keepCopy(text),
  autoBackup: (name, text) => A.autoBackup(name, text), // returns '' or the reason it failed
  saveFile: (name, type, text) => new Promise(done => { waiting[++n] = done; A.saveFile(n, name, type, text); }),
  bars: dark => A.setBars(dark)
} : null;
