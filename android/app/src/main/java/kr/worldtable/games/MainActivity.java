package kr.worldtable.games;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.widget.Toast;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** The packaged game uses WebRTC for online rooms directly in the WebView. */
public class MainActivity extends Activity {
    private static final String GAME = "file:///android_asset/index.html";
    private WebView web;
    private AppChannel channel;
    private boolean checkedRelease;
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        checkedRelease = state != null && state.getBoolean("checkedRelease");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        build(state);
        hideBars();
    }

    /**
     * The WebView opened at the page (or at the state Android kept). Built again, opened afresh at the
     * collection, when the page's process ends ({@link #rebuild}).
     */
    @SuppressLint("SetJavaScriptEnabled")
    private void build(Bundle state) {
        web = new WebView(this);
        // The page is what the person is using: its process is kept as long as the app's own.
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.setBackgroundColor(Color.rgb(7, 34, 29));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        // The page is opened from file:// (the export works there: its Workers start from blob URLs).
        // Android assets remain readable without allowing ordinary files or content providers.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        // Allow this local asset to read the offline game files shipped with it.
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        web.setWebChromeClient(new WebChromeClient() {
            // WebView's default poster includes a play symbol even for a muted inline film.
            @Override
            public Bitmap getDefaultVideoPoster() {
                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (view != web || !request.isForMainFrame()) return true;
                String url = request.getUrl().toString();
                if ("wtg://exit".equals(url) && GAME.equals(view.getUrl())) {
                    view.postDelayed(MainActivity.this::finish, 300);
                }
                return !GAME.equals(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap icon) {
                if (view == web && channel != null) {
                    channel.close();
                    channel = null;
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (view != web || !GAME.equals(url) || !GAME.equals(view.getUrl()) || channel != null) return;
                try {
                    channel = new AppChannel(view, GAME);
                    if (!checkedRelease && AppRelease.PACKAGE.equals(getPackageName())) {
                        checkedRelease = true;
                        channel.checkRelease();
                    }
                } catch (RuntimeException | LinkageError unavailable) {
                    // The bundled game can run without the optional WebView channel.
                    android.util.Log.w("WorldTableGames", "App integration unavailable", unavailable);
                }
            }

            /**
             * The page's process ended (most often a tablet out of graphics memory while a table was being drawn; the
             * user found the host's tablet going down as a four-player yut game began). Left to Android, that closes the
             * whole app; instead the page is built again at the collection and the person is told.
             */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view == web) runOnUiThread(MainActivity.this::rebuild);
                return true;
            }
        });
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(GAME);
    }

    /** Replace the WebView if its renderer stops. */
    private void rebuild() {
        WebView dead = web;
        if (channel != null) channel.close();
        channel = null;
        build(null);
        try {
            dead.destroy();
        } catch (RuntimeException e) {
            // Already torn down with its process.
        }
        web.onResume();
        hideBars();
        Toast.makeText(this, "화면을 다시 불러왔습니다. 온라인 방은 다시 열어 주세요.", Toast.LENGTH_LONG).show();
    }

    /** Full screen: the system bars come back with a swipe from the edge and go again by themselves. */
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideBars();
    }

    /** Gameplay owns its history entry. At the collection the page shows the matching exit sheet. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) { finish(); return; }
        if (web.canGoBack()) { web.goBack(); return; }
        web.evaluateJavascript("window.dispatchEvent(new Event('wtg-back'))", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putBoolean("checkedRelease", checkedRelease);
        web.saveState(out);
    }

    /** Music and the tables' clocks rest while the app is not on screen. */
    @Override
    protected void onPause() {
        web.onPause();
        web.pauseTimers();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.resumeTimers();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (channel != null) channel.close();
        web.destroy();
        super.onDestroy();
    }
}
