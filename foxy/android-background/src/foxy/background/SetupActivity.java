package foxy.background;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public final class SetupActivity extends Activity {
    private EditText token, nvidia, channels;
    private CheckBox context, mention, react, global, research;
    private TextView status;
    private Settings saved;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        try { saved = Settings.read(this); } catch (Exception ignored) {}
        ScrollView scroll = new ScrollView(this);
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        int padding = (int) (18 * getResources().getDisplayMetrics().density);
        body.setPadding(padding, padding, padding, padding);
        scroll.addView(body);
        setContentView(scroll);
        if (Build.VERSION.SDK_INT >= 30) {
            scroll.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }

        TextView title = text(body, "Foxy IA em segundo plano");
        title.setTextSize(26);
        status = text(body, "");
        text(body, "Use um bot oficial do Discord. O Foxy permanece ativo em segundo plano enquanto o Android mantiver o serviço. As credenciais ficam protegidas pelo Android.");
        token = field(body, saved == null ? "Token do bot Discord" : "Token salvo · vazio mantém o atual", true);
        nvidia = field(body, saved == null ? "Chave NVIDIA" : "Chave salva · vazio mantém a atual", true);
        channels = field(body, "IDs de até 8 canais separados por vírgula", false);
        if (saved != null) channels.setText(android.text.TextUtils.join(", ", saved.channels));
        global = check(body, "Global · todos os canais de servidor visíveis ao bot", saved != null && saved.global);
        channels.setEnabled(!global.isChecked());
        global.setOnCheckedChangeListener((button, enabled) -> channels.setEnabled(!enabled));
        research = check(body, "Consultar a Wikipédia para perguntas factuais", saved != null && saved.research);
        context = check(body, "Usar trechos recentes da conversa na NVIDIA", saved != null && saved.context);
        mention = check(body, "Mencionar o autor da mensagem", saved != null && saved.mention);
        react = check(body, "Usar até duas reações de acordo com a mensagem", saved != null && saved.react);
        button(body, "Salvar e ligar", view -> confirmStart());
        button(body, "Parar serviço", view -> {
            stopService(new Intent(this, BotService.class));
            BotService.status = "Serviço desligado";
            status.setText(BotService.status);
        });
        button(body, "Apagar credenciais", view -> new AlertDialog.Builder(this)
                .setTitle("Apagar dados do bot?")
                .setPositiveButton("Apagar", (dialog, which) -> {
                    stopService(new Intent(this, BotService.class));
                    Settings.clear(this);
                    recreate();
                }).setNegativeButton("Cancelar", null).show());
        text(body, "Ative Message Content Intent no Portal do Discord e convide o bot para o servidor. O serviço pode consumir bateria. Ele responde nos canais configurados quando alguém escreve Foxy, menciona o bot ou responde a uma mensagem dele. Envie trechos do chat à NVIDIA apenas com a concordância dos participantes.");
    }

    @Override protected void onResume() {
        super.onResume();
        if (status != null) status.setText(BotService.status);
    }

    private void confirmStart() {
        if (BotService.running) {
            status.setText("Pare o serviço para alterar a configuração.");
            return;
        }
        final Settings next;
        try {
            String enteredToken = token.getText().toString().trim();
            String enteredKey = nvidia.getText().toString().trim();
            next = new Settings(enteredToken.isEmpty() && saved != null ? saved.token : enteredToken,
                    enteredKey.isEmpty() && saved != null ? saved.nvidia : enteredKey,
                    channels.getText().toString(), context.isChecked(), mention.isChecked(), react.isChecked(),
                    global.isChecked(), research.isChecked());
        } catch (IllegalArgumentException error) {
            status.setText(error.getMessage());
            return;
        }
        new AlertDialog.Builder(this).setTitle("Ligar Foxy em segundo plano?")
                .setMessage((next.global ? "Todos os canais de servidor que o bot puder ler serão monitorados. "
                        : "Apenas os canais informados serão monitorados. ")
                        + "O bot envia à NVIDIA o texto que aciona uma resposta e a resposta anterior da Foxy, quando citada. "
                        + (next.context ? "Também envia trechos de até seis mensagens anteriores do mesmo canal. " : "")
                        + (next.research ? "Perguntas factuais podem ser consultadas na Wikipédia. " : "")
                        + "Ligue nos servidores em que você tem autorização para usar o bot.")
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Ligar", (dialog, which) -> {
                    try {
                        next.save(this);
                        saved = next;
                        token.setText("");
                        nvidia.setText("");
                        if (Build.VERSION.SDK_INT >= 33 &&
                                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 41);
                        } else {
                            launchService();
                        }
                    } catch (Exception ignored) {
                        status.setText("Não foi possível salvar os dados protegidos.");
                    }
                }).show();
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(request, permissions, grants);
        if (request != 41) return;
        if (grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED) launchService();
        else status.setText("Ative as notificações para manter o estado do bot visível.");
    }

    private void launchService() {
        Intent intent = new Intent(this, BotService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent);
            else startService(intent);
            status.setText("Iniciando o Foxy. Acompanhe o estado na notificação.");
        } catch (RuntimeException ignored) {
            status.setText("O Android recusou o início do serviço.");
        }
    }

    private static TextView text(LinearLayout body, String value) {
        TextView text = new TextView(body.getContext());
        text.setText(value);
        text.setTextSize(16);
        text.setPadding(0, 8, 0, 12);
        body.addView(text);
        return text;
    }

    private static EditText field(LinearLayout body, String hint, boolean secret) {
        EditText input = new EditText(body.getContext());
        input.setHint(hint);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | (secret ? InputType.TYPE_TEXT_VARIATION_PASSWORD : 0));
        if (Build.VERSION.SDK_INT >= 26) input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        body.addView(input);
        return input;
    }

    private static CheckBox check(LinearLayout body, String value, boolean checked) {
        CheckBox checkbox = new CheckBox(body.getContext());
        checkbox.setText(value);
        checkbox.setChecked(checked);
        body.addView(checkbox);
        return checkbox;
    }

    private static void button(LinearLayout body, String title, View.OnClickListener press) {
        Button button = new Button(body.getContext());
        button.setText(title);
        button.setOnClickListener(press);
        body.addView(button);
    }
}
