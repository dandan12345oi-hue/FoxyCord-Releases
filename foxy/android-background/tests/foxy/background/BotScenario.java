package foxy.background;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public final class BotScenario {
    private static final String BOT = "100000000000000000";
    private static final String GUILD = "200000000000000000";
    private static final String CHANNEL = "300000000000000000";
    private static final String OTHER = "400000000000000000";

    public static void main(String[] args) throws Exception {
        List<String> replies = new ArrayList<>();
        List<String> reactions = new ArrayList<>();
        List<JSONObject> chats = new ArrayList<>();
        Api discord = new Api("", "") {
            @Override String request(String method, String path, JSONObject payload) {
                if (path.equals("/users/@me")) return "{\"id\":\"" + BOT + "\",\"bot\":true}";
                if (method.equals("POST")) {
                    JSONObject reference = payload.optJSONObject("message_reference");
                    JSONObject mentions = payload.optJSONObject("allowed_mentions");
                    check(reference != null && mentions != null && mentions.optBoolean("replied_user")
                            && mentions.optJSONArray("parse").length() == 0);
                    replies.add(path + "/" + reference.optString("message_id"));
                } else if (method.equals("PUT")) {
                    reactions.add(path);
                } else {
                    throw new AssertionError(path);
                }
                return "{}";
            }
        };
        Api nvidia = new Api("", "") {
            @Override String request(String method, String path, JSONObject payload) {
                chats.add(payload);
                return "{\"choices\":[{\"message\":{\"content\":\"Resposta simulada\"}}]}";
            }
        };
        Settings config = new Settings("fake.token", "nvapi-example", "", false, true, true, true, false);
        BotLoop loop = new BotLoop(config, () -> true, ignored -> {}, discord, nvidia);
        check(loop.identify() == null);
        long start = (System.currentTimeMillis() - 1420070400000L) << 22;
        JSONObject first = message(start + 1, CHANNEL, "Foxy, eu consegui!");
        JSONObject second = message(start + 2, OTHER, "Pode continuar?").put("type", 19)
                .put("referenced_message", new JSONObject().put("channel_id", OTHER)
                        .put("author", new JSONObject().put("id", BOT).put("bot", true))
                        .put("content", "Vou continuar quando você pedir."));
        JSONObject third = message(start + 3, CHANNEL, "foxy, valeu");
        JSONObject unrelated = message(start + 4, CHANNEL, "foxy");
        unrelated.remove("guild_id");
        loop.accept(first);
        loop.accept(second);
        loop.accept(first);
        loop.accept(unrelated);
        loop.accept(message(start + 5, CHANNEL, "https://example.test/foxy"));
        loop.accept(third);
        for (int i = 0; i < 4; i++) loop.processNext();
        check(replies.equals(Arrays.asList("/channels/" + CHANNEL + "/messages/" + (start + 1),
                "/channels/" + OTHER + "/messages/" + (start + 2),
                "/channels/" + CHANNEL + "/messages/" + (start + 3))));
        check(reactions.size() == 5);
        check(chats.size() == 3);
        JSONArray followup = chats.get(1).getJSONArray("messages");
        check(followup.getJSONObject(1).getString("content").contains("Vou continuar quando você pedir."));
        check(Research.query("Foxy, quem foi Marie Curie?").equals("Marie Curie"));
        check(Research.query("Foxy, bom dia!").isEmpty());
        check(!Logic.called("isso é FoxyCord", BOT));
        check(Logic.clip("chave nvapi-example", 100).equals("chave [credencial omitida]"));
        System.out.println("Simulação aprovada: três pedidos simultâneos, reply direto, modo global e reações");
    }

    private static JSONObject message(long id, String channel, String body) throws Exception {
        return new JSONObject().put("id", Long.toString(id)).put("type", 0)
                .put("guild_id", GUILD).put("channel_id", channel).put("content", body)
                .put("author", new JSONObject().put("id", "50000000000000000" + (id % 10)));
    }

    private static void check(boolean result) {
        if (!result) throw new AssertionError();
    }
}
