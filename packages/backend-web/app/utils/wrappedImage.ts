import { getMediaUrl, type WrappedPlayer } from '@bipo/shared';

// Bilder zum Teilen im Story-Format (1080 x 1920): Spielertyp-Karte (Folie 10) und Jahreskarte (Folie 11).
// Gezeichnet in den Massen des Designs, hochskaliert.

const WIDTH = 1080;
const HEIGHT = 1920;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
type Ctx = CanvasRenderingContext2D;

const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`;

const createCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    return { canvas, ctx: canvas.getContext('2d')! };
};

// CSS linear-gradient(<angle>deg, ...) ueber ein Rechteck
const cssGradient = (ctx: Ctx, angle: number, x: number, y: number, w: number, h: number, stops: [number, string][]) => {
    const rad = angle * Math.PI / 180;
    const dx = Math.sin(rad);
    const dy = -Math.cos(rad);
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const gradient = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
    stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
    return gradient;
};

// "linear-gradient(160deg, #A 0%, #B 40%, ...)" -> Farbstopps
const parseStops = (css: string) => [...css.matchAll(/(#[0-9A-F]{6}) (\d+)%/gi)].map((match): [number, string] => [Number(match[2]) / 100, match[1]!]);

const roundRect = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

// Text, der zu breit ist, wird kleiner (nie gekuerzt)
const fitText = (ctx: Ctx, value: string, x: number, y: number, weight: number, size: number, maxWidth: number, align: CanvasTextAlign = 'left') => {
    let current = size;
    ctx.font = font(weight, current);
    while (ctx.measureText(value).width > maxWidth && current > 8) {
        current -= 1;
        ctx.font = font(weight, current);
    }
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
};

const loadImage = (src: string) => new Promise<HTMLImageElement | null>(resolve => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
});

// Rundes Profilbild, sonst Initialen auf Grau
const drawAvatar = async (ctx: Ctx, { name, imageId }: { name: string; imageId: string | null }, x: number, y: number, size: number, ring: number) => {
    const image = imageId ? await loadImage(getMediaUrl(imageId)) : null;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2 - ring, 0, Math.PI * 2);
    ctx.clip();
    if (image) {
        const scale = Math.max(size / image.width, size / image.height);
        ctx.drawImage(image, x + (size - image.width * scale) / 2, y + (size - image.height * scale) / 2, image.width * scale, image.height * scale);
    } else {
        ctx.fillStyle = '#DADDE2';
        ctx.fillRect(x, y, size, size);
        ctx.fillStyle = '#4B5159';
        ctx.font = font(800, size * 0.36);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(getInitials(name), x + size / 2, y + size / 2 + size * 0.02);
        ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
};

// BiPo-Open-Logo (quadratisches Bild, Becher in der Mitte)
const drawLogo = async (ctx: Ctx, x: number, y: number, size: number) => {
    const logo = await loadImage('/favicon.png');
    if (logo) ctx.drawImage(logo, x, y, size, size);
};

const drawHeatmap = (ctx: Ctx, cells: number[], x: number, y: number, w: number, cellH: number, gap: number, palette: string[]) => {
    const weeks = cells.length / 7;
    const cellW = (w - gap * (weeks - 1)) / weeks;
    cells.forEach((games, index) => {
        if (games < 0) return;
        ctx.fillStyle = getHeatColor(games, palette)!;
        const column = Math.floor(index / 7);
        const row = index % 7;
        roundRect(ctx, x + column * (cellW + gap), y + row * (cellH + gap), cellW, cellH, Math.min(cellW, cellH) * 0.25);
        ctx.fill();
    });
};

// ─── Spielertyp ───

const shieldPath = (ctx: Ctx, x: number, y: number, w: number, h: number) => {
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h * 0.08);
    ctx.lineTo(x + w, y + h * 0.88);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x, y + h * 0.88);
    ctx.lineTo(x, y + h * 0.08);
    ctx.closePath();
};

export const renderTypeCard = async (player: WrappedPlayer, year: number): Promise<HTMLCanvasElement> => {
    await document.fonts.ready;
    const result = player.type!;
    const type = WRAPPED_TYPES[result.key];
    const { canvas, ctx } = createCanvas();

    const background = ctx.createRadialGradient(WIDTH / 2, HEIGHT * 0.3, 0, WIDTH / 2, HEIGHT * 0.3, HEIGHT * 0.75);
    background.addColorStop(0, '#1E5A44');
    background.addColorStop(0.72, '#0C1E47');
    background.addColorStop(1, '#0C1E47');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Karte wie im Design (262 x 392), dreifach
    const S = 3;
    const cardW = 262 * S;
    const cardH = 392 * S;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = 360;

    await drawLogo(ctx, WIDTH / 2 - 60, 70, 120);
    ctx.fillStyle = type.color;
    ctx.font = font(800, 36);
    ctx.textAlign = 'center';
    ctx.fillText(type.isRare ? 'DEIN SELTENER SPIELERTYP' : 'DEIN SPIELERTYP', WIDTH / 2, 250);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, .45)';
    ctx.shadowBlur = 90;
    ctx.shadowOffsetY = 48;
    shieldPath(ctx, cardX, cardY, cardW, cardH);
    ctx.fillStyle = cssGradient(ctx, 160, cardX, cardY, cardW, cardH, parseStops(type.rim));
    ctx.fill();
    ctx.restore();
    const inset = 7 * S;
    shieldPath(ctx, cardX + inset, cardY + inset, cardW - inset * 2, cardH - inset * 2);
    ctx.fillStyle = cssGradient(ctx, 160, cardX + inset, cardY + inset, cardW - inset * 2, cardH - inset * 2, parseStops(type.fill));
    ctx.fill();
    if (type.isRare) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = cssGradient(ctx, 115, cardX, cardY, cardW, cardH, [[0.18, 'rgba(255,255,255,0)'], [0.32, 'rgba(255,255,255,0.7)'], [0.44, 'rgba(255,255,255,0)'], [0.62, 'rgba(255,255,255,0.45)'], [0.74, 'rgba(255,255,255,0)']]);
        shieldPath(ctx, cardX + inset, cardY + inset, cardW - inset * 2, cardH - inset * 2);
        ctx.fill();
        ctx.restore();
        // "★ SELTEN" oben auf der Karte
        ctx.font = font(900, 30);
        const badgeW = ctx.measureText('★ SELTEN').width + 66;
        roundRect(ctx, WIDTH / 2 - badgeW / 2, cardY - 27, badgeW, 54, 27);
        ctx.fillStyle = '#141414';
        ctx.fill();
        ctx.fillStyle = type.color;
        ctx.textAlign = 'center';
        ctx.fillText('★ SELTEN', WIDTH / 2, cardY + 10);
    }

    ctx.fillStyle = type.ink;
    ctx.textAlign = 'center';
    ctx.font = font(400, 54 * S);
    ctx.fillText(type.icon, WIDTH / 2, cardY + 32 * S + 48 * S);
    ctx.globalAlpha = 0.8;
    ctx.font = font(900, 12 * S);
    if (type.article) ctx.fillText(type.article, WIDTH / 2, cardY + 108 * S);
    ctx.globalAlpha = 1;
    fitText(ctx, type.title.replaceAll('\u00AD', ''), WIDTH / 2, cardY + 140 * S, 900, type.titleSize * S, cardW - 44 * S, 'center');
    ctx.fillStyle = 'rgba(0, 0, 0, .2)';
    ctx.fillRect(cardX + 22 * S, cardY + 152 * S, cardW - 44 * S, 1.5 * S);
    ctx.fillStyle = type.ink;
    fitText(ctx, player.player.name.toUpperCase(), WIDTH / 2, cardY + 174 * S, 900, 15 * S, cardW - 44 * S, 'center');

    // Werte 2 x 3, der passende zum Typ hinterlegt
    WRAPPED_CARD_STATS.forEach((stat, index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        const x = cardX + (30 + column * 110) * S;
        const y = cardY + (204 + row * 29) * S;
        if (type.highlight === stat.key) {
            roundRect(ctx, x - 6 * S, y - 20 * S, 104 * S, 26 * S, 8 * S);
            ctx.fillStyle = 'rgba(255, 255, 255, .45)';
            ctx.fill();
        }
        ctx.fillStyle = type.ink;
        ctx.textAlign = 'left';
        ctx.font = font(800, 19 * S);
        const value = String(result.card[stat.key]);
        ctx.fillText(value, x, y);
        const valueWidth = ctx.measureText(value).width;
        ctx.globalAlpha = 0.85;
        ctx.font = font(800, 12.5 * S);
        ctx.fillText(stat.label, x + valueWidth + 6 * S, y);
        ctx.globalAlpha = 1;
    });
    ctx.globalAlpha = 0.7;
    ctx.font = font(800, 9.5 * S);
    ctx.textAlign = 'center';
    ctx.fillText(`BIPO WRAPPED ${year}`, WIDTH / 2, cardY + 300 * S);
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(255, 255, 255, .75)';
    ctx.font = font(800, 30);
    ctx.fillText('BIPOOPEN.DE/WRAPPED', WIDTH / 2, HEIGHT - 220);
    return canvas;
};

// ─── Jahreskarte ───

export const renderYearCard = async (player: WrappedPlayer, year: number): Promise<HTMLCanvasElement> => {
    await document.fonts.ready;
    const { canvas, ctx } = createCanvas();
    // Karte im Design: 306 x 544
    const S = WIDTH / 306;
    ctx.scale(S, S);
    const W = 306;
    const H = 544;

    ctx.fillStyle = cssGradient(ctx, 170, 0, 0, W, H, [[0, '#F25C6B'], [0.26, '#C93848'], [0.7, '#0C1E47'], [1, '#0C1E47']]);
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'alphabetic';

    // Kopf
    await drawLogo(ctx, 17, 14, 24);
    ctx.font = font(900, 10.5);
    ctx.textAlign = 'left';
    ctx.fillText(`BIPO WRAPPED ${year}`, 44, 30);

    // Spieler und Typ
    await drawAvatar(ctx, player.player, 20, 51, 62, 2.5);
    fitText(ctx, player.player.name, 96, 74, 800, 23, W - 116);
    const type = player.type && WRAPPED_TYPES[player.type.key];
    if (type) {
        const label = `${type.icon} ${type.label}`;
        ctx.font = font(800, 11);
        const pillW = ctx.measureText(label).width + 20;
        roundRect(ctx, 96, 84, pillW, 22, 11);
        ctx.fillStyle = type.color;
        ctx.fill();
        ctx.fillStyle = type.ink;
        ctx.fillText(label, 106, 99);
        ctx.fillStyle = '#FFFFFF';
    }

    // Drei Zahlen
    const stats = [
        { value: String(player.games), label: 'SPIELE' },
        { value: `${Math.round(player.wins / player.games * 100)} %`, label: 'SIEGQUOTE' },
        { value: player.rank ? `#${player.rank}` : '–', label: 'WELTRANGLISTE' },
    ];
    const columnW = (W - 40) / 3;
    stats.forEach((stat, index) => {
        const cx = 20 + columnW * index + columnW / 2;
        if (index) {
            ctx.fillStyle = 'rgba(255, 255, 255, .18)';
            ctx.fillRect(20 + columnW * index, 128, 1, 40);
            ctx.fillStyle = '#FFFFFF';
        }
        ctx.textAlign = 'center';
        ctx.font = font(800, 24);
        ctx.fillText(stat.value, cx, 152);
        ctx.globalAlpha = 0.7;
        ctx.font = font(800, 8.5);
        ctx.fillText(stat.label, cx, 166);
        ctx.globalAlpha = 1;
    });

    // Spieltage
    ctx.textAlign = 'left';
    ctx.globalAlpha = 0.7;
    ctx.font = font(800, 8.5);
    ctx.fillText(`SPIELTAGE ${year}`, 20, 198);
    ctx.globalAlpha = 0.95;
    ctx.textAlign = 'right';
    ctx.fillText(`${player.days} ${player.days === 1 ? 'TAG' : 'TAGE'} AM TISCH`, W - 20, 198);
    ctx.globalAlpha = 0.6;
    ctx.font = font(700, 8);
    ctx.textAlign = 'left';
    WRAPPED_MONTHS.forEach((month, index) => ctx.fillText(month, 20 + index * (W - 40) / 12, 212));
    ctx.globalAlpha = 1;
    drawHeatmap(ctx, player.heatmap, 20, 218, W - 40, 4.6, 1.1, ['rgba(255,255,255,0.13)', '#FF9AA4', '#FFFFFF']);

    // Lieblingspartner
    let top = 283;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    if (player.partner) {
        ctx.globalAlpha = 0.7;
        ctx.font = font(800, 8.5);
        ctx.fillText('LIEBLINGSPARTNER', 20, top);
        ctx.globalAlpha = 1;
        await drawAvatar(ctx, player.partner.player, 20, top + 8, 30, 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        fitText(ctx, player.partner.player.name, 60, top + 22, 800, 14, W - 80);
        ctx.globalAlpha = 0.7;
        ctx.font = font(400, 11);
        const wins = player.partner.wins;
        ctx.fillText(`${player.partner.games} ${player.partner.games === 1 ? 'Spiel' : 'Spiele'} zusammen · ${wins} ${wins === 1 ? 'Sieg' : 'Siege'}`, 60, top + 36);
        ctx.globalAlpha = 1;
        top += 64;
    }

    // Erfolge
    if (player.achievements.length) {
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = 0.7;
        ctx.font = font(800, 8.5);
        ctx.fillText('ERFOLGE', 20, top);
        ctx.globalAlpha = 1;
        player.achievements.forEach((achievement, index) => {
            const cy = top + 21 + index * 35;
            ctx.beginPath();
            ctx.arc(33, cy, 13, 0, Math.PI * 2);
            ctx.fillStyle = achievement.isGold ? 'rgba(247,207,94,0.22)' : 'rgba(255,255,255,0.1)';
            ctx.fill();
            ctx.font = font(400, 14);
            ctx.textAlign = 'center';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(achievement.icon, 33, cy + 5);
            ctx.fillStyle = achievement.isGold ? '#F7CF5E' : '#FFFFFF';
            ctx.textAlign = 'left';
            fitText(ctx, achievement.text, 56, cy + 4.5, 700, 13, W - 76);
        });
    }

    // Fuss: Adresse
    ctx.fillStyle = 'rgba(255, 255, 255, .15)';
    ctx.fillRect(20, H - 46, W - 40, 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = 0.7;
    ctx.font = font(800, 9);
    ctx.textAlign = 'center';
    ctx.fillText('BIPOOPEN.DE/WRAPPED', W / 2, H - 24);
    ctx.globalAlpha = 1;
    return canvas;
};

// ─── Teilen ───

export const canShareFiles = () => !!navigator.canShare?.({ files: [new File([''], 'test.png', { type: 'image/png' })] });

export const shareWrappedImage = async (canvas: HTMLCanvasElement, fileName: string, mode: 'share' | 'download') => {
    const blob = await new Promise<Blob>((resolve, reject) => { canvas.toBlob(result => (result ? resolve(result) : reject(new Error('Das Bild konnte nicht erstellt werden'))), 'image/png'); });
    const file = new File([blob], fileName, { type: 'image/png' });
    if (mode === 'share' && canShareFiles()) {
        try {
            await navigator.share({ files: [file] });
            return;
        } catch (error) {
            // Abgebrochen: nichts tun
            if ((error as DOMException).name === 'AbortError') return;
        }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
};
