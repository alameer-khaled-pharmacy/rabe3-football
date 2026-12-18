package com.rabe3football.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * In-app update: compares the published APK's release time with the installed
 * build time, downloads the new APK into app storage and hands it to the
 * system installer. Nothing installs without the user tapping through Android.
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private static final String RELEASE_URL =
            "https://api.github.com/repos/alameer-khaled-pharmacy/rabe3-football/releases/tags/apk-latest";
    private static final String APK_NAME = "rabe3-update.apk";

    private long installedAt() {
        try {
            PackageInfo info = getContext().getPackageManager()
                    .getPackageInfo(getContext().getPackageName(), 0);
            return info.lastUpdateTime;
        } catch (Exception e) {
            return 0L;
        }
    }

    private long parseIso(String value) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date d = f.parse(value);
            return d == null ? 0L : d.getTime();
        } catch (Exception e) {
            return 0L;
        }
    }

    private String readAll(InputStream in) throws Exception {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toString("UTF-8");
    }

    @PluginMethod
    public void check(PluginCall call) {
        getBridge().execute(() -> {
            JSObject ret = new JSObject();
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(RELEASE_URL).openConnection();
                conn.setRequestProperty("Accept", "application/vnd.github+json");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(10000);
                String body = readAll(conn.getInputStream());
                conn.disconnect();

                JSONObject root = new JSONObject(body);
                JSONArray assets = root.optJSONArray("assets");
                String url = null;
                long assetTime = parseIso(root.optString("published_at", ""));
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject a = assets.getJSONObject(i);
                        if (a.optString("name", "").endsWith(".apk")) {
                            url = a.optString("browser_download_url", null);
                            long t = parseIso(a.optString("updated_at", ""));
                            if (t > assetTime) assetTime = t;
                            break;
                        }
                    }
                }
                long installed = installedAt();
                ret.put("currentInstalledAt", installed);
                ret.put("releaseUpdatedAt", assetTime);
                ret.put("downloadUrl", url == null ? "" : url);
                ret.put("updateAvailable", url != null && assetTime > installed + 60000L);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("check failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ret.put("allowed", getContext().getPackageManager().canRequestPackageInstalls());
        } else {
            ret.put("allowed", true);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
        call.resolve();
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String url = call.getString("url", "");
        if (url.isEmpty()) {
            call.reject("missing url");
            return;
        }
        getBridge().execute(() -> {
            try {
                Context ctx = getContext();
                File dir = ctx.getExternalFilesDir("updates");
                if (dir == null) dir = ctx.getCacheDir();
                if (!dir.exists()) dir.mkdirs();
                File out = new File(dir, APK_NAME);
                if (out.exists() && !out.delete()) {
                    call.reject("cannot replace old file");
                    return;
                }
                HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                InputStream in = conn.getInputStream();
                FileOutputStream fos = new FileOutputStream(out);
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) fos.write(buf, 0, n);
                fos.flush();
                fos.close();
                in.close();
                conn.disconnect();

                if (out.length() < 100000L) {
                    call.reject("downloaded file is too small");
                    return;
                }

                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", out);
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);

                JSObject ret = new JSObject();
                ret.put("started", true);
                ret.put("bytes", out.length());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("install failed: " + e.getMessage());
            }
        });
    }
}
