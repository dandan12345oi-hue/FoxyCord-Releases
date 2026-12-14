package foxy.background;

import java.math.BigInteger;
import java.util.Locale;
import java.util.regex.Pattern;

final class Logic {
    private static final long DISCORD_EPOCH = 1420070400000L;
    private static final Pattern NAME = Pattern.compile(
            "(?i)(?<![\\p{L}\\p{N}_])foxy(?![\\p{L}\\p{N}_])");
    private static final Pattern URL = Pattern.compile("(?i)https?://[^\\s<>]+");
    private static final Pattern SECRET = Pattern.compile(
            "(?i)nvapi-[a-z0-9_-]+|[a-z0-9_-]{20,}\\.[a-z0-9_-]{5,}\\.[a-z0-9_-]{20,}");

    static boolean called(String text, String bot) {
        String clean = URL.matcher(text).replaceAll("");
        return clean.contains("<@" + bot + ">") || clean.contains("<@!" + bot + ">")
                || NAME.matcher(clean).find();
    }

    static boolean validId(String value) {
        return value.matches("[0-9]{17,20}");
    }

    static long timestamp(String id) {
        return new BigInteger(id).shiftRight(22).longValue() + DISCORD_EPOCH;
    }

    static String[] reactions(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.matches("(?s).*(parabéns|consegui|ganhei|vitória|🎉|🥳).*")) return new String[]{"🎉", "🚀"};
        if (lower.matches("(?s).*(kkkk|rsrs|hahaha|😂|🤣).*")) return new String[]{"😂", "🤣"};
        if (lower.matches("(?s).*(obrigad[ao]|valeu|agradeç|❤️).*")) return new String[]{"❤️", "🙌"};
        if (lower.matches("(?s).*(triste|luto|perdi alguém|meus pêsames).*")) return new String[]{"🫂"};
        if (lower.contains("?")) return new String[]{"👀"};
        return new String[]{"🦊", "🐾"};
    }

    static String clip(String text, int length) {
        String clean = SECRET.matcher(text).replaceAll("[credencial omitida]").trim();
        int end = Math.min(clean.length(), length);
        if (end > 0 && Character.isHighSurrogate(clean.charAt(end - 1))) end--;
        return clean.substring(0, end);
    }
}
