// @description Conjuntos de reações, lembretes de bump e ferramentas de texto
// @version 0.5.2
// @author FoxyCord
// @platform android-arm64
// @permissions discord-read discord-write gateway-read
"use strict";
(() => {
    const ui = phoenix.ui;
    const packs = [
        ["Curti", "👍 ❤️ 🙌 ✨"],
        ["Empolgação", "🔥 🚀 💯 🎉"],
        ["Risadas", "😂 🤣 💀 😹"],
        ["Carinho", "❤️ 💖 🫶 🥰"],
        ["Foxy", "🦊 🌟 🐾 🧡"],
        ["Surpresa", "😮 😱 🤯 👀"],
        ["Tristeza", "😭 💔 🥀 🫂"],
        ["Combinado", "✅ 👌 🤝 🫡"],
    ];
    const customKeys = ["packOne", "packTwo", "packThree"];
    const limits = [{ value: "5", label: "5" }, { value: "10", label: "10" }, { value: "20", label: "20" }];
    const delays = [
        { value: "800", label: "0,8 segundo" },
        { value: "1200", label: "1,2 segundo" },
        { value: "2000", label: "2 segundos" },
    ];
    const snowflake = /^\d{1,20}$/;
    const emoji = /<a?:[A-Za-z0-9_~]{1,32}:\d{1,20}>|\p{Regional_Indicator}{1,2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?)*(?:[\u{E0020}-\u{E007E}]+\u{E007F})?/gu;
    let reactionPage;
    let active = true;
    let applying = false;
    let cancelReactions = false;
    const settings = phoenix.settings.define({
        bumpReminder: {
            type: "button",
            title: "Lembretes de bump",
            onPress: () => { void bumpSettings(); },
        },
        reactionConfig: {
            type: "button",
            title: "Configurar conjuntos de reações",
            onPress: () => reactionSettings(),
        },
        maxReactions: {
            type: "select",
            title: "Máximo de reações por aplicação",
            options: limits,
            default: "10",
        },
        reactionDelay: {
            type: "select",
            title: "Intervalo entre reações",
            options: delays,
            default: "1200",
        },
        shuffleReactions: {
            type: "switch",
            title: "Embaralhar a ordem das reações",
            default: false,
        },
        packOne: { type: "text", title: "Conjunto pessoal 1", default: "" },
        packTwo: { type: "text", title: "Conjunto pessoal 2", default: "" },
        packThree: { type: "text", title: "Conjunto pessoal 3", default: "" },
    });
    function identity(key) {
        return key.includes(":") ? key.slice(key.lastIndexOf(":") + 1) : key.replace(/[\uFE0E\uFE0F]/g, "");
    }
    function parseReactions(input) {
        if (input.length > 650)
            return null;
        const reactions = new Map();
        const separators = /^[\s,;|]*$/;
        let offset = 0;
        for (const match of input.matchAll(emoji)) {
            if (!separators.test(input.slice(offset, match.index)))
                return null;
            const label = match[0];
            const key = label.startsWith("<") ? label.replace(/^<a?:|>$/g, "") : label;
            const id = identity(key);
            if (!reactions.has(id))
                reactions.set(id, { key, label });
            if (reactions.size > 20)
                return null;
            offset = match.index + label.length;
        }
        return separators.test(input.slice(offset)) ? [...reactions.values()] : null;
    }
    function reactionSettings() {
        if (!active)
            return;
        reactionPage?.close();
        const sections = [{
                type: "hero",
                title: "Reações Foxy",
                text: "Cole até 20 emojis. Você pode usar emojis comuns ou códigos do Discord, como <:nome:123456>.",
            }];
        sections.push({
            type: "buttons",
            title: "Aplicação",
            buttons: [
                { label: `Máximo por aplicação · ${settings.maxReactions}`, onPress: () => {
                        void ui.choose({ title: "Máximo por aplicação", options: limits.map(option => option.label) })
                            .then(choice => {
                            if (!active || !limits[choice])
                                return;
                            settings.maxReactions = limits[choice].value;
                            reactionSettings();
                        }).catch(() => ui.toast("Não foi possível alterar o limite"));
                    } },
                { label: `Intervalo · ${delays.find(option => option.value === settings.reactionDelay)?.label ?? delays[1].label}`, onPress: () => {
                        void ui.choose({ title: "Intervalo entre reações", options: delays.map(option => option.label) })
                            .then(choice => {
                            if (!active || !delays[choice])
                                return;
                            settings.reactionDelay = delays[choice].value;
                            reactionSettings();
                        }).catch(() => ui.toast("Não foi possível alterar o intervalo"));
                    } },
                {
                    label: "Parar aplicação de reações",
                    onPress: () => stopReactions(),
                },
                { label: settings.shuffleReactions ? "Ordem · embaralhada" : "Ordem · original", onPress: () => {
                        settings.shuffleReactions = !settings.shuffleReactions;
                        reactionSettings();
                    } },
            ],
        });
        for (const [index, key] of customKeys.entries()) {
            const title = `Conjunto pessoal ${index + 1}`;
            if (settings[key])
                sections.push({ type: "text", title, text: settings[key] });
            sections.push({
                type: "input",
                title,
                placeholder: "Exemplo: 🦊 ✨ 🔥",
                submitLabel: "Salvar conjunto",
                onSubmit(input) {
                    if (!active)
                        return;
                    const reactions = parseReactions(input.trim());
                    if (!reactions?.length) {
                        ui.toast("Cole de 1 a 20 emojis válidos. Separe por espaço ou vírgula.");
                        return;
                    }
                    settings[key] = reactions.map(item => item.label).join(" ");
                    ui.toast("Conjunto salvo");
                    reactionSettings();
                },
            });
            if (settings[key])
                sections.push({
                    type: "buttons",
                    buttons: [{ label: `Limpar conjunto ${index + 1}`, danger: true, onPress: () => {
                                if (!active)
                                    return;
                                settings[key] = "";
                                reactionSettings();
                            } }],
                });
        }
        reactionPage = ui.openPage({ title: "Configurar reações", sections });
    }
    function fromMessage(entry) {
        const name = entry.emoji?.name;
        if (!name)
            return;
        const id = entry.emoji.id;
        if (id && snowflake.test(id) && /^[A-Za-z0-9_~]{1,32}$/.test(name)) {
            return { key: `${name}:${id}`, label: `:${name}:` };
        }
        if (!id)
            return parseReactions(name)?.[0];
    }
    function planReactions(requested, existing) {
        const known = new Set();
        const own = new Set();
        for (const entry of existing) {
            const reaction = fromMessage(entry);
            const key = reaction ? identity(reaction.key) : (entry.emoji?.id ?? entry.emoji?.name);
            if (!key)
                continue;
            known.add(key);
            if (entry.me)
                own.add(key);
        }
        let free = Math.max(0, 20 - existing.length);
        const queue = settings.shuffleReactions ? [...requested] : requested;
        if (settings.shuffleReactions) {
            for (let index = queue.length - 1; index > 0; index--) {
                const swap = Math.floor(Math.random() * (index + 1));
                [queue[index], queue[swap]] = [queue[swap], queue[index]];
            }
        }
        const limit = Number(settings.maxReactions);
        const plan = [];
        for (const reaction of queue) {
            const key = identity(reaction.key);
            if (own.has(key) || (!known.has(key) && free === 0))
                continue;
            if (!known.has(key)) {
                known.add(key);
                free--;
            }
            own.add(key);
            plan.push(reaction);
            if (plan.length >= limit)
                break;
        }
        return plan;
    }
    function reactionFailure(statusCode) {
        if (statusCode === 429)
            return "O Discord limitou as reações. Aguarde antes de tentar de novo.";
        if (statusCode === 403)
            return "O Discord recusou a reação. Confira as permissões ou o acesso ao emoji.";
        if (statusCode === 404)
            return "A mensagem ou o emoji não está mais disponível.";
        return `O Discord recusou a reação (HTTP ${statusCode}).`;
    }
    async function applyReactions(ctx, plan) {
        const channel = ctx.channelId;
        const id = ctx.messageId;
        if (!channel || !snowflake.test(channel) || !snowflake.test(id) || !ctx.currentUserId) {
            ui.toast("Não foi possível confirmar a mensagem ou a conta");
            return;
        }
        let count = 0;
        let reason = "";
        try {
            const delay = Number(settings.reactionDelay);
            for (const [index, reaction] of plan.entries()) {
                if (index > 0)
                    await phoenix.sleep(delay);
                if (!active || cancelReactions)
                    break;
                const actual = await phoenix.discord.me();
                if (!active || cancelReactions)
                    break;
                if (actual?.id !== ctx.currentUserId)
                    throw Error("Conta alterada");
                const path = `/channels/${channel}/messages/${id}/reactions/${encodeURIComponent(reaction.key)}/@me`;
                const response = await phoenix.discord.put(path);
                if (!response.ok) {
                    reason = reactionFailure(response.status);
                    break;
                }
                count++;
            }
        }
        catch {
            reason = "Não foi possível continuar. Confira a conexão e a conta ativa.";
        }
        if (!active)
            return;
        const title = `${count} de ${plan.length} reações adicionadas.`;
        ui.toast(reason ? `${title} ${reason}` : cancelReactions ? `${title} Aplicação cancelada.` : title);
    }
    async function reactionMenu(ctx) {
        if (!active || !ctx.message)
            return;
        if (applying) {
            ui.toast("Já existe um conjunto em andamento. Abra Configurar reações para cancelar.");
            return;
        }
        applying = true;
        cancelReactions = false;
        try {
            const existing = ctx.message.reactions ?? [];
            const options = packs.map(([name, input]) => ({ name, reactions: parseReactions(input) ?? [] }));
            for (const [index, key] of customKeys.entries()) {
                const reactions = parseReactions(settings[key]);
                if (reactions?.length)
                    options.push({ name: `Conjunto pessoal ${index + 1}`, reactions });
            }
            const onMessage = existing.flatMap(entry => fromMessage(entry) ?? []);
            if (onMessage.length)
                options.push({ name: "Reações desta mensagem", reactions: onMessage });
            const choice = await ui.choose({
                title: "Reações Foxy",
                options: [
                    ...options.map(({ name, reactions }) => `${name} · ${reactions.map(r => r.label).join(" ")}`),
                    "Configurar conjuntos pessoais",
                ],
            });
            if (!active || cancelReactions)
                return;
            if (choice === options.length) {
                reactionSettings();
                return;
            }
            const selected = options[choice];
            if (!selected)
                return;
            const plan = planReactions(selected.reactions, existing);
            if (!plan.length) {
                ui.toast("Nenhuma reação nova para adicionar nesta mensagem");
                return;
            }
            const confirm = await ui.choose({
                title: `Adicionar ${plan.length} reações?`,
                message: plan.map(reaction => reaction.label).join(" "),
                options: ["Aplicar", "Cancelar"],
            });
            if (confirm === 0 && active && !cancelReactions)
                await applyReactions(ctx, plan);
        }
        finally {
            applying = false;
        }
    }
    ui.addMessageAction({
        label: "Reações Foxy",
        icon: "res://ic_mana_flower_star",
        visible: ctx => Boolean(ctx.message && ctx.channelId && ctx.messageId
            && (ctx.message.type === 0 || ctx.message.type === 19)),
        onPress: ctx => { void reactionMenu(ctx).catch(() => { if (active)
            ui.toast("Não foi possível abrir as reações"); }); },
    });
    function stopReactions() {
        cancelReactions = true;
        ui.toast(applying ? "Cancelando as próximas reações" : "Nenhuma aplicação em andamento");
    }
    phoenix.commands.register({
        name: "foxyreact",
        description: "Configura os conjuntos de reações ou cancela a aplicação",
        execute: args => {
            if (args.trim().toLowerCase() === "parar") {
                stopReactions();
            }
            else {
                reactionSettings();
            }
        },
    });
    phoenix.onUnload(() => {
        active = false;
        cancelReactions = true;
        reactionPage?.close();
    });
    const bumpKey = "bumpReminders";
    const loadedWatches = phoenix.storage?.get(bumpKey);
    let bumpWatches = Array.isArray(loadedWatches) ? loadedWatches
        .filter(watch => typeof watch?.account === "string" && snowflake.test(watch.account)
        && typeof watch?.channel === "string" && snowflake.test(watch.channel)
        && typeof watch?.bot === "string" && snowflake.test(watch.bot)).slice(0, 12) : [];
    let bumpPage;
    let dismissBump;
    const latestBump = new Map();
    function saveBumpWatches(watches) {
        phoenix.storage.set(bumpKey, watches);
        bumpWatches = watches;
        dismissBump?.();
        dismissBump = undefined;
    }
    function isBumpAlert(message) {
        return Boolean(message?.author?.bot && !message.webhook_id && (message.flags & 64) === 0
            && typeof message.content === "string" && /(?:^|[\s<(])\/bump(?=[:>\s.,!?)]|$)/i.test(message.content));
    }
    async function configureBump(ctx) {
        const account = ctx.currentUserId;
        const channel = ctx.channelId;
        const bot = ctx.message?.author?.id;
        if (!active || !account || !channel || !bot || ![account, channel, bot].every(id => snowflake.test(id))
            || !isBumpAlert(ctx.message))
            return;
        const existing = bumpWatches.find(watch => watch.account === account && watch.channel === channel && watch.bot === bot);
        const choice = await ui.choose({
            title: existing ? "Desligar lembrete de bump?" : "Acompanhar avisos de bump deste bot?",
            message: existing
                ? "O FoxyCord para de exibir os lembretes desse bot no canal."
                : "Quando este bot avisar novamente neste canal, o FoxyCord mostra um aviso. Toque nele para copiar /bump.",
            options: [existing ? "Desligar lembrete" : "Ligar lembrete", "Cancelar"],
        });
        if (!active || choice !== 0 || (await phoenix.discord.me())?.id !== account || !active)
            return;
        if (existing) {
            saveBumpWatches(bumpWatches.filter(watch => watch !== existing));
            ui.toast("Lembrete de bump desligado");
            return;
        }
        if (bumpWatches.some(watch => watch.account === account && watch.channel === channel && watch.bot === bot))
            return;
        if (bumpWatches.length >= 12) {
            ui.toast("Desligue um lembrete antes de adicionar outro");
            return;
        }
        saveBumpWatches([...bumpWatches, { account, channel, bot }]);
        ui.toast("Lembrete de bump ligado neste canal");
    }
    async function bumpAlert(message) {
        if (!active || !bumpWatches.length || !message.guild_id || !snowflake.test(message.guild_id)
            || !isBumpAlert(message))
            return;
        const channel = message.channel_id;
        const bot = message.author.id;
        if (!snowflake.test(message.id) || !bumpWatches.some(watch => watch.channel === channel && watch.bot === bot))
            return;
        const now = Date.now();
        const age = now - Date.parse(message.timestamp);
        const previous = latestBump.get(channel);
        if (!Number.isFinite(age) || age < -30_000 || age > 120_000
            || (previous && (previous.message === message.id || now - previous.time < 10 * 60_000)))
            return;
        const me = await phoenix.discord.me();
        const watch = bumpWatches.find(entry => entry.account === me?.id && entry.channel === channel && entry.bot === bot);
        const latest = latestBump.get(channel);
        if (!active || !watch || (latest && (latest.message === message.id || now - latest.time < 10 * 60_000)))
            return;
        if (latestBump.size >= 32)
            latestBump.clear();
        latestBump.set(channel, { message: message.id, time: now });
        dismissBump?.();
        dismissBump = ui.notify({
            title: "Hora do bump",
            body: "Toque para copiar /bump. Use o comando do DISBOARD no canal do aviso.",
            durationMs: 20_000,
            icon: "res://ic_mana_synchronize",
            onPress: () => {
                if (!active || !bumpWatches.includes(watch))
                    return;
                ui.copy("/bump");
                ui.toast("Comando copiado");
            },
        });
    }
    async function bumpSettings() {
        const account = (await phoenix.discord.me().catch(() => null))?.id;
        if (!active)
            return;
        if (!account) {
            ui.toast("Entre no Discord para configurar os lembretes");
            return;
        }
        const watches = bumpWatches.filter(watch => watch.account === account);
        bumpPage?.close();
        bumpPage = ui.openPage({
            title: "Lembretes de bump",
            sections: [
                { type: "hero", title: "Lembretes de bump", text: `${watches.length} lembretes ativos nesta conta` },
                { type: "text", text: "Pressione um aviso com /bump enviado pelo bot de lembretes e toque em Lembrete de bump. Quando ele lembrar de novo, toque no alerta para copiar o comando." },
                ...(watches.length ? [{
                        type: "buttons",
                        title: "Canais acompanhados",
                        buttons: watches.map(watch => ({
                            label: `Desligar no canal ${watch.channel}`,
                            danger: true,
                            onPress: () => {
                                if (!active)
                                    return;
                                saveBumpWatches(bumpWatches.filter(entry => entry !== watch));
                                void bumpSettings();
                            },
                        })),
                    }] : []),
            ],
        });
    }
    ui.addMessageAction({
        label: "Lembrete de bump",
        icon: "res://ic_mana_synchronize",
        visible: ctx => isBumpAlert(ctx.message),
        onPress: ctx => { void configureBump(ctx).catch(() => { if (active)
            ui.toast("Não foi possível configurar o lembrete"); }); },
    });
    if (phoenix.gateway?.messageCreate) {
        phoenix.on(phoenix.gateway.messageCreate, message => { void bumpAlert(message).catch(() => { }); });
    }
    phoenix.onUnload(() => {
        dismissBump?.();
        bumpPage?.close();
    });
    async function sheet(title, text) {
        const i = await ui.showSheet({ title, text, options: ["Copiar"] });
        if (i === 0) {
            ui.copy(text);
            ui.toast("Copiado");
        }
    }
    function inspect(text) {
        const urls = text.match(/https?:\/\/[^\s<>"']+/gi) || [];
        if (!urls.length)
            return "Nenhum link HTTP(S) encontrado. Isso não comprova segurança.";
        return (urls
            .slice(0, 20)
            .map((raw) => {
            const url = raw.replace(/[),.!?]+$/, "");
            const m = url.match(/^(https?):\/\/([^/?#]+)(?:[/?#]|$)/i);
            if (!m)
                return "Link com formato incomum";
            const host = m[2].toLowerCase();
            const flags = [];
            if (m[1].toLowerCase() !== "https")
                flags.push("sem HTTPS");
            if (host.includes("@"))
                flags.push("credenciais ou domínio disfarçado");
            if (/xn--|[^\x00-\x7f]/.test(host))
                flags.push("domínio internacionalizado");
            if (/^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?$/.test(host) || host.startsWith("[")) {
                flags.push("endereço IP direto");
            }
            if (/(?:^|\.)(?:bit\.ly|tinyurl\.com|t\.co|is\.gd|cutt\.ly|rb\.gy|ow\.ly|buff\.ly|shorturl\.at)(?::\d+)?$/.test(host)) {
                flags.push("encurtador de URL");
            }
            if (/discord|nitro/.test(host) && !/(?:^|\.)(?:discord\.com|discord\.gg|discordapp\.com)(?::443)?$/.test(host)) {
                flags.push("nome Discord em domínio não reconhecido");
            }
            return `${host}\n${flags.length ? flags.join("; ") : "Sem sinais básicos identificados"}`;
        })
            .join("\n\n") +
            "\n\nAnálise local heurística: não verifica reputação nem garante segurança. Nenhum link foi aberto.");
    }
    ui.addMessageAction({
        label: "Ferramentas Foxy",
        visible: (ctx) => Boolean(ctx.message?.content),
        onPress: (ctx) => {
            const text = ctx.message?.content;
            if (!text)
                return;
            void (async () => {
                const n = await ui.choose({
                    title: "Ferramentas Foxy",
                    options: ["Informações do texto", "Verificar links", "Copiar texto", "Limpar espaços"],
                });
                if (n === 0) {
                    const chars = Array.from(text).length;
                    const words = text.match(/\S+/g)?.length ?? 0;
                    const lines = text.split(/\r?\n/).length;
                    await sheet("Informações", `${chars} caracteres Unicode\n${words} palavras\n${lines} linhas`);
                }
                else if (n === 1) {
                    await sheet("Links", inspect(text));
                }
                else if (n === 2) {
                    ui.copy(text);
                    ui.toast("Copiado");
                }
                else if (n === 3) {
                    await sheet("Texto formatado", text
                        .split(/\r?\n/)
                        .map((l) => l.trim().replace(/[^\S\r\n]+/g, " "))
                        .join("\n")
                        .trim());
                }
            })().catch(() => ui.toast("Não foi possível abrir as ferramentas"));
        },
    });
    phoenix.commands.register({
        name: "foxylink",
        description: "Análise local de links",
        execute: async (args) => {
            await sheet("Análise de links", inspect(args));
        },
    });
})();
