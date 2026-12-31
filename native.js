// Extra abilities inside the Android app: a private second copy, automatic backup files, and the phone's own save window.
// In a browser `native` is null and nothing here runs.
const A = window.AndroidApp, waiting = {}; let n = 0;
window.nativeDone = (id, result) => { const f = waiting[id]; delete waiting[id]; if (f) f(result); };
export const native = A ? {
  readCopy: () => A.readCopy() || null,
  keepCopy: text => A.keepCopy(text),
  autoBackup: (name, text) => A.autoBackup(name, text), // returns '' or the reason it failed
  saveFile: (name, type, text) => new Promise(done => { waiting[++n] = done; A.saveFile(n, name, type, text); }),
  // Fingerprint or face. bio: 'ok', 'none' (nothing saved on the phone yet) or 'no'. askBio: 'ok', 'cancel' (the person), 'gone' (the phone closed it) or 'wait' (too many tries)
  bio: () => A.bioState ? A.bioState() : 'no',
  askBio: title => new Promise(done => { waiting[++n] = done; A.askBio(n, title); }),
  bars: dark => A.setBars(dark)
} : null;
