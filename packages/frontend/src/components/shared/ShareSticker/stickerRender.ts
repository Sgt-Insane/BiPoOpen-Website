import type { StickerData, StickerPlayer } from './stickerData';

// Zeichnet das Story-Overlay als transparentes PNG im Story-Format (1080 x 1920).
// Nur Schrift und Grafik, alles andere bleibt durchsichtig: es liegt in Insta/Snapchat ueber einem eigenen Foto.
// 'light' = weisse Schrift mit Schatten (fuer dunkle Fotos), 'dark' = dunkle Schrift (fuer helle Fotos).

export type StickerTemplate = 'result' | 'curve' | 'player' | 'cups' | 'awards';
export type StickerTheme = 'light' | 'dark';

const WIDTH = 1080;
const HEIGHT = 1920;
// Abstand zu den Bedienelementen von Insta/Snapchat oben und unten
const SAFE_TOP = 250;
const SAFE_BOTTOM = 340;

export type StickerPosition = 'top' | 'middle' | 'bottom';
const PAD = 70;
// Wie die Ueberschriften der Seite: Systemschrift (fett verfuegbar)
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const STICKER_FONT = FONT;
const BRAND = 'WECK BIPO OPEN';

type Ctx = CanvasRenderingContext2D;
type Palette = { text: string; muted: string; line: string; shadow: string | null };

const PALETTES: Record<StickerTheme, Palette> = {
    light: { text: '#FFFFFF', muted: 'rgba(255, 255, 255, .82)', line: 'rgba(255, 255, 255, .55)', shadow: 'rgba(0, 0, 0, .45)' },
    dark: { text: '#0C1E47', muted: 'rgba(12, 30, 71, .72)', line: 'rgba(12, 30, 71, .4)', shadow: null },
};

// Schriften bereit, bevor gezeichnet wird (Systemschrift: meist sofort)
export const loadStickerFonts = async () => {
    try { await document.fonts.ready; } catch { /* egal */ }
};

