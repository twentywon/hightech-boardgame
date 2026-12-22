package kr.worldtable.games;

import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

/** Only the package distributed through the public QR code can be updated by that download. */
final class AppRelease {
    static final String PACKAGE = "kr.worldtable.games.preview";
    static final String DOWNLOAD = "https://raw.githubusercontent.com/twentywon/hightech-boardgame/android-download/World-Table-Games.apk";
    private static final String MANIFEST = "https://raw.githubusercontent.com/twentywon/share/main/full/update.json";

    private AppRelease() {}

    // The server can advertise a number, never a destination or a message to display.
    static boolean newer(InputStream input, int installed) throws IOException {
        byte[] buffer = new byte[256];
        int size = 0;
        while (size < buffer.length) {
            int n = input.read(buffer, size, buffer.length - size);
            if (n == -1) {
                // Android's ICU requires both literal braces to be escaped. Keep compilation
                // local to this optional request so it cannot fail during class initialization.
                Pattern versionPattern = Pattern.compile(
                        "\\s*\\{\\s*\"versionCode\"\\s*:\\s*([1-9][0-9]{0,9})\\s*\\}\\s*");
                Matcher match = versionPattern.matcher(new String(buffer, 0, size, StandardCharsets.US_ASCII));
                if (!match.matches()) return false;
                long version = Long.parseLong(match.group(1));
                return version > installed && version <= Integer.MAX_VALUE;
            }
            size += n;
        }
        return false;
    }

    static boolean available(int installed) {
        HttpsURLConnection connection = null;
        try {
            connection = (HttpsURLConnection) new URL(MANIFEST).openConnection();
            connection.setConnectTimeout(3500);
            connection.setReadTimeout(3500);
            connection.setUseCaches(false);
            connection.setInstanceFollowRedirects(false);
            if (connection.getResponseCode() != 200) return false;
            try (InputStream input = connection.getInputStream()) {
                return newer(input, installed);
            }
        } catch (IOException | SecurityException offline) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
