// Runs the built app on an emulator and checks that data survives everything it should. Usage: node test.mjs out-folder
import { execFileSync } from 'child_process'; import fs from 'fs';
const OUT = process.argv[2], PKG = 'io.github.aliriyadh.mymoney', AUTO = '/sdcard/Documents/My Money', res = []; let ws, id = 0; const died = [];
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1e8 }), sh = c => { try { return adb('shell', c); } catch (e) { return (e.stdout || '') + (e.stderr || ''); } }, sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (c, m) => { res.push((c ? 'ok   ' : 'FAIL ') + m); console.log(res.at(-1)); };
const shot = n => fs.writeFileSync(`${OUT}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }));
async function start() {
  const how = sh(`am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${PKG}/.MainActivity`), t0 = Date.now(); let last = '';
  for (let i = 0; i < 40; i++) { await sleep(1500); const pid = sh(`pidof ${PKG}`).trim(); if (!pid) { last = 'not running'; if (i === 5 || i === 15) { died.push(sh(`dumpsys activity exit-info ${PKG}`).split('ApplicationExitInfo #').slice(0, 3).join('#')); fs.writeFileSync(`${OUT}/died-${died.length}.txt`, sh('logcat -d -b main,system,events,crash') ); sh(`am start -W -n ${PKG}/.MainActivity`); } continue; }
    try { adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`); const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(x => x.url.includes('appassets')); if (!t) { last = 'no page'; continue; }
      ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; }); await sleep(500); if (await js("!!document.querySelector('main').innerText")) return Date.now() - t0; last = 'page is blank'; } catch (e) { last = String(e.cause || e); } }
  throw new Error(`the app did not start (${last})\n${how}\n${top()}\npid ${sh(`pidof ${PKG}`)}`);
}
const js = e => new Promise((a, b) => { const n = ++id, t = setTimeout(() => b(new Error('no answer: ' + e)), 20000), f = m => { const d = JSON.parse(m.data); if (d.id !== n) return; clearTimeout(t); ws.removeEventListener('message', f); d.result.exceptionDetails ? b(new Error(JSON.stringify(d.result.exceptionDetails).slice(0, 400))) : a(d.result.result.value); }; ws.addEventListener('message', f); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true, userGesture: true } })); });
const click = async s => { await js(`document.querySelector(${JSON.stringify(s)}).click()`); await sleep(700); }, text = () => js("document.querySelector('main').innerText"), tab = v => click(`[data-act=tab][data-v=${v}]`);
const stop = async () => { try { ws.close(); } catch (e) {} sh(`am force-stop ${PKG}`); await sleep(1000); }, top = () => sh('dumpsys activity activities | grep -E "topResumedActivity|ResumedActivity"');
const load = async o => { await js(`(()=>{const d=new DataTransfer();d.items.add(new File([${JSON.stringify(JSON.stringify(o))}],'b.json'));const f=document.getElementById('file');f.files=d.files;f.dispatchEvent(new Event('change'))})()`); await sleep(1200); };
const autoFile = () => { const f = sh(`ls "${AUTO}"`).trim().split('\n').filter(x => x.includes('auto')); try { return { n: f.length, d: JSON.parse(sh(`cat "${AUTO}/${f.at(-1)}"`)) }; } catch (e) { return { n: f.length, d: { tx: [] }, e: String(e) }; } };
const now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
const data = { v: 2, start: 25010128, salary: 1299090, budget: 300000, tx: [{ id: 1001, date: day, type: 'inc', amount: 1299090, note: 'راتب', salary: true }, { id: 1002, date: day, type: 'exp', amount: 25000, note: 'Food', cat: 'food' }] }, BAL = '26,284,218';
try {
  adb('install', '-r', `${OUT}/app-debug.apk`);
  ok(!/INTERNET/.test(sh(`dumpsys package ${PKG}`)), 'no internet permission');
  await start(); ok((await text()).includes('Start with what you have'), 'opens empty'); ok((await js("document.getElementById('status').innerText")).includes('Saved on this phone'), 'database works'); shot('1-first');
  await load(data); ok((await js("document.getElementById('dlg').innerText")).includes(BAL), 'backup preview'); await click('dialog .pri'); await sleep(1500); ok((await text()).includes(BAL), 'backup imported'); shot('2-home');
  await click('[data-act=add]'); await click('[data-act=note][data-v="5000"]'); shot('3-add'); await click('dialog .pri'); await sleep(2500); const B2 = '26,279,218'; ok((await text()).includes(B2), 'entry added');
  let a = autoFile(); ok(a.d.tx.length === 3 && a.n === 1, `automatic backup in Documents ${a.e || ''}`); ok(a.d.tx.some(t => t.note === 'راتب'), 'Arabic text kept in the backup');
  await tab('settings'); await sleep(800); await js('scrollTo(0,700)'); await sleep(500); shot('4-settings'); ok(!(await text()).includes('Did not work') && (await text()).includes('Automatic backup'), 'settings show the backup');
  await tab('plan'); sh('input keyevent 4'); await sleep(1200); ok((await text()).includes(B2), 'back button returns Home'); await click('[data-act=add]'); sh('input keyevent 4'); await sleep(1200); ok(!(await js("document.getElementById('dlg').open")), 'back button closes a sheet');
  sh('input keyevent 4'); await sleep(1500); ok(!top().includes(PKG), 'back on Home leaves the app'); await stop(); await start(); ok((await text()).includes(B2), 'data there after closing the app');
  ok(/Success/.test(sh('pm clear com.android.chrome')), 'Chrome data cleared'); await stop(); await start(); ok((await text()).includes(B2), 'data there after clearing Chrome');
  adb('install', '-r', `${OUT}/app-debug.apk`); await start(); ok((await text()).includes(B2), 'data there after updating the app');
  await js("new Promise(r=>{localStorage.clear();const q=indexedDB.deleteDatabase('my-money-dashboard');q.onsuccess=q.onblocked=()=>r(1)})"); await stop(); await start(); ok((await text()).includes(B2), 'recovers from the second private copy if its web storage is wiped');
  let slow = 0; for (let i = 0; i < 10; i++) { await stop(); slow = Math.max(slow, await start()); } ok((await text()).includes(B2), `opened and closed 10 times, slowest ${slow} ms with test overhead`);
  await tab('settings'); await click('[data-act=import]'); await sleep(2500); ok(/documentsui/i.test(top()), 'Import opens the phone file list'); shot('5-pick'); sh('input keyevent 4'); await sleep(1500); if (!top().includes(PKG)) { sh('input keyevent 4'); await sleep(1500); }
  await click('[data-act=export]'); await sleep(2500); ok(/documentsui/i.test(top()), 'Save backup opens the phone save window'); shot('6-save'); sh('input keyevent 4'); await sleep(1500); if (!top().includes(PKG)) { sh('input keyevent 4'); await sleep(1500); } ok((await text()).includes('No backup made yet'), 'cancelled save is not counted as a backup');
  ok(top().includes(PKG), 'app is in front again'); await stop(); await start(); ok((await text()).includes(B2), 'reopens after using the save window');
  await tab('settings'); sh('logcat -c'); await click('[data-act=erase]'); await click('dialog .pri'); await sleep(3000); ok((await text()).includes('Start with'), 'erase'); ok(autoFile().d.tx.length === 3, 'an empty dashboard does not overwrite the backup file');
  await stop(); await start(); ok((await text()).includes('Start with'), 'stays erased');
  await stop(); adb('uninstall', PKG); a = autoFile(); ok(a.d.tx.length === 3, 'backup file stays after uninstalling'); adb('install', `${OUT}/app-debug.apk`); await start(); await load(a.d); await click('dialog .pri'); await sleep(2500); ok((await text()).includes(B2), 'new install restored from that file');
  a = autoFile(); ok(a.d.tx.length === 3 && a.n === 2, 'new install makes its own backup and leaves the old one');
  adb('reboot'); await sleep(20000); adb('wait-for-device'); for (let i = 0; i < 60 && sh('getprop sys.boot_completed').trim() !== '1'; i++) await sleep(3000); await sleep(15000); await start(); ok((await text()).includes(B2), 'data there after restarting the phone');
  await stop(); adb('uninstall', PKG); adb('install', `${OUT}/app-release-test.apk`); sh('logcat -c'); adb('shell', `am start -W -n ${PKG}/.MainActivity`); await sleep(9000); shot('7-release'); ok(top().includes(PKG) && !/FATAL EXCEPTION/.test(adb('logcat', '-d')), 'release version starts'); ok(!sh('cat /proc/net/unix').includes('webview_devtools'), 'release version has debugging off');
} catch (e) { ok(false, 'stopped: ' + (e.stack || e)); try { shot('error'); } catch (x) {} fs.writeFileSync(`${OUT}/logcat.txt`, sh('logcat -d -t 9000')); }
ok(!died.length, `the app never closed by itself ${died.join('\n')}`);
const bad = res.filter(r => r.startsWith('FAIL')).length; res.push(`${res.length} checks, ${bad} failed`); fs.writeFileSync(`${OUT}/results.txt`, res.join('\n') + '\n'); console.log(res.at(-1)); process.exit(0);