const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`;

const withShadow = (ctx: Ctx, palette: Palette, draw: () => void) => {
    ctx.save();
    if (palette.shadow) {
        ctx.shadowColor = palette.shadow;
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 4;
    }
    draw();
    ctx.restore();
};

const text = (ctx: Ctx, palette: Palette, value: string, x: number, y: number, options: { weight?: number; size: number; color?: string; align?: CanvasTextAlign; maxWidth?: number }) => {
    withShadow(ctx, palette, () => {
        ctx.font = font(options.weight ?? 800, options.size);
        ctx.fillStyle = options.color ?? palette.text;
        ctx.textAlign = options.align ?? 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(value, x, y, options.maxWidth);
    });
};

// Nie mit … kuerzen: Schriftgroesse, bei der der Text in die Breite passt (hoechstens die gewuenschte)
const fitSize = (ctx: Ctx, value: string, weight: number, size: number, maxWidth: number) => {
    ctx.font = font(weight, size);
    const width = ctx.measureText(value).width;
    return width <= maxWidth ? size : Math.floor(size * maxWidth / width);
};

const roundRect = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
};

const brand = (ctx: Ctx, palette: Palette, data: StickerData, y: number) => {
    const line = [BRAND, data.dateText].filter(Boolean).join('  ·  ');
    text(ctx, palette, line, WIDTH / 2, y, { weight: 700, size: 34, color: palette.muted, align: 'center' });
};

const resultLine = (data: StickerData) => {
    const parts = [data.winnerIndex !== null ? `${data.teams[data.winnerIndex].name} ${data.players.filter(player => player.teamIndex === data.winnerIndex).length > 1 ? 'gewinnen' : 'gewinnt'}` : 'Unentschieden'];
    if (data.durationText) parts.push(data.durationText);
    return parts.join('  ·  ');
};

// ─── Endstand ───
const drawResult = (ctx: Ctx, palette: Palette, data: StickerData) => {
    brand(ctx, palette, data, 70);
    const [left, right] = data.teams;
    const isLoser = (index: number) => data.winnerIndex !== null && data.winnerIndex !== index;
    // Grosser Spielstand, der Doppelpunkt bleibt in der Mitte
    const half = WIDTH / 2 - PAD - 45;
    const size = Math.min(fitSize(ctx, left.score, 900, 330, half), fitSize(ctx, right.score, 900, 330, half));
    text(ctx, palette, ':', WIDTH / 2, 370, { weight: 900, size: 200, align: 'center', color: palette.muted });
    text(ctx, palette, left.score, WIDTH / 2 - 45, 400, { weight: 900, size, align: 'right', color: isLoser(0) ? palette.muted : palette.text });
    text(ctx, palette, right.score, WIDTH / 2 + 45, 400, { weight: 900, size, align: 'left', color: isLoser(1) ? palette.muted : palette.text });

    // Je Team ein Farbbalken, darunter die Namen untereinander
    const column = WIDTH / 2 - PAD - 20;
    let bottom = 0;
    data.teams.forEach((team, index) => {
        const x = index === 0 ? PAD : WIDTH / 2 + 20;
        withShadow(ctx, palette, () => {
            ctx.fillStyle = team.color;
            roundRect(ctx, x, 460, column, 14, 7);
            ctx.fill();
        });
        const lines = team.name.split(' & ');
        const nameSize = Math.min(...lines.map(line => fitSize(ctx, line, 800, 58, column)));
        lines.forEach((line, row) => text(ctx, palette, line, x + column / 2, 540 + row * 66, { weight: 800, size: nameSize, align: 'center', color: isLoser(index) ? palette.muted : palette.text }));
        bottom = Math.max(bottom, 540 + (lines.length - 1) * 66);
    });
    text(ctx, palette, resultLine(data), WIDTH / 2, bottom + 80, { weight: 700, size: 40, color: palette.muted, align: 'center', maxWidth: WIDTH - PAD * 2 });
    let y = bottom + 120;
    data.highlights.forEach(line => {
        y += 74;
        text(ctx, palette, line, WIDTH / 2, y, { weight: 800, size: fitSize(ctx, line, 800, 52, WIDTH - PAD * 2), align: 'center' });
    });
    return y + 30;
};

// ─── Spielverlauf: dieselbe Grafik wie im aufgeklappten Spiel (MatchCupChart, siehe stickerChart.ts) ───
const drawCurve = (ctx: Ctx, palette: Palette, data: StickerData, chart: HTMLImageElement | null) => {
    brand(ctx, palette, data, 70);
    // Endstand in Teamfarben, die Namen stehen in der Legende der Grafik
    const left = data.teams[0].score;
    const right = data.teams[1].score;
    text(ctx, palette, ':', WIDTH / 2, 200, { weight: 900, size: 110, align: 'center' });
    text(ctx, palette, left, WIDTH / 2 - 40, 210, { weight: 900, size: 120, align: 'right', color: data.teams[0].color });
    text(ctx, palette, right, WIDTH / 2 + 40, 210, { weight: 900, size: 120, align: 'left', color: data.teams[1].color });
    if (!chart) return 260;

    const width = WIDTH - PAD * 2;
    const height = chart.height * width / chart.width;
    ctx.drawImage(chart, PAD, 270, width, height);
    return 270 + height + 30;
};

// ─── Ein Spieler ───
const PORTRAIT = 280;
const MAX_TILES_PER_ROW = 3;
const drawPlayer = (ctx: Ctx, palette: Palette, data: StickerData, player: StickerPlayer, portrait?: CanvasImageSource & { width: number; height: number }) => {
    brand(ctx, palette, data, 70);
    const team = data.teams[player.teamIndex];
    let y = 110;
    if (portrait) {
        // Profilbild rund, Rand in der Teamfarbe
        const [cx, cy, r] = [WIDTH / 2, y + PORTRAIT / 2 + 12, PORTRAIT / 2];
        const circle = (radius: number) => { ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); };
        withShadow(ctx, palette, () => { circle(r + 12); ctx.fillStyle = team.color; ctx.fill(); });
        ctx.save();
        circle(r);
        ctx.clip();
        const side = Math.min(portrait.width, portrait.height);
        ctx.drawImage(portrait, (portrait.width - side) / 2, (portrait.height - side) / 2, side, side, cx - r, cy - r, PORTRAIT, PORTRAIT);
        ctx.restore();
        y += PORTRAIT + 40;
    }
    y += 90;
    text(ctx, palette, player.name, WIDTH / 2, y, { weight: 900, size: fitSize(ctx, player.name, 900, 104, WIDTH - PAD * 2), align: 'center' });
    const won = data.winnerIndex === player.teamIndex;
    const opponent = data.teams[1 - player.teamIndex];
    y += 62;
    text(ctx, palette, `${won ? 'Sieg' : data.winnerIndex === null ? 'Unentschieden' : 'Niederlage'} ${team.score} : ${opponent.score} gegen ${opponent.name}`, WIDTH / 2, y, { weight: 700, size: 38, color: palette.muted, align: 'center', maxWidth: WIDTH - PAD * 2 });

    const tiles = [
        { value: `${player.accuracy} %`, label: `${player.hits}/${player.throws} Treffer` },
        { value: player.points, label: 'Becher' },
        { value: String(player.bestStreak), label: 'in Folge' },
        ...(player.bombs ? [{ value: String(player.bombs), label: player.bombs === 1 ? 'Bombe' : 'Bomben' }] : []),
        ...(player.eloDelta !== null ? [{ value: `${player.eloDelta >= 0 ? '+' : '−'}${Math.abs(player.eloDelta)}`, label: 'Elo' }] : []),
    ];
    const gap = 24;
    // Vier Kacheln als 2 x 2, damit keine allein steht
    const TILES_PER_ROW = tiles.length === 4 ? 2 : MAX_TILES_PER_ROW;
    const tileW = (WIDTH - PAD * 2 - gap * (TILES_PER_ROW - 1)) / TILES_PER_ROW;
    y += 58;
    for (let start = 0; start < tiles.length; start += TILES_PER_ROW) {
        const row = tiles.slice(start, start + TILES_PER_ROW);
        // Unvollstaendige Reihe mittig
        const rowLeft = (WIDTH - row.length * tileW - (row.length - 1) * gap) / 2;
        row.forEach((tile, index) => {
            const x = rowLeft + index * (tileW + gap);
            withShadow(ctx, palette, () => {
                ctx.fillStyle = team.color;
                roundRect(ctx, x, y, tileW, 12, 6);
                ctx.fill();
            });
            text(ctx, palette, tile.value, x + tileW / 2, y + 116, { weight: 900, size: 92, align: 'center', maxWidth: tileW });
            text(ctx, palette, tile.label, x + tileW / 2, y + 168, { weight: 700, size: 34, color: palette.muted, align: 'center', maxWidth: tileW });
        });
        y += 220;
    }

    if (!player.award) return y;
    text(ctx, palette, `${player.award.icon}  ${player.award.title}`, WIDTH / 2, y + 50, { weight: 900, size: 56, align: 'center', maxWidth: WIDTH - PAD * 2 });
    text(ctx, palette, player.award.detail, WIDTH / 2, y + 106, { weight: 700, size: 34, color: palette.muted, align: 'center', maxWidth: WIDTH - PAD * 2 });
    return y + 140;
};

// ─── Trefferbild: je Spieler ein Becher-Dreieck, Zahl = Treffer in diesen Becher ───
// Aus Sicht des Werfers wie im Profil: Becher 1 vorne (unten)
const CUP_ROWS = [[6, 7, 8, 9], [3, 4, 5], [1, 2], [0]];
const drawCups = (ctx: Ctx, palette: Palette, data: StickerData) => {
    brand(ctx, palette, data, 70);
    text(ctx, palette, 'Trefferbild', WIDTH / 2, 170, { weight: 900, size: 76, align: 'center' });
    const columns = data.players.length > 4 ? 3 : 2;
    const cell = (WIDTH - PAD * 2) / columns;
    const step = (cell - 40) / 4;
    const radius = step * .44;
    const cellHeight = 100 + step * .87 * 3 + radius * 2 + 50;
    const most = Math.max(1, ...data.players.flatMap(player => player.cups));
    data.players.forEach((player, index) => {
        const team = data.teams[player.teamIndex];
        // Einzel: Spieler nebeneinander. Doppel: je Team eine Zeile
        const inLastRow = Math.floor(index / columns) === Math.floor((data.players.length - 1) / columns);
        const rowCount = inLastRow ? data.players.length - Math.floor(index / columns) * columns : columns;
        const cx = WIDTH / 2 + (index % columns - (rowCount - 1) / 2) * cell;
        const top = 230 + Math.floor(index / columns) * cellHeight;
        text(ctx, palette, player.name, cx, top + 40, { weight: 800, size: fitSize(ctx, player.name, 800, 46, cell - 40), align: 'center' });
        CUP_ROWS.forEach((row, rowIndex) => row.forEach((cup, position) => {
            const x = cx + (position - (row.length - 1) / 2) * step;
            const y = top + 90 + radius + rowIndex * step * .87;
            const hits = player.cups[cup];
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            if (hits) {
                ctx.save();
                ctx.globalAlpha = .55 + .45 * hits / most;
                ctx.fillStyle = team.color;
                ctx.fill();
                ctx.restore();
            }
            ctx.strokeStyle = hits ? palette.text : palette.line;
            ctx.lineWidth = hits ? 5 : 3;
            ctx.stroke();
            // Auf der Teamfarbe immer weiss, unabhaengig von der Schriftfarbe
            if (hits) text(ctx, PALETTES.light, String(hits), x, y + radius * .38, { weight: 900, size: Math.round(radius * 1.05), align: 'center' });
        }));
    });
    return 230 + Math.ceil(data.players.length / columns) * cellHeight;
};

// ─── Titel aller Spieler (nach dem Spiel) ───
const drawAwards = (ctx: Ctx, palette: Palette, data: StickerData) => {
    brand(ctx, palette, data, 70);
    text(ctx, palette, 'Titel', WIDTH / 2, 170, { weight: 900, size: 76, align: 'center' });
    let y = 250;
    data.players.filter(player => player.award).forEach(player => {
        const team = data.teams[player.teamIndex];
        withShadow(ctx, palette, () => {
            ctx.fillStyle = team.color;
            roundRect(ctx, PAD, y, 14, 96, 7);
            ctx.fill();
        });
        text(ctx, palette, player.award!.icon, PAD + 44, y + 70, { weight: 800, size: 60 });
        text(ctx, palette, player.name, PAD + 140, y + 36, { weight: 800, size: fitSize(ctx, player.name, 800, 34, WIDTH - PAD * 2 - 150), color: palette.muted });
        text(ctx, palette, player.award!.title, PAD + 140, y + 90, { weight: 900, size: fitSize(ctx, player.award!.title, 900, 54, WIDTH - PAD * 2 - 150) });
        y += 130;
    });
    return y + 10;
};

export type StickerOptions = {
    theme: StickerTheme;
    position?: StickerPosition;
    panel?: boolean;                        // halbdurchsichtige Flaeche hinter der Schrift, fuer unruhige Fotos
    player?: StickerPlayer;                 // fuer die Vorlage 'player'
    portrait?: HTMLImageElement;            // Profilbild dazu
    chart?: HTMLImageElement | null;        // Becherverlauf als Bild (renderStickerChart) fuer die Vorlage 'curve'
};

const PANEL_COLORS: Record<StickerTheme, string> = { light: 'rgba(12, 18, 32, .58)', dark: 'rgba(255, 255, 255, .74)' };
const PANEL_MARGIN = 30;

// Inhalt erst auf eine Entwurfs-Leinwand zeichnen (Hoehe ergibt sich), dann an die gewaehlte Stelle im Story-Format setzen
export const renderSticker = (data: StickerData, template: StickerTemplate, { theme, position = 'bottom', panel = false, player, portrait, chart = null }: StickerOptions): HTMLCanvasElement => {
    const draft = document.createElement('canvas');
    draft.width = WIDTH;
    draft.height = 1700;
    const ctx = draft.getContext('2d')!;
    const palette = PALETTES[theme];
    const height = template === 'result' ? drawResult(ctx, palette, data)
        : template === 'curve' ? drawCurve(ctx, palette, data, chart)
        : template === 'player' && player ? drawPlayer(ctx, palette, data, player, portrait)
        : template === 'cups' ? drawCups(ctx, palette, data)
        : drawAwards(ctx, palette, data);

    const content = Math.ceil(height);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const top = Math.round(getStickerTop(content, position));
    const target = canvas.getContext('2d')!;
    if (panel) {
        target.fillStyle = PANEL_COLORS[theme];
        roundRect(target, PANEL_MARGIN, top, WIDTH - PANEL_MARGIN * 2, content + 20, 48);
        target.fill();
    }
    target.drawImage(draft, 0, 0, WIDTH, content, 0, top, WIDTH, content);
    return canvas;
};

const getStickerTop = (content: number, position: StickerPosition) =>
    position === 'top' ? SAFE_TOP : position === 'middle' ? (HEIGHT - content) / 2 : HEIGHT - SAFE_BOTTOM - content;

// ─── Schriftfarbe passend zum Foto ───
// Helligkeit (0-255) dort, wo die Schrift liegt. rgba: Bildpunkte wie aus getImageData
export const getBrightness = (rgba: ArrayLike<number>) => {
    let sum = 0;
    for (let i = 0; i < rgba.length; i += 4) sum += .299 * rgba[i] + .587 * rgba[i + 1] + .114 * rgba[i + 2];
    return rgba.length ? sum / (rgba.length / 4) : 0;
};
// Weiss mit Schatten bleibt bis zu mittlerer Helligkeit gut lesbar
export const getThemeForBrightness = (brightness: number): StickerTheme => brightness > 160 ? 'dark' : 'light';

const TEXT_AREA: Record<StickerPosition, [number, number]> = { top: [.13, .5], middle: [.3, .7], bottom: [.42, .82] };
export const getThemeForPhoto = (photo: HTMLImageElement, position: StickerPosition): StickerTheme => {
    const [width, height] = [27, 48];
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const { x, y, w, h } = getCoverCrop(photo.naturalWidth, photo.naturalHeight);
    ctx.drawImage(photo, x, y, w, h, 0, 0, width, height);
    const [from, to] = TEXT_AREA[position].map(share => Math.round(share * height));
    return getThemeForBrightness(getBrightness(ctx.getImageData(0, from, width, to - from).data));
};

// Ausschnitt eines Fotos, der das Story-Format fuellt (mittig, wie background-size: cover)
export const getCoverCrop = (width: number, height: number) => {
    const scale = Math.max(WIDTH / width, HEIGHT / height);
    const w = WIDTH / scale;
    const h = HEIGHT / scale;
    return { x: (width - w) / 2, y: (height - h) / 2, w, h };
};

// Overlay fest auf das Foto gelegt
export const withPhoto = (overlay: HTMLCanvasElement, photo: HTMLImageElement): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d')!;
    const { x, y, w, h } = getCoverCrop(photo.naturalWidth, photo.naturalHeight);
    ctx.drawImage(photo, x, y, w, h, 0, 0, WIDTH, HEIGHT);
    ctx.drawImage(overlay, 0, 0);
    return canvas;
};

export const toPngBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG fehlgeschlagen')), 'image/png'));
