// @description Nove paletas e paleta personalizada para Android
// @version 0.5.7
// @author FoxyCord
// @platform android-arm64
"use strict";
(() => {
    const palettes = {
        amber: ["#181419", "#21191E", "#110E13", "#2C2228", "#FFAF78", "#FFF3EC", "#D6BFB7", "#564048"],
        mist: ["#171923", "#202334", "#12141E", "#2C3044", "#B9A7FF", "#F5F0FF", "#C4BDDC", "#494662"],
        aurora: ["#121526", "#171C32", "#0D1020", "#20294A", "#62E8E0", "#EDF4FF", "#B6C7DF", "#394F73"],
        inferno: ["#14161B", "#101217", "#0C0E12", "#20242B", "#F18B59", "#F5F6F8", "#A6ADB9", "#343942"],
        slate: ["#151B24", "#10151D", "#0C1118", "#202A36", "#8DB8EF", "#F0F5FC", "#A9B7CA", "#374455"],
        sand: ["#201D1B", "#171513", "#12100F", "#302A26", "#E7BD91", "#FCF6EF", "#C8B8A9", "#4A4038"],
        amoled: ["#000000", "#080808", "#111111", "#1B1B1B", "#A8B6FF", "#F2F2F2", "#AAAAAA", "#333333"],
        cyberpunk: ["#171025", "#211536", "#2B1C43", "#362453", "#EE76FF", "#F7E8FF", "#B9A4D1", "#50346F"],
        ocean: ["#102433", "#142D40", "#1A394C", "#214456", "#58D3FF", "#EAF8FF", "#A2BDCC", "#345C6D"],
        emerald: ["#10221B", "#142D23", "#1B382B", "#244536", "#55E7AA", "#E9FFF3", "#A3C7B6", "#3D6551"],
        royal: ["#21162B", "#2B1E36", "#352541", "#432F50", "#E8BD69", "#FFF3DC", "#C5B0C9", "#644F6F"],
    };
    const keys = [
        "bg-primary",
        "bg-secondary",
        "bg-tertiary",
        "bg-elevated",
        "accent-color",
        "text-normal",
        "text-muted",
        "ui-border-color",
    ];
    let lastCss = "";
    const choices = [
        { value: "original", label: "Original" },
        { value: "inferno", label: "Grafite Foxy" },
        { value: "slate", label: "Azul-ardósia" },
        { value: "sand", label: "Areia" },
        { value: "amoled", label: "AMOLED" },
        { value: "cyberpunk", label: "Cyberpunk" },
        { value: "ocean", label: "Oceano" },
        { value: "emerald", label: "Esmeralda" },
        { value: "royal", label: "Foxy Real" },
        { value: "aurora", label: "Aurora" },
        { value: "custom", label: "Personalizado" },
        { value: "amber", label: "Foxy Âmbar" },
        { value: "mist", label: "Foxy Neblina" },
    ];
    const s = phoenix.settings.define({
        palette: {
            type: "button",
            title: "Escolher paleta",
            onPress: () => { void choosePalette(); },
        },
        preset: {
            type: "select",
            title: "Paleta de interface",
            options: choices,
            default: "original",
            onChange: () => apply(),
        },
        background: {
            type: "text",
            title: "Fundo personalizado (#RRGGBB)",
            default: "#14161B",
            onChange: () => apply(),
        },
        accent: {
            type: "text",
            title: "Destaque personalizado (#RRGGBB)",
            default: "#F18B59",
            onChange: () => apply(),
        },
        apply: {
            type: "button",
            title: "Aplicar tema",
            onPress: () => apply(),
        },
        reset: {
            type: "button",
            title: "Restaurar tema original",
            onPress: () => {
                s.preset = "original";
                apply();
            },
        },
    });
    function shiftHex(hex, delta) {
        const clamp = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
        const r = parseInt(hex.slice(1, 3), 16) + delta;
        const g = parseInt(hex.slice(3, 5), 16) + delta;
        const b = parseInt(hex.slice(5, 7), 16) + delta;
        return `#${clamp(r)}${clamp(g)}${clamp(b)}`.toUpperCase();
    }
    function isLight(hex) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
    }
    function buildCustomColors(bg, accent) {
        const light = isLight(bg);
        return [
            bg,
            shiftHex(bg, light ? -10 : -5),
            shiftHex(bg, light ? -18 : -10),
            shiftHex(bg, light ? 8 : 12),
            accent,
            light ? "#181A1F" : "#F5F5F5",
            light ? "#555B66" : "#B5BAC1",
            shiftHex(bg, light ? -32 : 28),
        ];
    }
    function apply(feedback = true) {
        try {
            const t = phoenix.themes;
            if (!t?.supported()) {
                if (feedback)
                    phoenix.ui.toast("Temas indisponíveis nesta versão");
                return;
            }
            if (s.preset === "original") {
                if (lastCss) {
                    t.clear();
                    lastCss = "";
                }
                return;
            }
            let colors = palettes[s.preset];
            if (s.preset === "custom") {
                const bg = s.background.trim();
                const ac = s.accent.trim();
                if (!/^#[0-9a-f]{6}$/i.test(bg) || !/^#[0-9a-f]{6}$/i.test(ac)) {
                    phoenix.ui.toast("Use cores #RRGGBB");
                    return;
                }
                colors = buildCustomColors(bg, ac);
            }
            if (!colors)
                return;
            const tokens = keys.map((key, index) => `--${key}: ${colors[index]};`);
            tokens.push(`--channeltextarea-background: ${colors[3]};`);
            const light = s.preset === "aurora"
                ? ".theme-light { --bg-primary: #F1F6FF; --bg-secondary: #E1EAFC; --bg-tertiary: #D7E2F9; --bg-elevated: #F9FBFF; --accent-color: #155DA5; --text-normal: #172445; --text-muted: #465774; --ui-border-color: #BACDEB; --channeltextarea-background: #E1EAFC; }"
                : "";
            const css = `:root { ${tokens.join(" ")} } ${light}`;
            if (css === lastCss)
                return;
            const ok = t.setCss(css);
            if (ok)
                lastCss = css;
            if (feedback)
                phoenix.ui.toast(ok ? "Tema Foxy aplicado" : "Tema incompatível");
        }
        catch {
            if (feedback)
                phoenix.ui.toast("Não foi possível aplicar o tema");
        }
    }
    let active = true;
    async function choosePalette() {
        const i = await phoenix.ui.choose({ title: "Paleta do Discord", options: choices.map(c => c.label) });
        if (!active || !choices[i])
            return;
        s.preset = choices[i].value;
        apply();
    }
    phoenix.commands.register({
        name: "foxytema",
        description: "Escolher as cores da interface do Discord",
        execute: choosePalette,
    });
    phoenix.onUnload(() => { active = false; });
    apply(false);
})();
