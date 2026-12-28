"""Pruefseite je Spiel: Bildstreifen je Label, Clip auf Klick, richtig/falsch/unsicher ankreuzen.

Eine einzelne HTML-Datei ohne Server. Sie darf nicht selbst in den Ordner schreiben, deshalb gibt sie das Ergebnis als
Datei aus, die der Befehl "pruefung" uebernimmt.
"""
import json

from ablage import write_text
from datensatz import get_review

PAGE = '''<!doctype html>
<html lang="de">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prüfung</title>
<style>
    body { margin: 0; font: 15px/1.4 system-ui, sans-serif; background: #f3f4f6; color: #111827; }
    header { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; padding: 10px 16px; background: #fff; border-bottom: 1px solid #d1d5db; }
    h1 { font-size: 17px; margin: 0; }
    h2 { font-size: 16px; margin: 24px 0 8px; }
    main { padding: 16px; }
    button, select { font: inherit; padding: 6px 12px; border: 1px solid #9ca3af; border-radius: 8px; background: #fff; color: inherit; cursor: pointer; }
    #save { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
    #cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(420px, 100%), 1fr)); gap: 14px; }
    .card { background: #fff; border: 2px solid #d1d5db; border-radius: 10px; overflow: hidden; }
    .card.ok { border-color: #15803d; }
    .card.falsch { border-color: #b91c1c; }
    .card.unsicher { border-color: #b45309; }
    .media { display: block; width: 100%; padding: 0; border: 0; border-radius: 0; background: #000; }
    .media img, video { display: block; width: 100%; }
    .text { padding: 10px 12px; }
    .title { font-weight: 600; }
    .meta { color: #4b5563; font-size: 13px; }
    .choice { display: flex; gap: 6px; margin-top: 8px; }
    .choice button { flex: 1; }
    .choice button[aria-pressed=true] { background: #111827; border-color: #111827; color: #fff; }
    input { box-sizing: border-box; width: 100%; margin-top: 6px; font: inherit; padding: 6px 8px; border: 1px solid #d1d5db; border-radius: 8px; }
    td, th { text-align: left; padding: 4px 14px 4px 0; }
</style>
<header>
    <h1></h1><span id="progress" class="meta"></span>
    <select id="filter" aria-label="Anzeigen">
        <option value="all">Alle</option><option value="open">Noch offen</option><option value="throw">Würfe</option>
        <option value="turn">Becherstand</option><option value="negative">Ohne Wurf</option><option value="bad">Falsch oder unsicher</option>
    </select>
    <button id="save" type="button">Prüfung speichern</button>
</header>
<main>
    <p class="meta">Bild antippen spielt den Clip. Der Wurf liegt kurz vor dem letzten Bild des Streifens (Moment des Eintragens). Die Datei aus „Prüfung speichern“ übernimmt der Befehl <code>pruefung</code>.</p>
    <div id="cards"></div>
    <div id="excluded"></div>
</main>
<script id="data" type="application/json">__DATA__</script>
<script>
const data = JSON.parse(document.getElementById('data').textContent);
const KEY = 'bipo-pruefung-' + data.gameId;
let review = data.review;
try { review = { ...review, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* ohne Zwischenspeicher */ }
const statusOf = label => review[label.id]?.check === label.check ? review[label.id].status : null;
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const time = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');
const cups = list => list ? (list.length ? list.map(cup => cup + 1).join(', ') : 'keine') : 'unbekannt';
const RESULTS = { hit: 'Treffer', miss: 'Nullwurf', airball: 'Airball', deathcup: 'Deathcup' };

const describe = (label) => {
    const side = label.side ? (label.side === 'left' ? ', links im Bild' : ', rechts im Bild') : '';
    if (label.kind === 'negative') return ['Ohne Wurf', 'Hier darf niemand werfen'];
    if (label.kind === 'turn') return ['Zug ' + label.turn + ': Becherstand', 'Gegner: ' + cups(label.targetCups) + ' · eigene: ' + cups(label.ownCups) + side];
    const extras = [label.bouncer && 'Bouncer', label.bomb && 'Bombe', label.edge && 'Kante Becher ' + (label.edge.cup + 1), label.offTable && 'vom Tisch', label.caught && 'gefangen', label.trickshot && 'Trickshot'].filter(Boolean);
    const cup = label.cup === null ? '' : ' Becher ' + [label.cup, ...label.extraCups].map(value => value + 1).join(' + ');
    return [(label.thrower || 'Unbekannt') + ': ' + (RESULTS[label.result] || label.result || 'unbekannt') + cup + (extras.length ? ' (' + extras.join(', ') + ')' : ''),
        'Zug ' + label.turn + side + ' · stehend: ' + cups(label.standingCups) + (label.timeSource === 'server' ? '' : ' · Zeit ungenau') + (label.truncated ? ' · Clip gekürzt' : '')];
};

const cards = document.getElementById('cards');
const update = () => {
    const done = data.labels.filter(statusOf).length;
    document.getElementById('progress').textContent = done + ' von ' + data.labels.length + ' geprüft';
};
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(review)); } catch { /* geht nur beim Speichern verloren */ } update(); };

const play = (media, label) => {
    const video = el('video');
    const [start, end] = label.window;
    video.src = encodeURI(label.folder + '/' + label.clip);
    video.controls = video.muted = video.autoplay = video.playsInline = true;
    video.addEventListener('loadedmetadata', () => { video.currentTime = start; });
    // Nur das Fenster dieses Labels, in Schleife
    video.addEventListener('timeupdate', () => { if (video.currentTime > end) video.currentTime = start; });
    video.addEventListener('ended', () => { video.currentTime = start; video.play(); });
    media.replaceWith(video);
};

const show = () => {
    const filter = document.getElementById('filter').value;
    cards.replaceChildren(...data.labels.filter(label => {
        const status = statusOf(label);
        return filter === 'all' || filter === label.kind || (filter === 'open' && !status) || (filter === 'bad' && status && status !== 'ok');
    }).map((label) => {
        const card = el('div', 'card ' + (statusOf(label) || ''));
        const [title, meta] = describe(label);
        const image = el('img');
        image.loading = 'lazy';
        image.alt = title;
        image.src = encodeURI(label.folder + '/' + (label.image || label.strip));
        const media = el(label.clip ? 'button' : 'div', 'media');
        media.append(image);
        if (label.clip) { media.type = 'button'; media.addEventListener('click', () => play(media, label)); }
        const text = el('div', 'text');
        text.append(el('div', 'title', title), el('div', 'meta', time(label.videoSeconds) + ' · ' + meta));
        const choice = el('div', 'choice');
        const note = el('input');
        const set = (status) => {
            review[label.id] = { status, check: label.check, note: note.value };
            card.className = 'card ' + status;
            [...choice.children].forEach(button => button.setAttribute('aria-pressed', button.value === status));
            store();
        };
        for (const [status, name] of [['ok', 'Richtig'], ['falsch', 'Falsch'], ['unsicher', 'Unsicher']]) {
            const button = el('button', '', name);
            button.type = 'button';
            button.value = status;
            button.setAttribute('aria-pressed', statusOf(label) === status);
            button.addEventListener('click', () => set(status));
            choice.append(button);
        }
        note.placeholder = 'Notiz';
        note.setAttribute('aria-label', 'Notiz');
        note.value = statusOf(label) ? review[label.id].note || '' : '';
        note.addEventListener('change', () => { if (statusOf(label)) { review[label.id].note = note.value; store(); } });
        text.append(choice, note);
        card.append(media, text);
        return card;
    }));
    update();
};

document.querySelector('h1').textContent = data.title;
document.title = 'Prüfung ' + data.title;
document.getElementById('filter').addEventListener('change', show);
document.getElementById('save').addEventListener('click', () => {
    const labels = Object.fromEntries(data.labels.filter(statusOf).map(label => [label.id, review[label.id]]));
    const link = el('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ gameId: data.gameId, labels }, null, 2)], { type: 'application/json' }));
    link.download = 'pruefung-' + data.gameId + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
});
if (data.excluded.length) {
    const table = el('table');
    const rows = data.excluded.map(entry => [entry.videoSeconds === null ? '–' : time(entry.videoSeconds), entry.thrower || 'Unbekannt', RESULTS[entry.result] || '', entry.text]);
    for (const cells of rows) { const row = el('tr'); row.append(...cells.map(text => el('td', '', text))); table.append(row); }
    document.getElementById('excluded').append(el('h2', '', 'Ausgelassene Würfe'), table);
}
show();
</script>
</html>
'''


def write_page(storage, game_id):
    manifests = storage.list_manifests(game_id)
    labels = []
    for manifest in manifests:
        for label in storage.read_labels(game_id, manifest):
            labels.append({key: value for key, value in label.items() if key != 'action'} | {'folder': manifest['recording']})
    teams = manifests[0]['teams'] if manifests else []
    data = {
        'gameId': game_id,
        'title': ' gegen '.join(str(team.get('name') or 'Team') for team in teams) or game_id,
        'labels': labels,
        'excluded': [entry for manifest in manifests for entry in manifest['excluded']],
        'review': get_review(storage, game_id),
    }
    # Namen stammen aus dem Spiel: "</script>" darf die Seite nicht verlassen
    text = json.dumps(data, ensure_ascii=False).replace('<', '\\u003c')
    write_text(storage.game_folder(game_id) / 'pruefung.html', PAGE.replace('__DATA__', text))
