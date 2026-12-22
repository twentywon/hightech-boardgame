package kr.worldtable.games;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Run on the host JVM along with check-update-pattern.py for Android ICU compatibility. */
final class AppReleaseTest {
    private static void expect(String payload, int installed, boolean newer) throws Exception {
        InputStream input = new ByteArrayInputStream(payload.getBytes(StandardCharsets.UTF_8)) {
            @Override public int read(byte[] b, int offset, int count) {
                // Simulate a response split across several network reads.
                return super.read(b, offset, Math.min(count, 2));
            }
        };
        if (AppRelease.newer(input, installed) != newer) throw new AssertionError(payload);
    }

    public static void main(String[] args) throws Exception {
        expect("{\"versionCode\":2}\n", 1, true);
        expect("{\"versionCode\":2}", 2, false);
        expect("{\"versionCode\":2}", 3, false);
        expect("  \n { \"versionCode\" : 2147483647 }\n", 1, true);
        for (String invalid : new String[]{
                "", "{}", "null", "[]", "{\"versionCode\":2", "<html></html>",
                "{\"versionCode\":2,\"url\":\"other\"}", "{\"versionCode\":2,\"versionCode\":2}",
                "{\"versionCode\":\"2\"}", "{\"versionCode\":02}", "{\"versionCode\":2.0}",
                "{\"versionCode\":2e5}", "{\"versionCode\":2} trailing", "{\"versionCode\":2147483648}",
                "{\"versionCode\":2}" + " ".repeat(4096)}) {
            expect(invalid, 1, false);
        }
        System.out.println("AppRelease checks passed");
    }
}
