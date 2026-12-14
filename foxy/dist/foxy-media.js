// @description Inspeção local de anexos e metadados
// @version 0.5.2
// @author FoxyCord
// @platform android-arm64
"use strict";
(() => {
    const ui = phoenix.ui;
    const size = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(2)} MiB` : `${(n / 1024).toFixed(1)} KiB`;
    ui.addMessageAction({
        label: "Informações do anexo",
        visible: (c) => Boolean(c.message?.attachments?.length),
        onPress: (c) => {
            void (async () => {
                const list = (c.message?.attachments || []).slice(0, 10);
                if (!list.length)
                    return;
                const i = list.length === 1
                    ? 0
                    : await ui.choose({ title: "Anexos da mensagem", options: list.map((a) => a.filename) });
                const a = list[i];
                if (!a)
                    return;
                const info = [
                    `Nome: ${a.filename}`,
                    `Tipo: ${a.content_type || "não informado"}`,
                    `Tamanho: ${size(a.size)}`,
                    a.width && a.height ? `Dimensões: ${a.width} × ${a.height} px` : "",
                    a.duration_secs != null ? `Duração: ${a.duration_secs.toFixed(2)} s` : "",
                ]
                    .filter(Boolean)
                    .join("\n");
                const allowed = !a.ephemeral &&
                    /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\//i.test(a.url);
                const choice = await ui.showSheet({
                    title: "Informações do arquivo",
                    text: info,
                    options: allowed ? ["Copiar informações", "Copiar link"] : ["Copiar informações"],
                });
                if (choice === 0) {
                    ui.copy(info);
                    ui.toast("Copiado");
                }
                else if (choice === 1 && allowed) {
                    ui.copy(a.url);
                    ui.toast("Link copiado");
                }
            })().catch(() => ui.toast("Não foi possível ler o anexo"));
        },
    });
})();
