// @description Modificação de voz e análise WAV no dispositivo, sem serviço externo
// @version 0.5.2
// @author FoxyCord
// @platform android-arm64
// @permissions http
"use strict";
(() => {
    const ui = phoenix.ui;
    const profiles = [
        { id: "deep", label: "Grave (-5 semitons)", semitones: -5 },
        { id: "bright", label: "Aguda (+5 semitons)", semitones: 5 },
        { id: "radio", label: "Rádio (banda + saturação)", semitones: 0 },
        { id: "robot", label: "Robótica (modulação)", semitones: 0 },
        { id: "studio", label: "Estúdio (compressor)", semitones: 0 },
        { id: "echo", label: "Eco (atrasos)", semitones: 0 },
        { id: "custom", label: "Personalizada", semitones: 0 },
    ];
    const MAX = 12 * 1024 * 1024;
    const INV_32768 = 1 / 32768;
    let active = true;
    let busy = false;
    const settings = phoenix.settings.define({
        pitch: {
            type: "number",
            title: "Tom personalizado (semitons)",
            description: "De -12 a +12. Usado no perfil Personalizada.",
            default: 0,
        },
        open: {
            type: "button",
            title: "Selecionar arquivo de áudio",
            onPress: () => { void pick(); },
        },
        info: {
            type: "notice",
            title: "Processamento no dispositivo",
            description: "WAV PCM 16 bits, mono ou estéreo, de 8 a 48 kHz e até 30 segundos. Sem serviço externo, conta ou créditos.",
        },
    });
    function parse(d) {
        if (d.length < 44 || d.length > MAX)
            throw Error("Arquivo WAV fora do limite");
        const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
        const tag = (o) => String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]);
        const end = v.getUint32(4, true) + 8;
        if (tag(0) !== "RIFF" || tag(8) !== "WAVE" || end > d.length || end < 44) {
            throw Error("Arquivo WAV inválido");
        }
        let fmt = -1;
        let start = -1;
        let bytes = 0;
        for (let o = 12; o + 8 <= end;) {
            const len = v.getUint32(o + 4, true);
            const n = o + 8 + len;
            if (n > end)
                throw Error("WAV incompleto");
            const id = tag(o);
            if (id === "fmt " && len >= 16 && fmt < 0)
                fmt = o + 8;
            if (id === "data" && start < 0) {
                start = o + 8;
                bytes = len;
            }
            o = n + (len & 1);
        }
        if (fmt < 0 || start < 0 || v.getUint16(fmt, true) !== 1 || v.getUint16(fmt + 14, true) !== 16) {
            throw Error("Use WAV PCM 16 bits");
        }
        const ch = v.getUint16(fmt + 2, true);
        const hz = v.getUint32(fmt + 4, true);
        const frames = bytes / (ch * 2);
        if ((ch !== 1 && ch !== 2) ||
            hz < 8000 ||
            hz > 48000 ||
            v.getUint16(fmt + 12, true) !== ch * 2 ||
            v.getUint32(fmt + 8, true) !== hz * ch * 2 ||
            !Number.isInteger(frames) ||
            frames < 1 ||
            frames > hz * 30) {
            throw Error("Use WAV mono/estéreo, 8–48 kHz, até 30 segundos");
        }
        return { v, start, ch, hz, frames };
    }
    function analyze(d) {
        const { v, start, ch, hz, frames } = parse(d);
        const total = frames * ch;
        let peak = 0;
        let sumSq = 0;
        let clips = 0;
        for (let i = 0, off = start; i < total; i++, off += 2) {
            const s = v.getInt16(off, true);
            const abs = s < 0 ? -s : s;
            if (abs >= 32767)
                clips++;
            const x = s * INV_32768;
            if (abs > peak)
                peak = abs;
            sumSq += x * x;
        }
        const db = (x) => (x === 0 ? "silêncio" : `${(20 * Math.log10(x)).toFixed(1)} dBFS`);
        const rms = Math.sqrt(sumSq / total);
        return [
            `Formato: WAV PCM de 16 bits`,
            `Canais: ${ch} (${ch === 1 ? "mono" : "estéreo"})`,
            `Frequência: ${hz} Hz`,
            `Duração: ${(frames / hz).toFixed(2)} s`,
            `Pico: ${db(peak * INV_32768)}`,
            `RMS: ${db(rms)}`,
            `Amostras no limite: ${clips}`,
        ].join("\n");
    }
    // As janelas de Hann sobrepostas preservam a duração da gravação.
    async function convert(d, mode) {
        const { v, start, ch, hz, frames } = parse(d);
        const p = profiles[mode];
        if (!p)
            throw Error("Perfil inválido");
        const sem = p.id === "custom"
            ? Math.max(-12, Math.min(12, Number.isFinite(settings.pitch) ? settings.pitch : 0))
            : p.semitones;
        const ratio = Math.pow(2, sem / 12);
        // Keep window even so half-shifted Hann windows sum to 1.0 identically.
        const window = Math.max(32, Math.round(hz * 0.05) & ~1);
        const half = window >> 1;
        const delayFrames = Math.round(hz * 0.19);
        const delay2Frames = delayFrames * 2;
        const totalSamples = frames * ch;
        const pcmOffset = d.byteOffset + start;
        const pcm = pcmOffset % 2 === 0 ? new Int16Array(d.buffer, pcmOffset, totalSamples) : undefined;
        const sample = (i) => (pcm ? pcm[i] : v.getInt16(start + i * 2, true)) * INV_32768;
        const pitched = sem !== 0;
        const hann = pitched ? new Float32Array(window) : undefined;
        if (hann) {
            const k = (2 * Math.PI) / window;
            for (let i = 0; i < window; i++) {
                hann[i] = 0.5 - 0.5 * Math.cos(k * i);
            }
        }
        const out = new Uint8Array(44 + totalSamples * 2);
        const w = new DataView(out.buffer);
        const put = (o, s) => {
            for (let i = 0; i < s.length; i++)
                out[o + i] = s.charCodeAt(i);
        };
        put(0, "RIFF");
        w.setUint32(4, out.length - 8, true);
        put(8, "WAVE");
        put(12, "fmt ");
        w.setUint32(16, 16, true);
        w.setUint16(20, 1, true);
        w.setUint16(22, ch, true);
        w.setUint32(24, hz, true);
        w.setUint32(28, hz * ch * 2, true);
        w.setUint16(32, ch * 2, true);
        w.setUint16(34, 16, true);
        put(36, "data");
        w.setUint32(40, out.length - 44, true);
        const low = new Float64Array(ch);
        const slow = new Float64Array(ch);
        const env = new Float64Array(ch);
        const lpf = 1 - Math.exp((-2 * Math.PI * 2800) / hz);
        const hpf = 1 - Math.exp((-2 * Math.PI * 300) / hz);
        const robotStep = (2 * Math.PI * 65) / hz;
        const fadeLen = Math.max(1, hz * 0.005);
        const invFade = 1 / fadeLen;
        const lastFrame = frames - 1;
        const pitchDelta = ratio - 1;
        const maxSample = 32767 * INV_32768;
        let wa = 0, wb = 0, ia = 0, ib = 0, ta = 0, tb = 0;
        for (let i = 0; i < frames; i++) {
            if (hann) {
                const a = i % window;
                const b = (a + half) % window;
                wa = hann[a];
                wb = hann[b];
                const posA = i + pitchDelta * (a - half);
                const posB = i + pitchDelta * (b - half);
                ia = Math.floor(posA);
                ib = Math.floor(posB);
                ta = posA - ia;
                tb = posB - ib;
            }
            const fade = i < fadeLen ? i * invFade : lastFrame - i < fadeLen ? (lastFrame - i) * invFade : 1;
            const robotMod = p.id === "robot" ? 0.25 + 0.75 * Math.sin(robotStep * i) : 1;
            for (let c = 0; c < ch; c++) {
                const baseIdx = i * ch + c;
                let x;
                if (pitched) {
                    const sA0 = ia >= 0 && ia < frames ? sample(ia * ch + c) : 0;
                    const sA1 = ia + 1 >= 0 && ia + 1 < frames ? sample((ia + 1) * ch + c) : 0;
                    const sB0 = ib >= 0 && ib < frames ? sample(ib * ch + c) : 0;
                    const sB1 = ib + 1 >= 0 && ib + 1 < frames ? sample((ib + 1) * ch + c) : 0;
                    x = (sA0 + (sA1 - sA0) * ta) * wa + (sB0 + (sB1 - sB0) * tb) * wb;
                }
                else {
                    x = sample(baseIdx);
                }
                if (p.id === "radio") {
                    slow[c] += hpf * (x - slow[c]);
                    low[c] += lpf * (x - slow[c] - low[c]);
                    x = Math.tanh(low[c] * 2.6) * 0.65;
                }
                else if (p.id === "robot") {
                    x *= robotMod;
                }
                else if (p.id === "echo") {
                    const d1 = i >= delayFrames ? sample((i - delayFrames) * ch + c) : 0;
                    const d2 = i >= delay2Frames ? sample((i - delay2Frames) * ch + c) : 0;
                    x = 0.7 * x + 0.23 * d1 + 0.11 * d2;
                }
                else if (p.id === "studio") {
                    const ax = x < 0 ? -x : x;
                    const decayed = env[c] * 0.9995;
                    env[c] = ax > decayed ? ax : decayed;
                    const gain = env[c] > 0.25 ? Math.pow(0.25 / env[c], 0.55) : 1;
                    x = x * gain * 1.3;
                }
                x *= fade;
                if (x > maxSample)
                    x = maxSample;
                else if (x < -1)
                    x = -1;
                w.setInt16(44 + baseIdx * 2, Math.round(x * 32768), true);
            }
            if ((i & 8191) === 8191) {
                if (!active)
                    throw Error("Conversão cancelada");
                await phoenix.sleep(1);
            }
        }
        return out;
    }
    const valid = (a) => !a.ephemeral &&
        /\.wav$/i.test(a.filename) &&
        a.size >= 44 &&
        a.size <= MAX &&
        /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/attachments\//i.test(a.url);
    async function action(source, analysis = false) {
        if (!active)
            return;
        if (busy) {
            ui.toast("Já existe um áudio em processamento");
            return;
        }
        busy = true;
        try {
            if (!analysis && !ui.foxyShareWav) {
                ui.toast("Este módulo precisa do APK FoxyCord 0.4 ou superior");
                return;
            }
            const mode = analysis
                ? 0
                : await ui.choose({ title: "Modificar voz", options: profiles.map((p) => p.label) });
            if (!profiles[mode] || !active)
                return;
            const confirm = await ui.choose({
                title: analysis ? "Analisar áudio" : "Processar áudio",
                message: "O áudio será processado no dispositivo. Nenhum serviço externo receberá a gravação.",
                options: ["Continuar", "Cancelar"],
            });
            if (confirm !== 0 || !active)
                return;
            const bytes = await source();
            if (!bytes || !active)
                return;
            if (analysis) {
                const report = analyze(bytes);
                if ((await ui.showSheet({
                    title: "Informações de áudio",
                    text: report,
                    options: ["Copiar relatório"],
                })) === 0 &&
                    active) {
                    ui.copy(report);
                }
                return;
            }
            ui.toast("Processando áudio...");
            const out = await convert(bytes, mode);
            if (!active)
                return;
            const sizeKiB = (out.length / 1024).toFixed(1);
            const shareChoice = await ui.choose({
                title: "Áudio processado",
                message: `Perfil: ${profiles[mode].label}\nFormato: WAV PCM 16 bits (${sizeKiB} KiB)`,
                options: ["Compartilhar arquivo", "Descartar"],
            });
            if (shareChoice === 0 && active) {
                if (!(await ui.foxyShareWav(out)))
                    throw Error("Não foi possível compartilhar");
                if (active)
                    ui.toast("Selecione o destino no Android");
            }
        }
        catch (e) {
            if (active)
                ui.toast(e instanceof Error ? e.message : "Não foi possível processar o áudio");
        }
        finally {
            busy = false;
        }
    }
    async function attachment(ctx) {
        const files = (ctx.message?.attachments || []).filter(valid).slice(0, 10);
        if (!files.length)
            return;
        const i = files.length === 1 ? 0 : await ui.choose({ title: "Escolher áudio", options: files.map((a) => a.filename) });
        const a = files[i];
        if (!a || !active)
            return;
        const res = await phoenix.fetch(a.url);
        if (!res.ok || !res.bytes)
            throw Error("Falha ao ler o anexo");
        return res.bytes();
    }
    async function pick() {
        if (!ui.foxyPickWav) {
            ui.toast("Requer APK FoxyCord 0.4 ou superior");
            return;
        }
        await action(async () => (await ui.foxyPickWav()) ?? undefined);
    }
    ui.addMessageAction({
        label: "Analisar áudio WAV",
        visible: (ctx) => Boolean(ctx.message?.attachments?.some(valid)),
        onPress: (ctx) => { void action(() => attachment(ctx), true); },
    });
    ui.addMessageAction({
        label: "Modificar voz",
        visible: (ctx) => Boolean(ctx.message?.attachments?.some(valid)),
        onPress: (ctx) => { void action(() => attachment(ctx)); },
    });
    phoenix.commands.register({
        name: "foxyvoice",
        description: "Selecionar um WAV para modificar a voz",
        execute: () => pick(),
    });
    phoenix.onUnload(() => {
        active = false;
    });
})();
