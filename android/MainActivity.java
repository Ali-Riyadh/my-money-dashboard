package io.github.aliriyadh.mymoney;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.content.pm.ApplicationInfo;
import android.database.Cursor;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.provider.MediaStore;
import android.util.AtomicFile;
import android.graphics.Insets;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.util.Locale;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.provider.Settings;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Shows the dashboard from files inside the app and gives it safe places to keep data. It has no internet permission. */
public class MainActivity extends Activity {
  // An address that never exists on the internet (reserved by Google for this use). Never change it: the saved data belongs to it.
  private static final String HOST = "appassets.androidplatform.net";
  private static final String FOLDER = "Documents/Purselight/", AUTO = "purselight-auto-";
  private static final int PICK = 1, SAVE = 2, KEEP = 30;
  private WebView web;
  private FrameLayout frame;
  private View cover; // hides the amounts while the recent-apps view is open, if the PIN is on
  private volatile boolean hide;
  private View strip; // fills the space behind the phone's navigation bar
  private ValueCallback<Uri[]> picked;
  private String saveText;
  private int saveId;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    web.setBackgroundColor(0xFF0F1517);
    web.addJavascriptInterface(new Bridge(), "AndroidApp");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (picked != null) picked.onReceiveValue(null);
        picked = cb;
        try {
          startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK);
        } catch (RuntimeException e) { picked = null; return false; }
        return true;
      }
    });
    frame = new FrameLayout(this);
    strip = new View(this);
    frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
    frame.addView(strip, new FrameLayout.LayoutParams(-1, 0, Gravity.BOTTOM));
    cover = new View(this);
    cover.setVisibility(View.GONE);
    frame.addView(cover, new FrameLayout.LayoutParams(-1, -1));
    paint(true);
    setContentView(frame);
    if (Build.VERSION.SDK_INT >= 30) {
      // Newer Android draws apps behind the bars. Keep the page clear of the bars, the camera cut-out and the keyboard.
      getWindow().setDecorFitsSystemWindows(false);
      frame.setOnApplyWindowInsetsListener((v, all) -> {
        Insets bars = all.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()), keys = all.getInsets(WindowInsets.Type.ime());
        FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) web.getLayoutParams(), q = (FrameLayout.LayoutParams) strip.getLayoutParams();
        p.setMargins(bars.left, bars.top, bars.right, Math.max(bars.bottom, keys.bottom));
        q.height = bars.bottom;
        web.setLayoutParams(p);
        strip.setLayoutParams(q);
        return WindowInsets.CONSUMED;
      });
    }
    web.loadUrl("https://" + HOST + "/index.html");
  }

  private void paint(boolean dark) {
    int page = dark ? 0xFF0F1517 : 0xFFEEF2F3, card = dark ? 0xFF182023 : 0xFFFFFFFF;
    getWindow().setStatusBarColor(page);
    getWindow().setNavigationBarColor(card);
    web.setBackgroundColor(page);
    frame.setBackgroundColor(page);
    strip.setBackgroundColor(card);
    cover.setBackgroundColor(page);
  }

  private WebResourceResponse serve(Uri u) {
    String path = u.getPath() == null ? "" : u.getPath().substring(Math.min(1, u.getPath().length()));
    if (path.isEmpty()) path = "index.html";
    if (HOST.equals(u.getHost()) && path.matches("[\\w.-]+")) {
      try { return new WebResourceResponse(type(path), path.endsWith(".png") ? null : "utf-8", getAssets().open(path)); } catch (IOException e) { /* not one of our files */ }
    }
    return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
  }
  private static String type(String p) {
    return p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".html") ? "text/html" : p.endsWith(".png") ? "image/png" : "application/json";
  }

  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  /* The phone's own windows opened by the app (calendar) use the language chosen in the app, not the phone's */
  private static Configuration speak(Context c, Configuration now) {
    Configuration f = new Configuration(now);
    if ("ar".equals(c.getSharedPreferences("app", MODE_PRIVATE).getString("lang", ""))) { Locale l = Locale.forLanguageTag("ar-IQ-u-nu-latn"); Locale.setDefault(l); f.setLocale(l); }
    return f;
  }
  @Override protected void attachBaseContext(Context c) { super.attachBaseContext(c.createConfigurationContext(speak(c, c.getResources().getConfiguration()))); }
  @Override protected void onStart() { super.onStart(); Alerts.changed = () -> runOnUiThread(() -> web.evaluateJavascript("window.alertsChanged && alertsChanged()", null)); }
  @Override protected void onStop() { super.onStop(); Alerts.changed = null; web.evaluateJavascript("window.appStopped && appStopped()", null); }
  // The recent-apps view keeps drawing the app while another screen is in charge. Side by side with another app it stays readable.
  @Override public void onTopResumedActivityChanged(boolean top) { super.onTopResumedActivityChanged(top); cover.setVisibility(!top && hide && !isInMultiWindowMode() ? View.VISIBLE : View.GONE); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
  @Override public void onBackPressed() {
    web.evaluateJavascript("!!(window.appBack && window.appBack())", handled -> { if (!"true".equals(handled)) moveTaskToBack(true); });
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
    if (code == PICK && picked != null) {
      picked.onReceiveValue(uri == null ? null : new Uri[] { uri });
      picked = null;
    } else if (code == SAVE && saveText != null) {
      boolean ok = false;
      if (uri != null) try { write(uri, saveText); ok = true; } catch (Exception e) { /* reported as not saved */ }
      saveText = null;
      web.evaluateJavascript("nativeDone(" + saveId + "," + ok + ")", null);
    }
  }

  private void write(Uri uri, String text) throws IOException {
    try (OutputStream o = getContentResolver().openOutputStream(uri, "wt")) {
      if (o == null) throw new IOException("cannot open");
      o.write(text.getBytes(StandardCharsets.UTF_8));
    }
  }

  /** What the page may ask for. Only the app's own files are ever loaded, so nothing else can call these. */
  private class Bridge {
    private AtomicFile copy() { return new AtomicFile(new File(getFilesDir(), "money.json")); }

    @JavascriptInterface public synchronized boolean keepCopy(String text) {
      AtomicFile f = copy();
      FileOutputStream o = null;
      try { o = f.startWrite(); o.write(text.getBytes(StandardCharsets.UTF_8)); f.finishWrite(o); return true; }
      catch (IOException e) { if (o != null) f.failWrite(o); return false; }
    }
    @JavascriptInterface public synchronized String readCopy() {
      try { return new String(copy().readFully(), StandardCharsets.UTF_8); } catch (IOException e) { return ""; }
    }

    /** One file per day in Documents. The newest 30 made by this install are kept. */
    @JavascriptInterface public synchronized String autoBackup(String name, String text) {
      if (!name.matches("purselight-auto-\\d{4}-\\d\\d-\\d\\d\\.json")) return "bad name";
      try {
        ContentResolver c = getContentResolver();
        Uri files = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), today = null;
        List<Uri> mine = new ArrayList<>();
        String day = name.substring(0, name.length() - 5);
        try (Cursor q = c.query(files, new String[] { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME },
            MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ? AND " + MediaStore.MediaColumns.OWNER_PACKAGE_NAME + "=?",
            new String[] { FOLDER, AUTO + "%", getPackageName() }, MediaStore.MediaColumns.DISPLAY_NAME + " DESC")) {
          while (q != null && q.moveToNext()) {
            Uri u = ContentUris.withAppendedId(files, q.getLong(0));
            mine.add(u);
            if (today == null && q.getString(1).startsWith(day)) today = u;
          }
        }
        if (today != null) try { write(today, text); return ""; } catch (Exception e) { /* deleted by hand: make a new one */ }
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, FOLDER);
        Uri u = c.insert(files, v);
        if (u == null) return "no file";
        write(u, text);
        for (int i = KEEP - 1; i < mine.size(); i++) c.delete(mine.get(i), null, null);
        return "";
      } catch (Exception e) { return e.getClass().getSimpleName(); }
    }

    /** Opens the phone's own "save as" window. */
    @JavascriptInterface public void saveFile(int id, String name, String type, String text) {
      runOnUiThread(() -> {
        saveId = id; saveText = text;
        try {
          startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE);
        } catch (RuntimeException e) { saveText = null; web.evaluateJavascript("nativeDone(" + id + ",false)", null); }
      });
    }

    /** With the PIN on, the recent-apps view shows no picture of the amounts (Android 13 and newer). Screenshots still work. */
    @JavascriptInterface public void hidePreview(boolean on) { hide = on; if (Build.VERSION.SDK_INT >= 33) runOnUiThread(() -> setRecentsScreenshotEnabled(!on)); }
    /** Can the phone check a fingerprint, face or eye for apps? "none" means it can, but the person has not saved one yet. */
    @JavascriptInterface public String bioState() {
      BiometricManager m = getSystemService(BiometricManager.class);
      int r = m == null ? BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE : Build.VERSION.SDK_INT >= 30 ? m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) : m.canAuthenticate();
      return r == BiometricManager.BIOMETRIC_SUCCESS ? "ok" : r == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ? "none" : "no";
    }
    /** Shows the phone's own window. The app only learns whether it matched. */
    @JavascriptInterface public void askBio(int id, String title, String no) {
      runOnUiThread(() -> {
        try {
          BiometricPrompt.Builder b = new BiometricPrompt.Builder(MainActivity.this).setTitle(title).setConfirmationRequired(false)
              .setNegativeButton(no, getMainExecutor(), (d, w) -> bioDone(id, "cancel"));
          if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK);
          b.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { bioDone(id, "ok"); }
            @Override public void onAuthenticationError(int code, CharSequence why) {
              bioDone(id, code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED ? "gone" : code == BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT || code == BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT_PERMANENT ? "wait" : "cancel");
            }
          });
        } catch (RuntimeException e) { bioDone(id, "cancel"); }
      });
    }
    private void bioDone(int id, String result) { web.evaluateJavascript("nativeDone(" + id + ",'" + result + "')", null); }

    @JavascriptInterface @SuppressWarnings("deprecation") public void setLang(String lang) {
      if (lang.equals(getSharedPreferences("app", MODE_PRIVATE).getString("lang", "en"))) return;
      getSharedPreferences("app", MODE_PRIVATE).edit().putString("lang", lang).apply();
      runOnUiThread(() -> {
        Configuration phone = android.content.res.Resources.getSystem().getConfiguration();
        Locale.setDefault(phone.getLocales().get(0));
        getResources().updateConfiguration(speak(MainActivity.this, phone), getResources().getDisplayMetrics());
      });
    }
    /* Bank alerts, see Alerts.java */
    @JavascriptInterface public String alertInfo() throws JSONException {
      boolean ok = getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(new ComponentName(MainActivity.this, Alerts.class));
      return new JSONObject().put("allowed", ok).put("apps", Alerts.apps(MainActivity.this)).toString();
    }
    /** Apps with an icon on the phone, to choose the bank from. Only names, and only while choosing. */
    @JavascriptInterface public String appList() throws JSONException {
      JSONArray out = new JSONArray();
      java.util.Set<String> seen = new java.util.HashSet<>();
      PackageManager pm = getPackageManager();
      for (ResolveInfo i : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0))
        if (!i.activityInfo.packageName.equals(getPackageName()) && seen.add(i.activityInfo.packageName)) out.put(new JSONObject().put("p", i.activityInfo.packageName).put("l", String.valueOf(i.loadLabel(pm))));
      return out.toString();
    }
    @JavascriptInterface public void setAlertApps(String list) throws JSONException { getSharedPreferences("app", MODE_PRIVATE).edit().putString("banks", new JSONArray(list).toString()).apply(); }
    @JavascriptInterface public String alerts() { return Alerts.read(MainActivity.this).toString(); }
    @JavascriptInterface public void dropAlerts(String ids) throws JSONException { Alerts.drop(MainActivity.this, ids); }
    @JavascriptInterface public void returnAlerts(String list) throws JSONException { Alerts.putBack(MainActivity.this, list); }
    @JavascriptInterface public void askAlerts() {
      runOnUiThread(() -> {
        try {
          if (Build.VERSION.SDK_INT < 30) throw new RuntimeException();
          startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(MainActivity.this, Alerts.class).flattenToString()));
        } catch (RuntimeException e) { try { startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); } catch (RuntimeException none) { /* this phone has no such screen */ } }
      });
    }
    @JavascriptInterface public void appInfo() { runOnUiThread(() -> { try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (RuntimeException e) { /* no such screen */ } }); }
    @JavascriptInterface public void leave() { runOnUiThread(() -> moveTaskToBack(true)); }
    @JavascriptInterface public void setBars(boolean dark) {
      runOnUiThread(() -> {
        paint(dark);
        getWindow().getDecorView().setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
      });
    }
  }
}
