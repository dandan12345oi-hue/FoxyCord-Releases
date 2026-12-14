package foxy.background;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

class Api {
    private final String base;
    private final String authorization;

    Api(String base, String authorization) {
        this.base = base;
        this.authorization = authorization;
    }

    static final class Failure extends IOException {
        final int status;
        final long waitMillis;

        Failure(int status, long waitMillis) {
            this.status = status;
            this.waitMillis = waitMillis;
        }
    }

    String request(String method, String path, JSONObject payload) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(base + path).openConnection();
        try {
            connection.setRequestMethod(method);
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(10000);
            connection.setInstanceFollowRedirects(false);
            if (authorization != null) connection.setRequestProperty("Authorization", authorization);
            connection.setRequestProperty("User-Agent", "DiscordBot (https://github.com/dandan12345oi-hue/FoxyCord, 0.5.3)");
            connection.setRequestProperty("Accept", "application/json");
            if (payload != null) {
                byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json");
                connection.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            }
            int status = connection.getResponseCode();
            if (status >= 200 && status < 300) {
                if (status == 204) return "";
                try (InputStream input = connection.getInputStream()) {
                    return new String(read(input, 512 * 1024), StandardCharsets.UTF_8);
                }
            }
            long retry = seconds(connection.getHeaderField("Retry-After"));
            if (status == 429 && retry == 0) {
                try (InputStream error = connection.getErrorStream()) {
                    if (error != null) retry = seconds(new JSONObject(
                            new String(read(error, 4096), StandardCharsets.UTF_8)).optString("retry_after"));
                } catch (IOException | JSONException ignored) {}
            }
            throw new Failure(status, retry == 0 && status == 429 ? 30000 : retry);
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] read(InputStream input, int limit) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int count;
        while ((count = input.read(buffer)) != -1) {
            if (count > limit - output.size()) throw new IOException("Resposta acima do limite");
            output.write(buffer, 0, count);
        }
        return output.toByteArray();
    }

    private static long seconds(String value) {
        if (value == null) return 0;
        try {
            double millis = Double.parseDouble(value) * 1000;
            return Double.isFinite(millis) && millis > 0 ? Math.max(1000, (long) millis) : 0;
        } catch (NumberFormatException ignored) { return 0; }
    }
}
