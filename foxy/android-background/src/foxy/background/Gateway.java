package foxy.background;

import java.net.URI;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import org.java_websocket.client.WebSocketClient;
import org.java_websocket.handshake.ServerHandshake;
import org.json.JSONException;
import org.json.JSONObject;

final class Gateway implements AutoCloseable {
    private static final String DEFAULT = "wss://gateway.discord.gg";
    private static final int INTENTS = 1 | 512 | 32768; // Guilds, guild messages, message content.
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor();
    private final String token;
    private final Consumer<JSONObject> incoming;
    private final Consumer<String> status;
    private Client client;
    private ScheduledFuture<?> heartbeat;
    private String session, resumeUrl = DEFAULT;
    private int sequence = -1;
    private int retries;
    private boolean acknowledged, closed;
    private String failure;

    Gateway(String token, Consumer<JSONObject> incoming, Consumer<String> status) {
        this.token = token;
        this.incoming = incoming;
        this.status = status;
    }

    synchronized void start() {
        if (closed || client != null || failure != null) return;
        status.accept("Conectando ao bot do Discord…");
        client = new Client(URI.create(resumeUrl + "/?v=10&encoding=json"));
        client.setConnectionLostTimeout(90);
        client.connect();
    }

    synchronized String failure() { return failure; }

    @Override public synchronized void close() {
        closed = true;
        cancelHeartbeat();
        timer.shutdownNow();
        if (client != null) client.close();
    }

    private final class Client extends WebSocketClient {
        Client(URI uri) { super(uri); }

        @Override public void onOpen(ServerHandshake handshake) {}

        @Override public void onMessage(String raw) {
            if (raw.length() > 512 * 1024) return;
            try {
                receive(this, new JSONObject(raw));
            } catch (JSONException | IllegalStateException ignored) {}
        }

        @Override public void onClose(int code, String reason, boolean remote) {
            disconnected(this, code);
        }

        @Override public void onError(Exception error) {
            // onClose handles recovery. Keep endpoint and credential details out of logs.
        }
    }

    private synchronized void receive(Client source, JSONObject envelope) throws JSONException {
        if (source != client || closed) return;
        int op = envelope.getInt("op");
        JSONObject data = envelope.optJSONObject("d");
        if (!envelope.isNull("s")) sequence = envelope.optInt("s", sequence);
        switch (op) {
            case 0:
                if (data == null) return;
                switch (envelope.optString("t")) {
                    case "READY":
                        session = data.getString("session_id");
                        resumeUrl = permittedGateway(data.optString("resume_gateway_url"));
                        // fall through
                    case "RESUMED":
                        retries = 0;
                        status.accept("Ativo · diga Foxy ou responda a uma mensagem do bot");
                        break;
                    case "MESSAGE_CREATE":
                        incoming.accept(data);
                        break;
                    default:
                        break;
                }
                break;
            case 1:
                sendHeartbeat(source);
                break;
            case 7:
                source.close();
                break;
            case 9:
                if (!envelope.optBoolean("d")) resetSession();
                source.close();
                break;
            case 10:
                if (data == null) return;
                cancelHeartbeat();
                long interval = data.getLong("heartbeat_interval");
                if (interval < 1000 || interval > 180000) return;
                acknowledged = true;
                heartbeat = timer.scheduleAtFixedRate(() -> beat(source),
                        ThreadLocalRandom.current().nextLong(interval), interval, TimeUnit.MILLISECONDS);
                if (session == null || sequence < 0) {
                    JSONObject properties = new JSONObject().put("os", "android")
                            .put("browser", "FoxyCord").put("device", "FoxyCord");
                    send(source, 2, new JSONObject().put("token", token)
                            .put("intents", INTENTS).put("properties", properties));
                } else {
                    send(source, 6, new JSONObject().put("token", token)
                            .put("session_id", session).put("seq", sequence));
                }
                break;
            case 11:
                acknowledged = true;
                break;
            default:
                break;
        }
    }

    private synchronized void beat(Client source) {
        if (source != client || closed || !source.isOpen()) return;
        if (!acknowledged) {
            source.closeConnection(1001, "Heartbeat timeout");
            return;
        }
        try {
            sendHeartbeat(source);
        } catch (JSONException | IllegalStateException ignored) {}
    }

    private void sendHeartbeat(Client source) throws JSONException {
        acknowledged = false;
        send(source, 1, sequence < 0 ? JSONObject.NULL : sequence);
    }

    private static void send(Client source, int op, Object data) throws JSONException {
        if (source.isOpen()) source.send(new JSONObject().put("op", op).put("d", data).toString());
    }

    private synchronized void disconnected(Client source, int code) {
        if (source != client || closed) return;
        cancelHeartbeat();
        client = null;
        switch (code) {
            case 4004:
                failure = "Token do bot recusado pelo Discord";
                return;
            case 4013:
            case 4014:
                failure = "Ative Message Content Intent no Portal do Discord";
                return;
            case 4007:
            case 4009:
                resetSession();
                break;
            default:
                break;
        }
        status.accept("Reconectando ao Discord…");
        long delay = Math.min(60, 5L << Math.min(retries++, 4));
        timer.schedule(this::start, delay, TimeUnit.SECONDS);
    }

    private void cancelHeartbeat() {
        if (heartbeat != null) heartbeat.cancel(false);
        heartbeat = null;
    }

    private void resetSession() {
        session = null;
        sequence = -1;
        resumeUrl = DEFAULT;
    }

    private static String permittedGateway(String value) {
        if (value.matches("wss://(?:gateway|gateway-[a-z0-9-]+)\\.discord\\.gg/?")) {
            return value.replaceFirst("/$", "");
        }
        return DEFAULT;
    }
}
