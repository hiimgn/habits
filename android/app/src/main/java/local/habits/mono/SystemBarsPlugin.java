package local.habits.mono;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "HabitsSystemBars")
public class SystemBarsPlugin extends Plugin {
    private static final String PREFS_NAME = "habits_theme_prefs";
    private static final String KEY_THEME_MODE = "theme_mode";
    private static final String DARK_BG = "#0A0A0A";
    private static final String LIGHT_BG = "#FFFFFF";

    private Boolean lastSystemDark = null;

    @Override
    public void load() {
        super.load();
        Activity activity = getActivity();
        if (activity != null) {
            lastSystemDark = isNightMode(activity.getResources().getConfiguration());
            applySavedTheme(activity, getBridge() != null ? getBridge().getWebView() : null);
        }
    }

    @PluginMethod
    public void setTheme(PluginCall call) {
        String mode = normalizeMode(call.getString("mode", "system"));
        String resolvedTheme = call.getString("resolvedTheme", null);
        String backgroundColor = call.getString("backgroundColor", null);

        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }

        saveThemeMode(activity, mode);

        final boolean isDark;
        if ("light".equals(resolvedTheme)) {
            isDark = false;
        } else if ("dark".equals(resolvedTheme)) {
            isDark = true;
        } else {
            isDark = resolveIsDark(activity, mode);
        }

        final String colorHex =
            (backgroundColor != null && !backgroundColor.isEmpty())
                ? backgroundColor
                : (isDark ? DARK_BG : LIGHT_BG);
        final WebView webView = getBridge() != null ? getBridge().getWebView() : null;

        activity.runOnUiThread(() -> {
            applyWindowBars(activity, isDark, colorHex, webView);
            call.resolve();
        });
    }

    @PluginMethod
    public void getSystemTheme(PluginCall call) {
        Activity activity = getActivity();
        boolean isDark =
            activity != null
                ? isNightMode(activity.getResources().getConfiguration())
                : true;
        lastSystemDark = isDark;

        JSObject ret = new JSObject();
        ret.put("theme", isDark ? "dark" : "light");
        call.resolve(ret);
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        syncSystemThemeFromConfig(newConfig);
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        Activity activity = getActivity();
        if (activity != null) {
            syncSystemThemeFromConfig(activity.getResources().getConfiguration());
            applySavedTheme(activity, getBridge() != null ? getBridge().getWebView() : null);
        }
    }

    private void syncSystemThemeFromConfig(Configuration config) {
        if (config == null) return;
        boolean nowDark = isNightMode(config);
        boolean changed = lastSystemDark == null || lastSystemDark != nowDark;
        lastSystemDark = nowDark;

        Activity activity = getActivity();
        if (activity != null && "system".equals(loadThemeMode(activity))) {
            final WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            activity.runOnUiThread(() ->
                applyWindowBars(activity, nowDark, nowDark ? DARK_BG : LIGHT_BG, webView)
            );
        }

        if (changed) {
            JSObject payload = new JSObject();
            payload.put("theme", nowDark ? "dark" : "light");
            notifyListeners("systemThemeChange", payload, true);
        }
    }

    public static String normalizeMode(String mode) {
        if ("light".equals(mode) || "system".equals(mode) || "dark".equals(mode)) {
            return mode;
        }
        if ("oled".equals(mode)) {
            return "dark";
        }
        return "system";
    }

    public static boolean isNightMode(Configuration config) {
        return (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    public static String loadThemeMode(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return normalizeMode(prefs.getString(KEY_THEME_MODE, "system"));
    }

    public static void saveThemeMode(Context context, String mode) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_THEME_MODE, normalizeMode(mode)).apply();
    }

    public static boolean resolveIsDark(Context context, String mode) {
        if ("light".equals(mode)) return false;
        if ("dark".equals(mode)) return true;
        return isNightMode(context.getResources().getConfiguration());
    }

    public static void applySavedTheme(Activity activity, WebView webView) {
        if (activity == null) return;
        String mode = loadThemeMode(activity);
        boolean isDark = resolveIsDark(activity, mode);
        String colorHex = isDark ? DARK_BG : LIGHT_BG;
        activity.runOnUiThread(() -> applyWindowBars(activity, isDark, colorHex, webView));
    }

    public static void applyWindowBars(
        Activity activity,
        boolean isDark,
        String colorHex,
        WebView webView
    ) {
        if (activity == null) return;
        Window window = activity.getWindow();
        if (window == null) return;

        int colorInt;
        try {
            colorInt = Color.parseColor(colorHex);
        } catch (IllegalArgumentException ex) {
            colorInt = Color.parseColor(isDark ? DARK_BG : LIGHT_BG);
        }

        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.clearFlags(
            WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS |
                WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION
        );
        window.setStatusBarColor(colorInt);
        window.setNavigationBarColor(colorInt);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.setNavigationBarDividerColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }

        View decorView = window.getDecorView();
        if (decorView != null) {
            decorView.setBackgroundColor(colorInt);
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
                window,
                decorView
            );
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!isDark);
                controller.setAppearanceLightNavigationBars(!isDark);
            }
        }

        if (webView != null) {
            webView.setBackgroundColor(colorInt);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
        }
    }
}
