package kr.worldtable.games;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.SystemClock;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import android.widget.Toast;

/** One private port for the bundled top-level page, never a Java object exposed to every frame. */
final class AppChannel {
    private final WebView view;
    private final String page;
    private final WebMessagePort port;
    private boolean closed, updateAvailable;
    private long lastImpact, lastShare;

    AppChannel(WebView view, String page) {
        this.view = view;
        this.page = page;
        WebMessagePort[] pair = view.createWebMessageChannel();
        port = pair[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort source, WebMessage message) {
                if (active() && view.hasWindowFocus()) handle(message.getData());
            }
        });
        // file: has an opaque origin. MainActivity checks the exact asset URL before this
        // handoff and forbids other navigations. Only this document receives the second port.
        view.postWebMessage(new WebMessage("wtg-android-v1", new WebMessagePort[]{pair[1]}), Uri.EMPTY);
    }

    private boolean active() {
        return !closed && page.equals(view.getUrl());
    }

    void close() {
        closed = true;
        try {
            port.close();
        } catch (IllegalStateException ignored) {
            // The renderer may already have stopped.
        }
    }

    @SuppressWarnings("deprecation")
    void checkRelease() {
        final int installed;
        try {
            installed = view.getContext().getPackageManager().getPackageInfo(AppRelease.PACKAGE, 0).versionCode;
        } catch (PackageManager.NameNotFoundException unavailable) {
            return;
        }
        // Page loading, offline play and the intro never wait for this one small request.
        new Thread(() -> {
            try {
                if (AppRelease.available(installed)) view.post(this::notifyRelease);
            } catch (RuntimeException | LinkageError unavailable) {
                // Android ends the entire process for an uncaught worker exception.
                Log.w("WorldTableGames", "Update check unavailable", unavailable);
            }
        }, "wtg-update").start();
    }

    private void notifyRelease() {
        try {
            if (!active()) return;
            port.postMessage(new WebMessage("update-available"));
            updateAvailable = true;
        } catch (IllegalStateException ignored) {
            // The renderer may have closed its port while the request was in flight.
        }
    }

    private void handle(String action) {
        if (action == null || action.length() > 12) return;
        long now = SystemClock.elapsedRealtime();
        switch (action) {
            case "tap-light": case "tap-medium": case "tap-heavy":
                if (now - lastImpact < 100) return;
                lastImpact = now;
                view.performHapticFeedback(action.equals("tap-light") ? HapticFeedbackConstants.CLOCK_TICK
                        : action.equals("tap-medium") ? HapticFeedbackConstants.KEYBOARD_TAP
                        : HapticFeedbackConstants.LONG_PRESS);
                return;
            case "download":
                if (!updateAvailable) return;
                updateAvailable = false;
                open(new Intent(Intent.ACTION_VIEW, Uri.parse(AppRelease.DOWNLOAD))
                        .addCategory(Intent.CATEGORY_BROWSABLE));
                return;
            default:
                if (!action.matches("share-[0-9]{4}") || now - lastShare < 1000) return;
                lastShare = now;
                Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain")
                        .putExtra(Intent.EXTRA_TEXT, "World Table Games 초대 코드 " + action.substring(6));
                open(Intent.createChooser(share, "초대 코드 공유"));
        }
    }

    private void open(Intent intent) {
        try {
            view.getContext().startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            Toast.makeText(view.getContext(), "열 수 있는 앱이 없어요.", Toast.LENGTH_SHORT).show();
        }
    }
}
