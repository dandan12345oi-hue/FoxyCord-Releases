package foxy.background;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class Settings {
    private static final String KEY_ALIAS = "FoxyBackgroundConfig";
    private static final String PREFS = "foxy-background";
    final String token;
    final String nvidia;
    final List<String> channels;
    final boolean context;
    final boolean mention;
    final boolean react;
    final boolean global;
    final boolean research;

    Settings(String token, String nvidia, String channels, boolean context, boolean mention, boolean react, boolean global, boolean research) {
        if (token.isEmpty() || !token.matches("[A-Za-z0-9_.-]+")) {
            throw new IllegalArgumentException("Informe o token do bot do Discord.");
        }
        if (!nvidia.matches("nvapi-[A-Za-z0-9_-]+")) {
            throw new IllegalArgumentException("Informe a chave NVIDIA.");
        }
        this.channels = new ArrayList<>(new LinkedHashSet<>(Arrays.asList(channels.trim().split("[,\\s]+"))));
        this.channels.remove("");
        if (!global && (this.channels.isEmpty() || this.channels.size() > 8
                || this.channels.stream().anyMatch(id -> !Logic.validId(id)))) {
            throw new IllegalArgumentException("Informe de 1 a 8 IDs de canais, separados por vírgula.");
        }
        this.token = token;
        this.nvidia = nvidia;
        this.context = context;
        this.mention = mention;
        this.react = react;
        this.global = global;
        this.research = research;
    }

    private static SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(KEY_ALIAS)) return (SecretKey) store.getKey(KEY_ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
        return generator.generateKey();
    }

    void save(Context owner) throws Exception {
        JSONObject data = new JSONObject().put("token", token).put("nvidia", nvidia)
                .put("channels", android.text.TextUtils.join(",", channels)).put("context", context)
                .put("mention", mention).put("react", react).put("global", global).put("research", research);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        String value = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":"
                + Base64.encodeToString(cipher.doFinal(data.toString().getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        if (!owner.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("sealed", value).commit()) {
            throw new IllegalStateException("Não foi possível salvar os dados do bot.");
        }
    }

    static Settings read(Context owner) throws Exception {
        String value = owner.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("sealed", null);
        if (value == null) return null;
        String[] parts = value.split(":", 2);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        JSONObject data = new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8));
        return new Settings(data.getString("token"), data.getString("nvidia"), data.getString("channels"),
                data.getBoolean("context"), data.getBoolean("mention"), data.getBoolean("react"),
                data.optBoolean("global"), data.optBoolean("research"));
    }

    static void clear(Context owner) {
        owner.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
    }
}
