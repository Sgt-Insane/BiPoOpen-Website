"""Datensatz ueber alle Spiele: Einwilligung, Aufteilung in Training und Validierung, Index, Loeschen."""
from datetime import datetime

from ablage import read_json, write_json, write_jsonl
from aufnahme import LABEL_FORMAT, RecordingError

VALIDATION_SHARE = 0.2
STATUSES = ('ok', 'falsch', 'unsicher')
# Ohne Namen: fuer das Training unnoetig
INDEX_FIELDS = ('id', 'kind', 'clip', 'image', 'window', 'throwSeconds', 'throwFrame', 'videoSeconds', 'timeSource', 'turn', 'team', 'side',
                'playerIndex', 'result', 'cup', 'extraCups', 'bouncer', 'bomb', 'edge', 'spot', 'offTable', 'caught', 'trickshot',
                'standingCups', 'pendingCups', 'targetCups', 'ownCups', 'truncated')


def now():
    return datetime.now().astimezone().isoformat(timespec='seconds')


def new_game(game_id):
    return {'format': LABEL_FORMAT, 'gameId': game_id, 'createdAt': now(), 'consent': {'given': False, 'at': None}, 'split': None}


def choose_split(storage):
    """Immer ganze Spiele, einmal vergeben bleibt es dabei. Jedes Spiel fuellt auf, was gerade fehlt (3., 8., 13. ... Validierung)."""
    splits = [storage.read_game(game_id).get('split') for game_id in storage.list_games()]
    used = [split for split in splits if split]
    return 'validation' if used.count('validation') < round((len(used) + 1) * VALIDATION_SHARE) else 'train'


def get_review(storage, game_id):
    """Ergebnis der Pruefseite: Label-ID -> {status, check, note}. check passt nur, solange das Label gleich geblieben ist."""
    return (read_json(storage.game_folder(game_id) / 'pruefung.json') or {}).get('labels', {})


def get_status(review, label):
    entry = review.get(label['id'])
    return entry['status'] if entry and entry.get('check') == label['check'] else None


def add_to_dataset(storage, game_id, consent):
    game_id = storage.find_game(game_id)
    if not consent:
        raise RecordingError('Abgelehnt: Ein Spiel kommt nur in den Datensatz, wenn alle Spieler der Aufnahme und der Nutzung als '
                             'Trainingsdaten zugestimmt haben. Bestätige das mit --einwilligung.')
    game = storage.read_game(game_id)
    if not game['consent']['given']:
        game['consent'] = {'given': True, 'at': now()}
    game['split'] = game.get('split') or choose_split(storage)
    storage.write_game(game_id, game)
    build_index(storage)
    return game


def build_index(storage):
    rows = []
    games = []
    for game_id in storage.list_games():
        game = storage.read_game(game_id)
        if not game['consent']['given'] or not game.get('split'):
            continue
        review = get_review(storage, game_id)
        counts = {'throws': 0, 'negatives': 0, 'turns': 0, 'reviewed': 0, 'rejected': 0}
        for manifest in storage.list_manifests(game_id):
            for label in storage.read_labels(game_id, manifest):
                status = get_status(review, label)
                if status in ('falsch', 'unsicher'):
                    counts['rejected'] += 1
                    continue
                counts['reviewed'] += status == 'ok'
                counts[{'throw': 'throws', 'negative': 'negatives', 'turn': 'turns'}[label['kind']]] += 1
                row = {'format': LABEL_FORMAT, 'gameId': game_id, 'split': game['split'], 'reviewed': status == 'ok'}
                row |= {key: label[key] for key in INDEX_FIELDS if key in label}
                for key in ('clip', 'image'):
                    if row.get(key):
                        row[key] = f'spiele/{game_id}/{manifest["recording"]}/{row[key]}'
                rows.append(row)
        games.append({'gameId': game_id, 'split': game['split'], 'consentAt': game['consent']['at'], **counts})
    write_jsonl(storage.dataset / 'index.jsonl', rows)
    write_json(storage.dataset / 'uebersicht.json', {'format': LABEL_FORMAT, 'updatedAt': now(), 'games': games})
    return games


def import_review(storage, path):
    data = read_json(path)
    labels = data.get('labels') if isinstance(data, dict) else None
    if not isinstance(labels, dict) or not isinstance(data.get('gameId'), str):
        raise RecordingError(f'{path} ist keine gespeicherte Prüfung (oder die Datei fehlt)')
    game_id = storage.find_game(data['gameId'])
    known = {label['id'] for manifest in storage.list_manifests(game_id) for label in storage.read_labels(game_id, manifest)}
    review = {}
    for label_id, entry in labels.items():
        if label_id not in known or not isinstance(entry, dict) or entry.get('status') not in STATUSES:
            continue
        review[label_id] = {'status': entry['status'], 'check': str(entry.get('check')), 'note': str(entry.get('note') or '')[:500]}
    write_json(storage.game_folder(game_id) / 'pruefung.json', {'format': LABEL_FORMAT, 'gameId': game_id, 'importedAt': now(), 'labels': review})
    build_index(storage)
    return game_id, review


def delete_game(storage, game_id):
    """Loescht nur Dateien des Workers. Das Spiel wird gemerkt, sonst legt der Waechter es gleich wieder an."""
    files = storage.own_files(game_id)
    write_json(storage.deleted_file, sorted(storage.deleted_games() | {game_id}))
    storage.clear_work()
    # Zuerst aus dem Datensatz: das gilt auch, wenn gleich eine Datei gesperrt ist
    storage.write_game(game_id, storage.read_game(game_id) | {'consent': {'given': False, 'at': None}, 'split': None})
    build_index(storage)
    try:
        return storage.remove_files(storage.game_folder(game_id), files)
    except OSError as error:
        raise RecordingError(f'Spiel {game_id} ist nur teilweise gelöscht, eine Datei ist noch offen ({error}). '
                             'Schließe Prüfseite und Player und führe den Befehl noch einmal aus.') from error
