# Purselight 4.3

Private money dashboard in dinar and dollar. Plain HTML, CSS and JavaScript, no libraries, no build step. Your records are never in these files: they exist only in the browser on your phone.

## Files

| File | What it does |
|---|---|
| `index.html`, `app.css` | Page and styles |
| `main.js` | Taps, typing, navigation, start-up |
| `store.js` | Current data, saving, upgrade, rollback, restore points |
| `db.js` | IndexedDB, with localStorage and memory as fallbacks |
| `model.js` | Data structure, upgrade from older versions, checks |
| `finance.js`, `analytics.js` | All calculations |
| `screens.js`, `sheets.js`, `charts.js` | What you see |
| `currency.js` | Dinar and dollar: showing, converting, storing |
| `backup.js` | Backup and CSV files |
| `lock.js` | Optional PIN screen |
| `pwa.js`, `sw.js`, `manifest.webmanifest`, icons | Installing, offline use, updates |
| `native.js` | Used only inside the Android app |
| `android/` | The Android app around these files, built and tested by GitHub |
| `sample.js` | Made-up data for the sample view, never stored |

## Where data is kept

- Main copy: IndexedDB database `my-money-dashboard`.
- Safety copy: localStorage key `iqd-money-dashboard-v1`, the same key as before.
- The data from before the upgrade: localStorage key `iqd-money-dashboard-v1-before-v3`.
- Data belongs to one web address in one browser. Moving to a new address needs a backup file: save it in the old place, import it in the new one.

Clearing browsing data, uninstalling the browser, using another profile, or resetting the phone removes all of it. Keep backup files somewhere else.

## Publishing an update

1. Save a backup in the app.
2. Change the files, and raise `VERSION` in `sw.js`.
3. Upload them to the same address. The app shows "A new version is ready". Your data is not touched.

If you change the data structure, raise `VERSION` in `model.js` and extend `upgrade()` and `verify()`. Never change `KEY`.

## Trying it on a computer

`python3 -m http.server 8000` in this folder, then open http://localhost:8000. Opening `index.html` by double-click does not work; use the single file `money-dashboard.html` for that.
