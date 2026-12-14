package foxy.background;

import java.io.IOException;
import java.net.URLEncoder;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class Research {
    private static final Pattern PREFIX = Pattern.compile(
            "(?i)^\\s*(?:<@!?[0-9]{17,20}>|foxy\\b)\\s*[,.:!]?\\s*");
    private static final Pattern FACTUAL = Pattern.compile(
            "(?i)\\b(?:quem (?:é|foi|inventou|criou)|o que (?:é|foi|significa)|"
            + "quando (?:foi|nasceu|surgiu)|onde fica|wikip[eé]dia|pesquis[ae]|procure|consulte)\\b");
    private final Api wiki;

    Research() {
        wiki = new Api("https://pt.wikipedia.org", null);
    }

    static String query(String source) {
        String cleaned = PREFIX.matcher(Logic.clip(source, 300)).replaceFirst("");
        cleaned = cleaned.replaceAll("<[@#][!&]?[0-9]+>|https?://[^\\s<>]+", "").trim();
        if (!FACTUAL.matcher(cleaned).find()) return "";
        return cleaned.replaceFirst("(?i)^.*?\\b(?:pesquis[ae]|procure|consulte)"
                        + "(?: (?:na|a) wikip[eé]dia)?(?: (?:sobre|por))?\\s*[:,-]?\\s*", "")
                .replaceFirst("(?i)^(?:quem (?:é|foi)|o que (?:é|foi)|onde fica)\\s+", "")
                .replaceFirst("[?!]+$", "").trim();
    }

    Result lookup(String source) {
        String term = query(source);
        if (term.length() < 3) return Result.EMPTY;
        try {
            JSONObject response = new JSONObject(wiki.request("GET", "/w/api.php?action=query&list=search"
                    + "&format=json&utf8=1&srlimit=2&srprop=snippet&srsearch=" + URLEncoder.encode(term, "UTF-8"),
                    null));
            JSONArray hits = response.getJSONObject("query").getJSONArray("search");
            StringBuilder text = new StringBuilder();
            StringBuilder sources = new StringBuilder();
            for (int i = 0; i < Math.min(2, hits.length()); i++) {
                JSONObject hit = hits.getJSONObject(i);
                long id = hit.optLong("pageid");
                if (id <= 0) continue;
                String snippet = hit.optString("snippet").replaceAll("<[^>]*>", "")
                        .replace("&quot;", "\"").replace("&amp;", "&").replace("&nbsp;", " ");
                if (snippet.isEmpty()) continue;
                text.append(JSONObject.quote(Logic.clip(hit.optString("title") + " — " + snippet, 500))).append('\n');
                if (sources.length() > 0) sources.append(" · ");
                sources.append("<https://pt.wikipedia.org/?curid=").append(id).append(">");
            }
            return new Result(text.toString(), sources.toString());
        } catch (IOException | JSONException ignored) {
            return Result.EMPTY;
        }
    }

    static final class Result {
        static final Result EMPTY = new Result("", "");
        final String text, sources;

        Result(String text, String sources) {
            this.text = text;
            this.sources = sources;
        }
    }
}
