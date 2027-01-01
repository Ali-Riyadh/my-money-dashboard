package io.github.aliriyadh.mymoney;

import android.app.Notification;
import android.content.Context;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Keeps payment alerts until they are checked in the app. Runs only if the person allowed it in the phone's settings.
 * It keeps an alert only when all of these are true: it comes from an app the person chose, it names an amount with a
 * currency, and it does not look like a code or a password. Everything else is ignored at once. Nothing leaves the phone.
 */
public class Alerts extends NotificationListenerService {
  private static final int MOST = 100;
  private static final String NUMBER = "[0-9\u0660-\u0669][0-9\u0660-\u0669,.\u066b\u066c]*", CURRENCY = "(iqd|usd|\\$|dinars?|dollars?|\u062f\\.?\\s?\u0639|\u062f\u064a\u0646\u0627\u0631|\u062f\u0648\u0644\u0627\u0631)";
  private static final Pattern MONEY = Pattern.compile(NUMBER + "\\s*(\\p{L}+\\s+)?" + CURRENCY + "|" + CURRENCY + "\\s*" + NUMBER, Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
  private static final Pattern SECRET = Pattern.compile("\\b(otp|passcode|password|one[- ]time|verification|security code|pin code|code is|code:)|\u0631\u0645\u0632|\u0643\u0648\u062f|\u0643\u0644\u0645\u0629 (\u0627\u0644)?(\u0645\u0631\u0648\u0631|\u0633\u0631)|\u0627\u0644\u062a\u062d\u0642\u0642", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
  static volatile Runnable changed; // set while the app is open

  @Override public void onNotificationPosted(StatusBarNotification n) {
    try {
      String app = chosen(this, n.getPackageName());
      if (app == null || (n.getNotification().flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
      Bundle x = n.getNotification().extras;
      String title = text(x, Notification.EXTRA_TITLE), body = text(x, Notification.EXTRA_BIG_TEXT);
      if (body.isEmpty()) body = text(x, Notification.EXTRA_TEXT);
      if (keep(title + "\n" + body) && add(this, app, title, body, n.getPostTime()) && changed != null) changed.run();
    } catch (RuntimeException | JSONException e) { /* an odd notification is skipped */ }
  }
  static boolean keep(String all) { return MONEY.matcher(all).find() && !SECRET.matcher(all).find(); }
  private static String text(Bundle x, String key) { CharSequence c = x == null ? null : x.getCharSequence(key); String s = c == null ? "" : c.toString().trim(); return s.length() > 600 ? s.substring(0, 600) : s; }

  static JSONArray apps(Context c) { try { return new JSONArray(c.getSharedPreferences("app", MODE_PRIVATE).getString("banks", "[]")); } catch (JSONException e) { return new JSONArray(); } }
  private static String chosen(Context c, String pkg) throws JSONException {
    JSONArray a = apps(c);
    for (int i = 0; i < a.length(); i++) if (pkg.equals(a.getJSONObject(i).getString("p"))) return a.getJSONObject(i).getString("l");
    return null;
  }

  /* ---- the waiting list, in the app's own private storage ---- */
  private static AtomicFile file(Context c) { return new AtomicFile(new File(c.getFilesDir(), "alerts.json")); }
  static synchronized JSONArray read(Context c) { try { return new JSONArray(new String(file(c).readFully(), StandardCharsets.UTF_8)); } catch (IOException | JSONException e) { return new JSONArray(); } }
  static synchronized void write(Context c, JSONArray a) {
    AtomicFile f = file(c);
    FileOutputStream o = null;
    try { o = f.startWrite(); o.write(a.toString().getBytes(StandardCharsets.UTF_8)); f.finishWrite(o); } catch (IOException e) { if (o != null) f.failWrite(o); }
  }
  private static synchronized boolean add(Context c, String app, String title, String body, long at) throws JSONException {
    JSONArray a = read(c);
    // Phones post the same notification again when it is updated
    for (int i = 0; i < a.length(); i++) { JSONObject o = a.getJSONObject(i); if (o.getString("text").equals(body) && o.getString("title").equals(title) && Math.abs(o.getLong("at") - at) < 600000) return false; }
    a.put(new JSONObject().put("id", at + "-" + Integer.toHexString((app + title + body).hashCode())).put("app", app).put("title", title).put("text", body).put("at", at));
    while (a.length() > MOST) a.remove(0);
    write(c, a);
    return true;
  }
  static synchronized void drop(Context c, String ids) throws JSONException {
    JSONArray gone = new JSONArray(ids), a = read(c), left = new JSONArray();
    for (int i = 0; i < a.length(); i++) { boolean out = false; for (int k = 0; k < gone.length(); k++) out |= gone.getString(k).equals(a.getJSONObject(i).getString("id")); if (!out) left.put(a.get(i)); }
    write(c, left);
  }
  static synchronized void putBack(Context c, String list) throws JSONException {
    JSONArray a = new JSONArray(list), now = read(c);
    for (int i = 0; i < now.length(); i++) a.put(now.get(i));
    write(c, a);
  }
}
