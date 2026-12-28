"""Ordner und Dateien des Workers. Alles liegt im Ausgabeordner, geloescht wird nur, was der Worker selbst angelegt hat.

<Ausgabe>/spiele/<gameId>/spiel.json             Einwilligung, Aufteilung
                         /pruefung.html, .json   Pruefseite und ihr Ergebnis
                         /<Aufnahme>/            manifest.json, labels.jsonl, clips.jsonl, clips/, standbilder/, vorschau/
         /datensatz/                             index.jsonl, uebersicht.json (nur Spiele mit Einwilligung)
         /.arbeit/                               halb fertige Spiele, wird beim naechsten Lauf verworfen
"""
import json
import os
import shutil
from contextlib import contextmanager
from pathlib import Path

from aufnahme import RecordingError

GAME_FILES = ('spiel.json', 'pruefung.html', 'pruefung.json')


def read_json(path, default=None):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8-sig'))
    except FileNotFoundError:
        return default
    except ValueError as error:
        raise RecordingError(f'{path} ist beschädigt: {error}') from error


def write_text(path, text):
    """Erst daneben schreiben, dann tauschen: nach einem Absturz ist nie eine halbe Datei da."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + '.neu')
    temporary.write_text(text, encoding='utf-8', newline='\n')
    os.replace(temporary, path)


def write_json(path, data):
    write_text(path, json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def write_jsonl(path, rows):
    write_text(path, ''.join(json.dumps(row, ensure_ascii=False) + '\n' for row in rows))


def read_jsonl(path):
    return [json.loads(line) for line in Path(path).read_text(encoding='utf-8').splitlines() if line]


class Storage:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self.games = self.root / 'spiele'
        self.dataset = self.root / 'datensatz'
        self.work = self.root / '.arbeit'
        self.deleted_file = self.root / 'geloescht.json'
        self.stop_file = self.root / 'beenden'

    def game_folder(self, game_id):
        return self.games / game_id

    def list_games(self):
        return sorted(path.parent.name for path in self.games.glob('*/spiel.json'))

    def find_game(self, game_id):
        game_id = game_id.strip().lower()
        if game_id not in self.list_games():
            raise RecordingError(f'Spiel {game_id} gibt es in {self.games} nicht. Alle Spiele zeigt der Befehl "liste".')
        return game_id

    def read_game(self, game_id):
        return read_json(self.game_folder(game_id) / 'spiel.json')

    def write_game(self, game_id, data):
        write_json(self.game_folder(game_id) / 'spiel.json', data)

    def list_manifests(self, game_id):
        return [read_json(path) for path in sorted(self.game_folder(game_id).glob('*/manifest.json'))]

    def read_labels(self, game_id, manifest):
        return read_jsonl(self.game_folder(game_id) / manifest['recording'] / 'labels.jsonl')

    def deleted_games(self):
        return set(read_json(self.deleted_file, []))

    def clear_work(self):
        # Nur halb fertige Dateien des Workers
        if self.work.exists():
            shutil.rmtree(self.work)

    @contextmanager
    def lock(self, name='worker', message='Der Worker verarbeitet gerade ein Spiel. Bitte warten und noch einmal versuchen.'):
        """Nur einer schreibt. Windows gibt die Sperre auch nach einem Absturz frei."""
        self.root.mkdir(parents=True, exist_ok=True)
        with open(self.root / f'.{name}.sperre', 'a+b') as file:
            try:
                file.seek(0)
                if os.name == 'nt':
                    import msvcrt
                    msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl
                    fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError as error:
                raise RecordingError(message) from error
            try:
                yield
            finally:
                if os.name == 'nt':
                    file.seek(0)
                    msvcrt.locking(file.fileno(), msvcrt.LK_UNLCK, 1)

    def own_files(self, game_id):
        """Alles, was der Worker zu diesem Spiel angelegt hat, laut Manifest. Manifest und spiel.json zuletzt: ist beim
        Loeschen ein Clip gesperrt (offen im Player), findet der naechste Versuch den Rest noch."""
        folder = self.game_folder(game_id)
        files = []
        for path in folder.glob('*/manifest.json'):
            files += [path.parent / name for name in read_json(path).get('files', [])] + [path]
        files += [folder / name for name in reversed(GAME_FILES)]
        inside = folder.resolve()
        return [path for path in files if path.is_file() and path.resolve().is_relative_to(inside)]

    def remove_files(self, folder, files):
        """Loescht die Dateien und danach leere Ordner. Rueckgabe: was fremd ist und deshalb bleibt."""
        for path in files:
            path.unlink()
        for path in sorted((path for path in folder.rglob('*') if path.is_dir()), reverse=True):
            if not any(path.iterdir()):
                path.rmdir()
        if folder.exists() and not any(folder.iterdir()):
            folder.rmdir()
        return [path for path in folder.rglob('*') if path.is_file()] if folder.exists() else []
