// @description Central de controle Android, desempenho visual, áudio, mídia e catálogo
// @version 0.6.3
// @author FoxyCord
// @platform android-arm64
// @permissions http
"use strict";
(() => {
    const ui = phoenix.ui;
    const icon = "res://ic_mana_flower_star";
    const icons = {
        theme: "res://ic_mana_asterisk",
        plugin: "res://ic_mana_collection",
        audio: "res://ic_mana_microphone",
        settings: "res://ic_mana_filter",
        file: "res://ic_mana_clips_gallery",
        code: "res://ic_mana_transcript",
        reload: "res://ic_mana_synchronize",
        check: "res://ic_mana_goal",
    };
    const VERSION = "0.6.3 Alpha";
    const profileLabels = {
        standard: "Padrão",
        compact: "Compacto",
        eco: "Economia",
    };
    let restoreGift;
    let restoreHaptics;
    let page;
    let active = true;
    let shortcutsOpen = false;
    let removeShortcut;
    let activityTab;
    const activityKinds = ["Jogando", "Transmitindo", "Ouvindo", "Assistindo", "Competindo", "Trabalhando"];
    const rpcTypes = {
        Jogando: "0", Transmitindo: "1", Ouvindo: "2", Assistindo: "3", Competindo: "5", Trabalhando: "0",
    };
    const defaultOptions = {
        button1: "", button2: "", link2: "", largeText: "", smallText: "", largeUrl: "", smallUrl: "",
        status: "", platform: "", startedAt: "", endsAt: "", partyCurrent: "", partyMax: "", stream: "",
    };
    const photoUrl = /^https:\/\/[a-z0-9.-]+(?::443)?\/[^\s<>"']+$/i;
    const clockKey = "activityStartedAt";
    const activityKey = "activityCard";
    let storedActivity;
    let activityDraft;
    let activityOptionsPage;
    let pickingDate = false;
    let pickingPhoto = false;
    const maxPhotoBytes = 4 * 1024 * 1024;
    const photoKey = (field) => `${field}Local`;
    const s = phoenix.settings.define({
        activity: {
            type: "button",
            title: "Editar cartão de atividade",
            onPress: () => editActivity(),
        },
        activityEnabled: { type: "switch", title: "Mostrar cartão no meu perfil", default: false, onChange: () => refreshActivity() },
        activityKind: { type: "select", title: "Tipo de atividade", options: activityKinds.map(value => ({ value, label: value })), default: "Jogando", onChange: () => refreshActivity() },
        activityTitle: { type: "text", title: "Nome da atividade", default: "", onChange: () => refreshActivity() },
        activityDetails: { type: "text", title: "Detalhes da atividade", default: "", onChange: () => refreshActivity() },
        activityState: { type: "text", title: "Estado da atividade", default: "", onChange: () => refreshActivity() },
        activityPhoto: { type: "text", title: "Link antigo da capa", default: "", onChange: () => refreshActivity() },
        activityIcon: { type: "text", title: "Link antigo do ícone", default: "", onChange: () => refreshActivity() },
        activityLink: { type: "text", title: "Link da atividade", default: "", onChange: () => refreshActivity() },
        profile: {
            type: "select",
            title: "Perfil de interface",
            options: [
                { value: "standard", label: "Padrão" },
                { value: "compact", label: "Compacto" },
                { value: "eco", label: "Economia" },
            ],
            default: "standard",
            onChange: () => apply(),
        },
        haptics: {
            type: "switch",
            title: "Desativar vibração",
            default: false,
            onChange: () => apply(),
        },
        shortcuts: {
            type: "switch",
            title: "Botão Foxy ao lado da mensagem",
            default: true,
            onChange: () => syncShortcut(),
        },
        panel: {
            type: "button",
            title: "Abrir central FoxyCord",
            onPress: () => home(),
        },
        reset: {
            type: "button",
            title: "Restaurar controles",
            onPress: () => {
                s.profile = "standard";
                s.haptics = false;
                apply();
            },
        },
        info: {
            type: "notice",
            title: "FoxyCord / Android",
            description: "Ajustes de interface, atalhos e ferramentas do FoxyCord.",
        },
    });
    function clear() {
        restoreGift?.();
        restoreHaptics?.();
        restoreGift = undefined;
        restoreHaptics = undefined;
    }
    function apply() {
        const compact = s.profile === "compact" || s.profile === "eco";
        const muted = s.profile === "eco" || s.haptics;
        if (compact && !restoreGift) {
            restoreGift = ui.hide("composer.gift");
        }
        else if (!compact && restoreGift) {
            restoreGift();
            restoreGift = undefined;
        }
        if (muted && !restoreHaptics) {
            restoreHaptics = ui.disableHaptics?.();
        }
        else if (!muted && restoreHaptics) {
            restoreHaptics();
            restoreHaptics = undefined;
        }
    }
    function show(title, sections) {
        if (!active)
            return;
        try {
            page?.close();
        }
        catch { }
        page = ui.openPage({ title, sections });
    }
    const text = (title, body) => ({ type: "text", title, text: body });
    const code = (title, body) => ({
        type: "code",
        title,
        text: body,
        monospace: true,
    });
    const buttons = (title, entries) => ({
        type: "buttons",
        title,
        buttons: entries,
    });
    const back = () => buttons("Navegação", [{ label: "Voltar à central", onPress: home }]);
    const copy = (value) => {
        ui.copy(value);
        ui.toast("Copiado");
    };
    function statusSummary() {
        const profileName = profileLabels[s.profile] ?? s.profile;
        const hapticsState = s.profile === "eco" || s.haptics ? "Desativada" : "Ativa";
        return `Perfil ${profileName} · Vibração ${hapticsState.toLowerCase()}`;
    }
    function diagnostic() {
        let theme = false;
        try {
            theme = !!phoenix.themes?.supported();
        }
        catch { }
        const hapticsState = s.profile === "eco" || s.haptics ? "desativada" : "ativa";
        return [
            `FoxyCord ${VERSION}`,
            `Plataforma: ${phoenix.platform}`,
            `Perfil: ${profileLabels[s.profile] ?? s.profile}`,
            `Vibração: ${hapticsState}`,
            `API de temas: ${theme ? "disponível" : "indisponível"}`,
            `Controle de vibração: ${ui.disableHaptics ? "disponível" : "indisponível"}`,
            `Seleção e compartilhamento WAV: ${ui.foxyPickWav && ui.foxyShareWav ? "disponível" : "indisponível"}`,
            `Sem medição nativa de FPS, CPU ou RAM nesta versão.`,
        ].join("\n");
    }
    const shortcuts = [
        { action: "assistant", label: "Usar IA no chat", icon },
        { action: "audio", label: "Escolher áudio WAV", icon: icons.audio },
        { action: "themes", label: "Trocar paleta", icon: icons.theme },
        { action: "api", label: "Configurar NVIDIA", icon: icons.settings },
        { action: "auto", label: "Respostas automáticas", icon: icons.reload },
        { action: "reactions", label: "Configurar reações", icon: icons.plugin },
    ];
    function launch(action, channelId) {
        if (!active)
            return;
        try {
            const opened = channelId ? ui.foxyOpen?.(action, channelId) : ui.foxyOpen?.(action);
            if (opened)
                return;
            ui.toast("Ative o plugin correspondente em Configurações › FoxyCord");
        }
        catch {
            ui.toast("Não foi possível abrir esse atalho");
        }
    }
    async function shortcutMenu(channelId) {
        if (!active || shortcutsOpen)
            return;
        shortcutsOpen = true;
        try {
            const index = await ui.choose({
                title: "Atalhos Foxy",
                options: [
                    ...shortcuts.map(({ label, icon }) => ({ label, icon })),
                    { label: "Abrir central", icon: icons.plugin },
                ],
            });
            if (!active)
                return;
            const shortcut = shortcuts[index];
            if (shortcut)
                launch(shortcut.action, channelId);
            else if (index === shortcuts.length)
                home();
        }
        catch {
            if (active)
                home(channelId);
        }
        finally {
            shortcutsOpen = false;
        }
    }
    function syncShortcut() {
        if (s.shortcuts && !removeShortcut) {
            removeShortcut = ui.addComposerButton({
                label: "Atalhos Foxy",
                icon,
                tint: 0xFF65E9E3,
                onPress: ctx => { void shortcutMenu(ctx?.channelId ?? undefined); },
            });
        }
        else if (!s.shortcuts && removeShortcut) {
            removeShortcut();
            removeShortcut = undefined;
        }
    }
    function savedActivity() {
        if (storedActivity === undefined) {
            const saved = phoenix.storage?.get(activityKey);
            storedActivity = saved ? { ...saved, rpc: { ...defaultOptions, ...saved.rpc } } : null;
        }
        if (storedActivity)
            return storedActivity;
        return {
            enabled: s.activityEnabled, kind: s.activityKind, title: s.activityTitle,
            details: s.activityDetails, state: s.activityState, link: s.activityLink,
            cover: cardPhoto("activityPhoto") ?? "", icon: cardPhoto("activityIcon") ?? "",
            started: phoenix.storage?.get(clockKey) ?? 0, rpc: { ...defaultOptions },
        };
    }
    function activityTime(activityStartedAt) {
        if (!Number.isFinite(activityStartedAt) || activityStartedAt <= 0 || activityStartedAt > Date.now())
            return "";
        const minutes = Math.floor((Date.now() - activityStartedAt) / 60_000);
        const hours = Math.floor(minutes / 60);
        return hours ? `Há ${hours} h ${minutes % 60} min` : minutes ? `Há ${minutes} min` : "Agora";
    }
    function cardPhoto(field) {
        const local = phoenix.storage?.get(photoKey(field));
        if (typeof local === "string")
            return local || undefined;
        const legacy = s[field].trim();
        return legacy.length <= 2048 && photoUrl.test(legacy) ? legacy : undefined;
    }
    function photoData(bytes) {
        if (bytes.length < 16 || bytes.length > maxPhotoBytes)
            return;
        const at = (offset, ...signature) => signature.every((value, i) => bytes[offset + i] === value);
        const mime = at(0, 0xFF, 0xD8, 0xFF) ? "jpeg"
            : at(0, 137, 80, 78, 71, 13, 10, 26, 10) ? "png"
                : at(0, 82, 73, 70, 70) && at(8, 87, 69, 66, 80) ? "webp" : undefined;
        if (!mime)
            return;
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        const output = [];
        const blockSize = 3 * 8192;
        for (let start = 0; start < bytes.length; start += blockSize) {
            let encoded = "";
            const end = Math.min(start + blockSize, bytes.length);
            for (let offset = start; offset < end; offset += 3) {
                const a = bytes[offset], b = bytes[offset + 1] ?? 0, c = bytes[offset + 2] ?? 0;
                encoded += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)]
                    + (offset + 1 < end ? alphabet[((b & 15) << 2) | (c >> 6)] : "=")
                    + (offset + 2 < end ? alphabet[c & 63] : "=");
            }
            output.push(encoded);
        }
        return `data:image/${mime};base64,${output.join("")}`;
    }
    async function choosePhoto(draft, field) {
        if (!ui.foxyPickPhoto) {
            ui.toast("Instale o APK FoxyCord 0.5.9 para escolher fotos");
            return;
        }
        if (pickingPhoto)
            return;
        pickingPhoto = true;
        try {
            const bytes = await ui.foxyPickPhoto();
            if (!active || activityDraft !== draft || !bytes)
                return;
            const data = photoData(bytes);
            if (!data) {
                ui.toast("Escolha uma foto JPG, PNG ou WebP de até 4 MiB");
                return;
            }
            draft[field] = data;
            updateActivityPreview(draft, true);
        }
        catch {
            if (active)
                ui.toast("Não foi possível abrir ou guardar a foto. O limite é 4 MiB.");
        }
        finally {
            pickingPhoto = false;
        }
    }
    function renderActivity(ctx) {
        if (!ctx.userId || ctx.userId !== ctx.currentUserId)
            return [];
        const activity = savedActivity();
        const title = activity.title.trim().slice(0, 80);
        if (!title)
            return [{ type: "button", label: "Configurar atividade", onPress: editActivity }];
        const link = activity.link.trim();
        return [{
                type: "entry",
                title,
                subtitle: [activity.kind, activityTime(timestamp(activity.rpc?.startedAt ?? "") || activity.started)].filter(Boolean).join(" · "),
                text: [activity.details, activity.state].filter(Boolean).join("\n"),
                avatar: activity.icon || undefined,
                images: activity.cover ? [activity.cover] : undefined,
                actions: [
                    ...(photoUrl.test(link) ? [{ label: activity.rpc?.button1 || "Copiar link", onPress: () => copy(link) }] : []),
                    ...(activity.rpc?.button2 && photoUrl.test(activity.rpc.link2)
                        ? [{ label: activity.rpc.button2, onPress: () => copy(activity.rpc.link2) }] : []),
                    { label: "Editar", onPress: editActivity },
                ],
            }];
    }
    function refreshActivity() {
        if (!savedActivity().enabled) {
            activityTab?.();
            activityTab = undefined;
            return;
        }
        activityTab ??= ui.addProfileTab?.({ title: "Foxy", render: renderActivity });
        activityTab?.update?.();
    }
    function formatActivityDate(value) {
        if (!value || !Number.isFinite(value))
            return "";
        const date = new Date(value);
        const two = (part) => String(part).padStart(2, "0");
        return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} às ${two(date.getHours())}:${two(date.getMinutes())}`;
    }
    async function pickActivityDate(draft, field) {
        if (pickingDate || activityDraft !== draft || !draft.rpc)
            return;
        if (!ui.foxyPickActivityDate) {
            ui.toast("Instale o APK FoxyCord 0.6.3 para abrir o calendário");
            return;
        }
        pickingDate = true;
        try {
            const source = timestamp(draft.rpc[field]);
            const start = field === "startedAt" ? draft.started : timestamp(draft.rpc.startedAt) || draft.started;
            const bytes = await ui.foxyPickActivityDate(source || start || Date.now());
            if (!active || activityDraft !== draft || !bytes)
                return;
            const value = String.fromCharCode(...bytes);
            if (!/^\d{1,15}$/.test(value) || Number(value) <= 0)
                throw Error("Horário inválido");
            draft.rpc[field] = value;
            if (field === "startedAt")
                draft.started = 0;
            updateActivityPreview(draft);
            ui.toast(formatActivityDate(Number(value)));
        }
        catch {
            if (active)
                ui.toast("Não foi possível escolher a data e a hora");
        }
        finally {
            pickingDate = false;
        }
    }
    function previewText(draft) {
        const start = formatActivityDate(timestamp(draft.rpc?.startedAt ?? "") || draft.started);
        const end = formatActivityDate(timestamp(draft.rpc?.endsAt ?? ""));
        return [
            draft.title.trim() || "Nome da atividade",
            [draft.kind, activityTime(timestamp(draft.rpc?.startedAt ?? "") || draft.started), draft.enabled ? "Visível" : "Oculto"].filter(Boolean).join(" · "),
            draft.details.trim(),
            draft.state.trim(),
            start ? `Início · ${start}` : "",
            end ? `Término · ${end}` : "",
            draft.rpc?.partyCurrent && draft.rpc.partyMax ? `Grupo: ${draft.rpc.partyCurrent}/${draft.rpc.partyMax}` : "",
            [draft.link.trim() ? draft.rpc?.button1 || "Abrir link" : "", draft.rpc?.link2 ? draft.rpc.button2 : ""].filter(Boolean).join(" · "),
        ].filter(Boolean).join("\n");
    }
    function updateActivityPreview(draft, photos = false) {
        if (activityDraft !== draft)
            return;
        const summary = previewText(draft);
        for (const target of [page, activityOptionsPage]) {
            if (photos)
                target?.updatePreview?.(summary, draft.cover, draft.icon);
            else
                target?.updatePreview?.(summary);
        }
    }
    function timestamp(value) {
        if (!value.trim())
            return undefined;
        const trimmed = value.trim();
        const date = /^\d{1,15}$/.test(trimmed) ? Number(trimmed)
            : Date.parse(trimmed.replace(" ", "T"));
        return Number.isFinite(date) && date > 0 ? date : NaN;
    }
    function rpcConfig(draft) {
        const rpc = { ...defaultOptions, ...draft.rpc };
        const name = draft.title.trim();
        if (!name)
            throw Error("Informe o nome da atividade.");
        const web = (value) => value.trim() === "" || photoUrl.test(value.trim());
        if (![draft.link, rpc.link2, rpc.largeUrl, rpc.smallUrl, rpc.stream].every(web))
            throw Error("Use links HTTPS completos.");
        if (Boolean(rpc.button2.trim()) !== Boolean(rpc.link2.trim()))
            throw Error("Preencha o nome e o link do segundo botão.");
        if (rpc.button1.trim() && !draft.link.trim())
            throw Error("Preencha o link do primeiro botão.");
        const start = timestamp(rpc.startedAt) ?? (draft.started || undefined);
        const end = timestamp(rpc.endsAt);
        if (Number.isNaN(start) || Number.isNaN(end) || (start && end && end <= start)) {
            throw Error("Confira os horários no calendário. O término precisa ser depois do início.");
        }
        const party = [rpc.partyCurrent.trim(), rpc.partyMax.trim()];
        if (party.some(Boolean) && (!party.every(value => /^[1-9]\d{0,3}$/.test(value))
            || Number(party[0]) > Number(party[1])))
            throw Error("Informe o tamanho atual e máximo do grupo.");
        if (rpc.status.trim() && !["online", "idle", "dnd", "invisible"].includes(rpc.status.trim())) {
            throw Error("Escolha um status válido para a presença.");
        }
        const type = rpcTypes[draft.kind] ?? "0";
        if (type === "1" && !rpc.stream.trim())
            throw Error("Informe o link da transmissão.");
        const remoteImage = (value, legacy) => value.trim() || (photoUrl.test(legacy) ? legacy : "");
        return {
            name, type, details: draft.details.trim(), state: draft.state.trim(),
            button1: draft.link.trim() ? rpc.button1.trim() || "Abrir link" : "",
            button1link: draft.link.trim(), button2: rpc.button2.trim(), button2link: rpc.link2.trim(),
            largeImg: remoteImage(rpc.largeUrl, draft.cover), smallImg: remoteImage(rpc.smallUrl, draft.icon),
            large_text: rpc.largeText.trim(), small_text: rpc.smallText.trim(),
            status: rpc.status.trim(), platform: rpc.platform.trim(),
            timestampsStart: start ? String(start) : "", timestampsStop: end ? String(end) : "",
            partyCurrentSize: party[0], partyMaxSize: party[1], url: type === "1" ? rpc.stream.trim() : "",
        };
    }
    async function exportActivity(draft) {
        if (!ui.foxyShareActivity) {
            ui.toast("Instale o APK FoxyCord 0.6.0 para exportar");
            return;
        }
        try {
            const config = rpcConfig(draft);
            const localPhoto = (draft.cover.startsWith("data:") && !config.largeImg)
                || (draft.icon.startsWith("data:") && !config.smallImg);
            const confirmed = await ui.choose({
                title: "Exportar para o Kizzy",
                message: "Salve o JSON pelo menu do Android e abra o arquivo em Configuração personalizada no Kizzy."
                    + (localPhoto ? " Para usar as fotos locais na presença pública, selecione-as no Kizzy antes de iniciar." : ""),
                options: ["Exportar arquivo", "Cancelar"],
            });
            if (!active || activityDraft !== draft || confirmed !== 0)
                return;
            await ui.foxyShareActivity(JSON.stringify(config, null, 2));
        }
        catch (error) {
            if (active)
                ui.toast(error instanceof Error ? error.message : "Não foi possível exportar a configuração");
        }
    }
    async function importActivity(draft) {
        if (!ui.foxyPickPhoto || pickingPhoto)
            return;
        pickingPhoto = true;
        try {
            const bytes = await ui.foxyPickPhoto();
            if (!active || activityDraft !== draft || !bytes)
                return;
            if (bytes.length > 32 * 1024)
                throw Error("Arquivo muito grande");
            const encoded = Array.from(bytes, byte => "%" + byte.toString(16).padStart(2, "0")).join("");
            const raw = JSON.parse(decodeURIComponent(encoded).replace(/^\uFEFF/, ""));
            if (!raw || typeof raw.name !== "string" || !raw.name.trim())
                throw Error("Nome ausente");
            const value = (key, limit = 2048) => typeof raw[key] === "string" ? raw[key].slice(0, limit) : "";
            const publicImage = (key) => photoUrl.test(value(key)) ? value(key) : "";
            editActivity({
                ...draft,
                title: value("name", 80), details: value("details", 150), state: value("state", 80),
                kind: activityKinds.find(kind => rpcTypes[kind] === value("type")) ?? "Jogando",
                link: value("button1link"), cover: publicImage("largeImg"), icon: publicImage("smallImg"),
                started: 0,
                rpc: {
                    button1: value("button1", 32), button2: value("button2", 32), link2: value("button2link"),
                    largeText: value("large_text", 128), smallText: value("small_text", 128),
                    largeUrl: publicImage("largeImg"), smallUrl: publicImage("smallImg"),
                    status: value("status", 12), platform: value("platform", 16),
                    startedAt: value("timestampsStart", 24), endsAt: value("timestampsStop", 24),
                    partyCurrent: value("partyCurrentSize", 4), partyMax: value("partyMaxSize", 4), stream: value("url"),
                },
            });
        }
        catch {
            if (active)
                ui.toast("Escolha um JSON válido do Kizzy");
        }
        finally {
            pickingPhoto = false;
        }
    }
    function editActivity(activity = savedActivity()) {
        activityOptionsPage?.close();
        activityOptionsPage = undefined;
        const draft = { ...activity, rpc: { ...defaultOptions, ...activity.rpc } };
        activityDraft = draft;
        const input = (title, value, set, limit) => ({
            type: "input", title, placeholder: title, value,
            onChange(value) {
                set(value.slice(0, limit));
                updateActivityPreview(draft);
            },
        });
        const field = (key, title, limit) => input(title, draft[key], text => { draft[key] = text; }, limit);
        const option = (key, title, limit) => input(title, draft.rpc[key], text => { draft.rpc[key] = text; }, limit);
        const preview = () => ({
            type: "preview", text: previewText(draft), cover: draft.cover, icon: draft.icon,
        });
        const backToEditor = {
            label: "Voltar ao editor",
            onPress: () => { activityOptionsPage?.close(); activityOptionsPage = undefined; },
        };
        const detailsPage = (title, sections) => {
            activityOptionsPage?.close();
            activityOptionsPage = ui.openPage({ title, sections: [...sections, buttons("", [backToEditor])] });
        };
        const choice = (title, labels, change) => {
            void ui.choose({ title, options: labels }).then(index => {
                if (!active || activityDraft !== draft || index < 0 || index >= labels.length)
                    return;
                change(index);
                updateActivityPreview(draft);
            }).catch(() => { if (active)
                ui.toast("Não foi possível abrir as opções"); });
        };
        show("Rich Presence Foxy", [
            buttons("Atividade", [
                { label: "Tipo de atividade", onPress: () => choice("Tipo de atividade", [...activityKinds], index => { draft.kind = activityKinds[index]; }) },
            ]),
            field("title", "Nome da atividade", 80),
            field("details", "Detalhes", 150),
            field("state", "Estado", 80),
            buttons("Horários", [
                { label: "Escolher início", onPress: () => { void pickActivityDate(draft, "startedAt"); } },
                { label: "Escolher término", onPress: () => { void pickActivityDate(draft, "endsAt"); } },
                { label: "Começar agora", onPress: () => {
                        if (pickingDate)
                            return;
                        draft.rpc.startedAt = "";
                        draft.started = Date.now();
                        updateActivityPreview(draft);
                    } },
                { label: "Limpar horários", onPress: () => {
                        if (pickingDate)
                            return;
                        draft.rpc.startedAt = draft.rpc.endsAt = "";
                        draft.started = 0;
                        updateActivityPreview(draft);
                    } },
            ]),
            buttons("Personalizar", [
                { label: "Imagens", onPress: () => detailsPage("Imagens", [
                        buttons("Fotos do celular", [
                            { label: "Escolher capa", onPress: () => { void choosePhoto(draft, "cover"); } },
                            { label: "Escolher ícone", onPress: () => { void choosePhoto(draft, "icon"); } },
                            { label: "Remover capa", onPress: () => { if (!pickingPhoto) {
                                    draft.cover = "";
                                    updateActivityPreview(draft, true);
                                } } },
                            { label: "Remover ícone", onPress: () => { if (!pickingPhoto) {
                                    draft.icon = "";
                                    updateActivityPreview(draft, true);
                                } } },
                        ]),
                        option("largeText", "Legenda da capa", 128),
                        option("smallText", "Legenda do ícone", 128),
                        option("largeUrl", "Capa pública · link opcional", 2048),
                        option("smallUrl", "Ícone público · link opcional", 2048),
                        preview(),
                    ]) },
                { label: "Botões e links", onPress: () => detailsPage("Botões e links", [
                        option("button1", "Nome do primeiro botão", 32),
                        field("link", "Link do primeiro botão", 2048),
                        option("button2", "Nome do segundo botão", 32),
                        option("link2", "Link do segundo botão", 2048),
                        option("stream", "Link da transmissão", 2048),
                    ]) },
                { label: "Mais opções", onPress: () => detailsPage("Mais opções", [
                        buttons("Presença", [
                            { label: "Status", onPress: () => choice("Status", ["Padrão", "Online", "Ausente", "Não perturbar", "Invisível"], index => {
                                    draft.rpc.status = ["", "online", "idle", "dnd", "invisible"][index];
                                }) },
                            { label: "Plataforma", onPress: () => choice("Plataforma", ["Padrão", "Computador", "Android", "iOS"], index => {
                                    draft.rpc.platform = ["", "desktop", "android", "ios"][index];
                                }) },
                        ]),
                        option("partyCurrent", "Pessoas no grupo", 4),
                        option("partyMax", "Capacidade do grupo", 4),
                        preview(),
                    ]) },
            ]),
            buttons("Configuração", [
                { label: "Mostrar ou ocultar", onPress: () => { draft.enabled = !draft.enabled; updateActivityPreview(draft); } },
                { label: "Importar configuração JSON", onPress: () => { void importActivity(draft); } },
                { label: "Exportar configuração JSON", onPress: () => { void exportActivity(draft); } },
                { label: "Salvar atividade", onPress: () => {
                        if (pickingPhoto || pickingDate)
                            return;
                        const saved = { ...draft, title: draft.title.trim(), details: draft.details.trim(), state: draft.state.trim(), link: draft.link.trim(), rpc: { ...draft.rpc } };
                        if (saved.enabled && !saved.title) {
                            ui.toast("Informe o nome da atividade");
                            return;
                        }
                        if (saved.link && !photoUrl.test(saved.link)) {
                            ui.toast("Use um link HTTPS válido");
                            return;
                        }
                        const start = timestamp(saved.rpc.startedAt) ?? (saved.started || undefined);
                        const end = timestamp(saved.rpc.endsAt);
                        if (Number.isNaN(start) || Number.isNaN(end) || (start && end && start >= end)) {
                            ui.toast("O término precisa ser depois do início. Confira no calendário.");
                            return;
                        }
                        try {
                            phoenix.storage.set(activityKey, saved);
                            storedActivity = saved;
                            refreshActivity();
                            ui.toast("Atividade salva");
                        }
                        catch {
                            ui.toast("Não foi possível salvar a atividade");
                        }
                    } },
            ]),
            preview(),
        ]);
    }
    function home(channelId) {
        show("FoxyCord", [
            { type: "hero", title: "Central Foxy", text: statusSummary() },
            buttons("Acesso rápido", shortcuts.map(shortcut => ({
                label: shortcut.label,
                icon: shortcut.icon,
                onPress: () => launch(shortcut.action, channelId),
            }))),
            buttons("Ajustes", [
                { label: "Aparência", icon: icons.theme, onPress: appearance },
                { label: "Atividade no perfil", icon: icons.check, onPress: editActivity },
                { label: "Desempenho", onPress: performance },
                { label: "Plugins", icon: icons.plugin, onPress: store },
                { label: "Atualizações", icon: icons.reload, onPress: updates },
            ]),
            buttons("Ajuda", [
                { label: "Inteligência artificial", icon: icons.code, onPress: ai },
                { label: "Voz e áudio", icon: icons.file, onPress: audio },
                { label: "Mídia e arquivos", icon: icons.file, onPress: media },
                { label: "Segurança", icon: icons.check, onPress: security },
                { label: "Diagnóstico", onPress: diagnosticsPage },
            ]),
        ]);
    }
    function diagnosticsPage() {
        show("Diagnóstico", [
            code("Ambiente de execução", diagnostic()),
            buttons("Exportação", [{ label: "Copiar relatório", onPress: () => copy(diagnostic()) }]),
            back(),
        ]);
    }
    function profile(value) {
        s.profile = value;
        apply();
        performance();
    }
    function performance() {
        const current = profileLabels[s.profile] ?? s.profile;
        show("Desempenho", [
            text("Perfil atual", current),
            text("O que cada modo faz", "Padrão mantém a barra completa. Compacto oculta o botão de presente no compositor. Economia também desativa a vibração quando suportada."),
            buttons("Perfis", [
                { label: "Padrão", onPress: () => profile("standard") },
                { label: "Compacto", onPress: () => profile("compact") },
                { label: "Economia", onPress: () => profile("eco") },
                {
                    label: s.profile === "eco"
                        ? "Restaurar vibração e usar Compacto"
                        : s.haptics ? "Restaurar vibração" : "Desativar vibração",
                    onPress: () => {
                        if (s.profile === "eco") {
                            s.profile = "compact";
                            s.haptics = false;
                        }
                        else {
                            s.haptics = !s.haptics;
                        }
                        apply();
                        performance();
                    },
                },
            ]),
            back(),
        ]);
    }
    function appearance() {
        show("Aparência", [
            text("Temas Foxy", "Escolha Foxy Âmbar ou Foxy Neblina para mudar as cores do app. Customize a capa e o ícone na atividade do perfil."),
            buttons("Ações", [
                { label: "Escolher paleta", icon: icons.theme, onPress: () => launch("themes") },
                { label: "Capa e ícone do perfil", icon: icons.file, onPress: editActivity },
                {
                    label: "Restaurar barra e vibração",
                    onPress: () => {
                        s.profile = "standard";
                        s.haptics = false;
                        apply();
                        ui.toast("Interface restaurada");
                    },
                },
            ]),
            back(),
        ]);
    }
    function ai() {
        show("Inteligência artificial", [
            text("NVIDIA NIM", "Configure a chave e o modelo em Configurar NVIDIA. Abra Respostas automáticas para ativar a IA nos chats permitidos."),
            buttons("Atalhos", [
                { label: "Configurar NVIDIA", icon: icons.settings, onPress: () => launch("api") },
                { label: "Editar prompt da IA", icon: icons.code, onPress: () => launch("prompt") },
                { label: "Usar IA no chat", icon, onPress: () => launch("assistant") },
                { label: "Respostas automáticas", icon: icons.reload, onPress: () => launch("auto") },
                {
                    label: "Como transcrever",
                    onPress: () => ui.toast("Pressione a mensagem com WAV ou MP3 e escolha Transcrever áudio"),
                },
            ]),
            text("Conversar com a Foxy", "A Foxy responde quando alguém chama pelo nome ou dá reply a uma mensagem sua. Em Respostas automáticas, você pode configurar o modo global e como a Foxy reage."),
            text("Transcrição experimental", "Anexo WAV ou MP3 de até 130 kB. Requer runtime FoxyCord compatível; mensagens OGG precisam de conversão externa."),
            back(),
        ]);
    }
    function audio() {
        show("Voz e áudio", [
            buttons("Gravações", [
                {
                    label: "Como selecionar um áudio",
                    icon: icons.file,
                    onPress: () => ui
                        .showSheet({
                        title: "Selecionar áudio",
                        text: "Toque em Escolher áudio WAV no menu da estrela ou nas configurações do FoxyCord. Para um WAV anexado, pressione a mensagem e escolha Modificar voz.",
                        options: ["Fechar", "Copiar /foxyvoice"],
                    })
                        .then((i) => {
                        if (i === 1)
                            copy("/foxyvoice");
                    }),
                },
                {
                    label: "Perfis de voz",
                    onPress: () => ui.showSheet({
                        title: "Perfis disponíveis",
                        text: "Grave (-5), Aguda (+5), Rádio, Robótica, Estúdio, Eco e Personalizada (-12 a +12 semitons).",
                        options: ["Fechar"],
                    }),
                },
            ]),
            text("Formatos e privacidade", "WAV PCM 16 bits, mono ou estéreo, até 30 segundos. Conversão local no dispositivo, sem servidor e sem créditos."),
            buttons("Análise e transcrição", [
                { label: "Analisar WAV", onPress: () => ui.toast("Pressione o anexo WAV e escolha Analisar áudio WAV") },
                { label: "Transcrever com NVIDIA", onPress: () => ui.toast("Pressione o anexo WAV ou MP3 e escolha Transcrever áudio") },
            ]),
            back(),
        ]);
    }
    function media() {
        show("Mídia e arquivos", [
            text("Anexos", "Pressione uma mensagem com anexo e selecione Informações do anexo para ver tipo, tamanho, dimensões e copiar o link do arquivo sem baixar."),
            text("Edição local", "A edição visual de imagens, vídeos e GIFs ainda não está disponível dentro do app. O inspetor de anexos funciona offline."),
            back(),
        ]);
    }
    function security() {
        show("Segurança", [
            text("Controle local", "Ferramentas Foxy analisa sinais heurísticos em links (HTTP, encurtadores, punycode, IP direto e domínios imitando Discord) sem abrir o endereço."),
            buttons("Ações", [
                { label: "Copiar comando de análise", onPress: () => copy("/foxylink ") },
                {
                    label: "Restaurar controles",
                    onPress: () => {
                        s.profile = "standard";
                        s.haptics = false;
                        apply();
                        ui.toast("Controles restaurados");
                    },
                },
            ]),
            text("Recuperação", "Desative módulos individualmente nas configurações do FoxyCord caso algum comportamento indesejado ocorra."),
            back(),
        ]);
    }
    function store() {
        const entries = [
            { id: "foxy-center", name: "Central FoxyCord", desc: "Central FoxyCord e perfis de desempenho" },
            { id: "foxy-ai", name: "Assistente Foxy", desc: "Assistente e transcrição via NVIDIA NIM" },
            { id: "foxy-themes", name: "Temas Foxy", desc: "Paletas de interface e tema customizado" },
            { id: "foxy-tools", name: "Ferramentas Foxy", desc: "Reações personalizadas, análise de links e texto" },
            { id: "foxy-media", name: "Mídia e arquivos", desc: "Inspetor de metadados de anexos" },
            { id: "foxy-audio", name: "Voz e áudio", desc: "Modificador e analisador local de WAV" },
        ];
        show("Catálogo", [
            text("Coleção FoxyCord", "Os seis módulos já acompanham o APK compilado. Toque em um módulo para copiar o nome do arquivo."),
            buttons("Módulos", entries.map((entry) => ({
                label: `${entry.name} · ${entry.desc}`,
                onPress: () => copy(`${entry.id}.js`),
            }))),
            back(),
        ]);
    }
    function updates() {
        show("Atualizações", [
            text("Versão instalada", VERSION),
            text("Canal de distribuição", "Alpha local. Não aplique atualizações do loader original do Sunbird para não perder a extensão nativa Foxy."),
            buttons("Ações", [
                { label: "Copiar versão", onPress: () => copy(VERSION) },
                { label: "Copiar diagnóstico", onPress: () => copy(diagnostic()) },
            ]),
            back(),
        ]);
    }
    ui.addHeaderButton({ icon, label: "FoxyCord", onPress: ctx => home(ctx?.channelId ?? undefined) });
    phoenix.commands.register({
        name: "foxy",
        description: "Abre a central FoxyCord",
        execute: () => { home(); },
    });
    apply();
    syncShortcut();
    refreshActivity();
    phoenix.onUnload(() => {
        active = false;
        removeShortcut?.();
        activityTab?.();
        clear();
        try {
            page?.close();
        }
        catch { }
    });
})();
