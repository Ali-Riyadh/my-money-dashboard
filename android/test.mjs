// Runs the built app on an emulator and checks that data survives everything it should. Usage: node test.mjs out-folder
import { execFileSync } from 'child_process'; import fs from 'fs';
const OUT = process.argv[2], PKG = 'io.github.aliriyadh.mymoney', AUTO = '/sdcard/Documents/Purselight', res = []; let ws, id = 0; const died = [];
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1e8 }), sh = c => { try { return adb('shell', c); } catch (e) { return (e.stdout || '') + (e.stderr || ''); } }, sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (c, m) => { res.push((c ? 'ok   ' : 'FAIL ') + m); console.log(res.at(-1)); };
const shot = n => fs.writeFileSync(`${OUT}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }));
async function start() {
  const how = sh(`am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${PKG}/.MainActivity`), t0 = Date.now(); let last = '';
  for (let i = 0; i < 40; i++) { await sleep(1500); const pid = sh(`pidof ${PKG}`).trim(); if (!pid) { last = 'not running'; if (i === 5 || i === 15) { died.push(sh(`dumpsys activity exit-info ${PKG}`).split('ApplicationExitInfo #').slice(0, 3).join('#')); fs.writeFileSync(`${OUT}/died-${died.length}.txt`, sh('logcat -d -b main,system,events,crash') ); sh(`am start -W -n ${PKG}/.MainActivity`); } continue; }
    try { adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`); const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(x => x.url.includes('appassets')); if (!t) { last = 'no page'; continue; }
      ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; }); await sleep(500); if (await js("!!document.querySelector('main').innerText || !document.getElementById('lock').hidden")) return Date.now() - t0; last = 'page is blank'; } catch (e) { last = String(e.cause || e); } }
  throw new Error(`the app did not start (${last})\n${how}\n${top()}\npid ${sh(`pidof ${PKG}`)}`);
}
const js = e => new Promise((a, b) => { const n = ++id, t = setTimeout(() => b(new Error('no answer: ' + e)), 20000), f = m => { const d = JSON.parse(m.data); if (d.id !== n) return; clearTimeout(t); ws.removeEventListener('message', f); d.result.exceptionDetails ? b(new Error(JSON.stringify(d.result.exceptionDetails).slice(0, 400))) : a(d.result.result.value); }; ws.addEventListener('message', f); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true, userGesture: true } })); });
const click = async s => { await js(`document.querySelector(${JSON.stringify(s)}).click()`); await sleep(700); }, text = () => js("document.querySelector('main').innerText"), tab = v => click(`[data-act=tab][data-v=${v}]`);
const stop = async () => { try { ws.close(); } catch (e) {} sh(`am force-stop ${PKG}`); await sleep(1000); }, top = () => sh('dumpsys activity activities | grep -E "topResumedActivity|ResumedActivity"');
const load = async o => { await js(`(()=>{const d=new DataTransfer();d.items.add(new File([${JSON.stringify(JSON.stringify(o))}],'b.json'));const f=document.getElementById('file');f.files=d.files;f.dispatchEvent(new Event('change'))})()`); await sleep(1200); };
const autoFile = () => { const f = sh(`ls -tr "${AUTO}"`).trim().split('\n').filter(x => x.includes('auto')); try { return { n: f.length, d: JSON.parse(sh(`cat "${AUTO}/${f.at(-1)}"`)) }; } catch (e) { return { n: f.length, d: { tx: [] }, e: String(e) }; } };
// Fingerprint: saves one on the test phone the way a person would, then opens the app with it
const ui = () => { sh('uiautomator dump /sdcard/u.xml'); return sh('cat /sdcard/u.xml'); }, finger = n => adb('emu', 'finger', 'touch', String(n));
const press = (x, re) => { for (const m of x.matchAll(/<node [^>]*>/g)) { const t = (m[0].match(/ text="([^"]*)"/) || [])[1], b = m[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); if (t && re.test(t.trim()) && b) { sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); return t; } } return ''; };
let missed = 0; const shows = async re => { for (let i = 0; i < 8; i++) { if (re.test(ui())) return true; await sleep(800); } const n = 'missed-' + ++missed; shot(n); fs.writeFileSync(`${OUT}/${n}.xml`, `${re}\n${ui()}`); return false; };
const lockOpen = () => js("!document.getElementById('lock').hidden"), set = (i, v) => js(`document.getElementById('${i}').value='${v}'`);
async function fingerprint(B2) {
  await tab('settings'); ok((await text()).includes('After you set a PIN'), 'settings mention fingerprint');
  const newPin = async () => { await click('[data-act=pinon]'); await set('n1', '482915'); await set('n2', '482915'); await click('dialog .pri'); await sleep(4000); await click('dialog .pri'); };
  await newPin(); ok((await text()).includes('in the phone settings first') && !(await js("!!document.querySelector('[data-act=bioon]')")), 'with no fingerprint saved it says so');
  sh('locksettings set-pin 1111'); sh('am start -a android.settings.FINGERPRINT_ENROLL'); await sleep(4000); let log = '';
  for (let i = 0; i < 45; i++) {
    const x = ui(); log = x; if (/Fingerprint added|added successfully/i.test(x)) { press(x, /^done$/i); break; }
    if (/re-enter your pin|enter your( device)? pin|confirm your pin|password="true"/i.test(x) && !/fingerprint sensor/i.test(x)) { sh('input text 1111'); sh('input keyevent 66'); await sleep(2500); continue; }
    if (press(x, /^(more|i agree|agree|next|start|continue)$/i)) { await sleep(1500); continue; }
    finger(1); await sleep(900);
  }
  if (!/added/i.test(log)) { shot('9-enroll'); fs.writeFileSync(`${OUT}/enroll.xml`, log); }
  sh('input keyevent 3'); await sleep(1500); await stop(); await start(); ok(await lockOpen(), 'PIN screen shown before fingerprint is on');
  await set('pin', '482915'); await click('#lock .pri'); await sleep(4000); ok((await text()).includes(B2), 'PIN opens the app'); await tab('settings');
  await click('[data-act=bioon]'); await set('n1', '111222'); await click('dialog .pri'); await sleep(4000); ok((await js("document.getElementById('dlg').innerText")).includes('not right'), 'turning it on needs the PIN');
  await set('n1', '482915'); await click('dialog .pri'); await sleep(3000); ok(await shows(/Turn on for Purselight/), 'the phone asks for the fingerprint'); shot('9-turn-on'); finger(1); await sleep(3000); ok((await text()).includes('Turn off fingerprint'), 'fingerprint turned on'); shot('9-settings');
  await stop(); await start(); ok(await lockOpen() && !(await text()), 'locked at start, no amounts on the page'); ok(await shows(/Open Purselight/), 'fingerprint window opens by itself'); shot('9-lock'); finger(2); await sleep(1500); ok(await lockOpen(), 'a different finger does not open it'); finger(1); await sleep(3000); ok(!(await lockOpen()) && (await text()).includes(B2), 'the saved finger opens it');
  await stop(); await start(); await shows(/Use PIN/); press(ui(), /^use pin$/i); await sleep(1500); ok(await lockOpen() && !/Open Purselight/.test(ui()), 'Use PIN closes the window'); await set('pin', '482915'); await click('#lock .pri'); await sleep(4000); ok((await text()).includes(B2), 'the PIN still opens it');
  ok(await js("JSON.parse(localStorage.getItem('iqd-money-dashboard-v1-lock')).after === 0"), 'a new PIN locks right away');
  const back = async (what, wait = 700) => { await sleep(wait); sh(`am start -n ${PKG}/.MainActivity`); await sleep(2500); ok(await lockOpen() && !(await text()) && await shows(/Open Purselight/), `${what}: locked, asks for the fingerprint`); finger(1); await sleep(3000); ok(!(await lockOpen()) && (await text()).length > 50, `${what}: the finger opens it, and it stays open`); };
  sh('input keyevent 3'); await back('home button');
  await tab('home'); sh('input keyevent 4'); await sleep(1200); await click('dialog .pri'); await sleep(1500); ok(!top().includes(PKG), 'back button, Yes: leaves the app'); await back('back button');
  await click('[data-act=add]'); await js("document.getElementById('tNote').value='half typed'"); sh('input keyevent 223'); await sleep(2500); ok(await lockOpen(), 'screen off: locked at once');
  sh('input keyevent 224'); await sleep(1200); sh('wm dismiss-keyguard'); await sleep(1500); sh('input text 1111'); sh('input keyevent 66'); await back('screen off', 2500);
  ok(await js("document.getElementById('dlg').open && document.getElementById('tNote').value === 'half typed'"), 'a half typed entry is still there'); await click('[data-act=close]');
  sh('input keyevent 187'); await sleep(2500); shot('9-recents'); sh('input keyevent 3'); await back('recent apps');
  sh('input keyevent 3'); await sleep(1500); sh(`am start -n ${PKG}/.MainActivity`); await sleep(2500); await shows(/Open Purselight/); sh('input keyevent 3'); await back('left during the scan');
  await tab('settings'); await click('[data-act=import]'); await sleep(3500); ok(!(await lockOpen()), 'choosing a backup file does not lock'); sh('input keyevent 4'); await sleep(2500); ok(top().includes(PKG) && !(await lockOpen()), 'and coming back from it stays open');
  adb('install', '-r', `${OUT}/app-debug.apk`); await start(); ok(await shows(/Open Purselight/), 'fingerprint stays on after updating'); finger(1); await sleep(3000); ok((await text()).includes(B2), 'data there after updating with the lock on');
  await stop(); sh('locksettings clear --old 1111'); await sleep(2000); await start(); ok(await lockOpen() && !(await js("!!document.querySelector('.bio')")), 'fingerprint removed from the phone: PIN only'); await set('pin', '482915'); await click('#lock .pri'); await sleep(4000); ok((await text()).includes(B2), 'and the PIN opens it');
}
const now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
const data = { v: 2, start: 25010128, salary: 1299090, budget: 300000, tx: [{ id: 1001, date: day, type: 'inc', amount: 1299090, note: 'راتب', salary: true }, { id: 1002, date: day, type: 'exp', amount: 25000, note: 'Food', cat: 'food' }] }, BAL = '26,284,218';
let had = 0;
try {
  sh('settings put global hide_error_dialogs 1'); sh('logcat -G 16M'); // the test phone's own "not responding" popups would swallow taps; freezes of this app are checked at the end
  await sleep(150000); // a new emulator restarts Google services in its first minutes, which closes apps that use them
  adb('install', `${OUT}/previous-debug.apk`); await start(); await load(data); await click('dialog .pri'); await sleep(2500); ok((await text()).includes(BAL) && (await js("document.querySelector('h1').innerText")) === 'Purselight', 'previous version has data'); await stop();
  adb('install', '-r', `${OUT}/app-debug.apk`); await start(); ok((await js("document.querySelector('h1').innerText")) === 'Purselight' && (await text()).includes(BAL), 'updating over it keeps the data'); ok(/versionCode=6 .*targetSdk=36/.test(sh(`dumpsys package ${PKG}`)), 'version 4.2.2 for Android 16'); await stop(); adb('uninstall', PKG);
  had = autoFile().n; adb('install', '-r', `${OUT}/app-debug.apk`);
  ok(!/INTERNET/.test(sh(`dumpsys package ${PKG}`)), 'no internet permission');
  await start(); ok((await text()).includes('Start with what you have'), 'opens empty'); ok((await js("document.getElementById('status').innerText")).includes('Saved on this phone'), 'database works'); shot('1-first');
  await load(data); ok((await js("document.getElementById('dlg').innerText")).includes(BAL), 'backup preview'); await click('dialog .pri'); await sleep(1500); ok((await text()).includes(BAL), 'backup imported'); shot('2-home');
  await click('[data-act=add]'); await click('[data-act=note][data-v="5000"]'); shot('3-add'); await click('dialog .pri'); await sleep(2500); const B2 = '26,279,218'; ok((await text()).includes(B2), 'entry added');
  await click('#cur'); await js("(()=>{const e=document.getElementById('rRate');e.value='150000';e.dispatchEvent(new Event('input',{bubbles:true}))})()"); await click('dialog .pri'); await sleep(800); ok((await text()).includes('$17,519.48'), 'dollar view'); shot('2b-dollar');
  await click('#cur'); ok((await text()).includes(B2), 'back to dinars'); await js("document.querySelector('.donut').scrollIntoView({block:'center'})"); await sleep(4500); shot('2c-donut'); await tab('analytics'); await js("document.querySelector('.cal').scrollIntoView({block:'center'})"); await sleep(600); shot('2d-analytics'); await tab('home');
  const inner = await js('innerHeight'), dpr = await js('devicePixelRatio'), px = +sh('wm size').match(/x(\d+)/)[1]; ok(inner * dpr < px - 60, `page stays clear of the phone bars (${Math.round(inner * dpr)} of ${px})`);
  sh('settings put secure show_ime_with_hard_keyboard 1'); await click('[data-act=add]'); await js("document.getElementById('tNote').scrollIntoView({block:'center'})"); await sleep(600);
  { const [x, y] = await js("(()=>{const r=document.getElementById('tNote').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"), topBar = +((sh('dumpsys window displays').match(/statusBars[^\n]*?frame=\[0,0\]\[\d+,(\d+)\]/) || [])[1] || 100); sh(`input tap ${Math.round(x * dpr)} ${Math.round(y * dpr + topBar)}`); await sleep(3500); }
  const typed = await js('innerHeight'), low = await js("document.activeElement.id+' '+Math.round(document.activeElement.getBoundingClientRect().bottom)"); ok(typed < inner - 100 && low.startsWith('tNote') && +low.split(' ')[1] <= typed, `keyboard does not cover the box (${typed} of ${inner}, ${low})`); shot('2e-keyboard');
  sh('input keyevent 4'); await sleep(1200); await js("document.getElementById('dlg').open&&document.querySelector('[data-act=close]').click()"); await sleep(500);
  let a = autoFile(); ok(a.d.tx.length === 3 && a.n === had + 1, `automatic backup in Documents (${had} before, ${a.n} now, ${a.d.tx.length} entries) ${a.e || ''}`); ok(a.d.tx.some(t => t.note === 'راتب'), 'Arabic text kept in the backup');
  await tab('settings'); await sleep(800); await js('scrollTo(0,700)'); await sleep(500); shot('4-settings'); ok(!(await text()).includes('Did not work') && (await text()).includes('Automatic backup'), 'settings show the backup');
  await tab('plan'); sh('input keyevent 4'); await sleep(1200); ok((await text()).includes(B2), 'back button returns Home'); await click('[data-act=add]'); sh('input keyevent 4'); await sleep(1200); ok(!(await js("document.getElementById('dlg').open")), 'back button closes a sheet');
  const asks = () => js("document.getElementById('dlg').open && document.getElementById('dlg').innerText.includes('Close Purselight?')");
  sh('input keyevent 4'); await sleep(1500); ok(top().includes(PKG) && await asks(), 'back on Home asks first'); shot('2f-close'); await click('[data-act=close]'); await sleep(600); ok(top().includes(PKG) && !(await asks()), 'No: stays open');
  sh('input keyevent 4'); await sleep(1200); sh('input keyevent 4'); await sleep(1200); ok(top().includes(PKG) && !(await asks()), 'back again counts as No');
  sh('input keyevent 4'); await sleep(1200); await click('dialog .pri'); await sleep(1500); ok(!top().includes(PKG), 'Yes: leaves the app'); sh(`am start -n ${PKG}/.MainActivity`); await sleep(2000); ok((await text()).includes(B2) && !(await asks()), 'opens again without the message'); await stop(); await start(); ok((await text()).includes(B2), 'data there after closing the app');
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
  a = autoFile(); ok(a.d.tx.length === 3 && a.n === had + 2, 'new install makes its own backup and leaves the old one');
  adb('reboot'); await sleep(20000); adb('wait-for-device'); for (let i = 0; i < 60 && sh('getprop sys.boot_completed').trim() !== '1'; i++) await sleep(3000); await sleep(15000); await start(); ok((await text()).includes(B2), 'data there after restarting the phone');
  await fingerprint(B2);
  await stop(); adb('uninstall', PKG); adb('install', `${OUT}/app-release-test.apk`); sh('logcat -c'); adb('shell', `am start -W -n ${PKG}/.MainActivity`); await sleep(9000); shot('7-release'); ok(top().includes(PKG) && !/FATAL EXCEPTION/.test(adb('logcat', '-d')), 'release version starts'); ok(!/DEBUGGABLE/.test(sh(`dumpsys package ${PKG}`)), 'release version has debugging off');
  adb('uninstall', PKG); adb('install', `${OUT}/app-bundle-test.apk`); sh('logcat -c'); adb('shell', `am start -W -n ${PKG}/.MainActivity`); await sleep(9000); shot('8-from-bundle'); ok(top().includes(PKG) && !/FATAL EXCEPTION/.test(adb('logcat', '-d')), 'Google Play file installs and starts');
} catch (e) { ok(false, 'stopped: ' + (e.stack || e) + '\n' + sh(`dumpsys activity exit-info ${PKG}`).split('ApplicationExitInfo #').slice(0, 3).join('#') + top()); try { shot('error'); } catch (x) {} fs.writeFileSync(`${OUT}/logcat.txt`, sh('logcat -d -t 9000')); }
ok(died.every(d => /DEPENDENCY DIED/.test(d)), `the app never crashed (closed ${died.length} times by Android restarting Google services) ${died.filter(d => !/DEPENDENCY DIED/.test(d)).join('\n')}`);
{ const l = adb('logcat', '-d', '-b', 'events,system,main'); ok(!new RegExp(`(ANR in|am_anr.*) ?${PKG}`).test(l), 'the app never froze'); }
const bad = res.filter(r => r.startsWith('FAIL')).length; res.push(`${res.length} checks, ${bad} failed`); fs.writeFileSync(`${OUT}/results.txt`, res.join('\n') + '\n'); console.log(res.at(-1)); process.exit(0);
