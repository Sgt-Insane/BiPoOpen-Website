"""BiPo Video-Worker: schneidet Aufnahmen von /Aufnahme in Clips je Wurf und legt Labels dazu. Anleitung: README.md"""
import argparse
import hashlib
import logging
import os
import shutil
import sys
import time
from logging.handlers import RotatingFileHandler
from pathlib import Path

import cv2

from ablage import Storage, read_json, write_json, write_jsonl
from aufnahme import (KNOWN_RECORDING_FORMAT, LABEL_FORMAT, MAX_DURATION_DRIFT, VIDEO_EXTENSIONS, Config, RecordingError, get_duration_drift,
                      get_game_id, get_recording_id, load_log, plan_game, short_hash)
from datensatz import add_to_dataset, build_index, delete_game, get_review, import_review, new_game, now
from pruefseite import write_page
from schnitt import CopyError, Stopped, cut_clips, extract_images, nearest, scan_video

log = logging.getLogger('video-worker')

POLL_SECONDS = 5


def format_size(size):
    return f'{size / 1e9:.2f} GB'.replace('.', ',') if size >= 1e9 else f'{size / 1e6:.1f} MB'.replace('.', ',')


# ─── Ein Spiel ───
def build_game(video, copy, info, plan, folder, recording, should_stop):
    """Schneidet ein Spiel in den Ordner folder und gibt Labels und Clips zurueck."""
    for name in ('clips', 'standbilder', 'vorschau'):
        (folder / name).mkdir(parents=True)
    cuts = cut_clips(video, info, plan.clips, folder / 'clips', copy, should_stop)
    labels, clip_rows = [], []
    for clip in plan.clips:
        if should_stop():
            raise Stopped
        cut = cuts[clip.name]
        origin = cut.times[0]
        stills, strips = [], []
        for number, label in enumerate(clip.labels):
            start, end = label['window']
            seconds = label.get('videoSeconds')
            strip = f'vorschau/{clip.name}-{number + 1}.jpg'
            moments = [start + (seconds - start) * part for part in (0.25, 0.5, 0.75, 1)] if seconds is not None else [start + (end - start) * part for part in (0.1, 0.37, 0.63, 0.9)]
            strips.append((moments, folder / strip))
            row = {'format': LABEL_FORMAT, **recording, **label, 'clip': f'clips/{cut.file}', 'strip': strip,
                   # In Sekunden ab Clipbeginn. Der Clip faengt am Schluesselbild davor an, also etwas frueher
                   'window': [round(max(0, start - origin), 3), round(end - origin, 3)]}
            if seconds is None:
                row['videoSeconds'] = round(start, 3)
            else:
                row |= {'throwSeconds': round(seconds - origin, 3), 'throwFrame': nearest(cut.times, seconds)}
            labels.append(row)
        for still in [still for still in plan.stills if still['clipName'] == clip.name]:
            image = f'standbilder/zug-{still["turn"]:03d}.jpg'
            stills.append((still['videoSeconds'], folder / image))
            labels.append({'format': LABEL_FORMAT, **recording, **{key: value for key, value in still.items() if key != 'clipName'}, 'image': image})
        extract_images(folder / 'clips', cut, copy, stills, strips)
        clip_rows.append({'clip': f'clips/{cut.file}', 'kind': clip.kind, 'videoSeconds': round(origin, 3),
                          'frameTimes': [round(value - origin, 3) for value in cut.times], 'labels': [label['id'] for label in clip.labels]})
    for label in labels:
        # Aendert sich das Label, gilt eine alte Pruefung nicht mehr
        label['check'] = short_hash(*(label.get(key) for key in ('team', 'playerIndex', 'result', 'cup', 'extraCups', 'bouncer', 'targetCups', 'ownCups', 'videoSeconds')), length=8)
    return labels, clip_rows


def check_space(storage, video, info, plan):
    needed = video.stat().st_size * min(1, 1.5 * sum(clip.end - clip.start for clip in plan.clips) / max(info.times[-1], 1)) + 100e6
    free = shutil.disk_usage(storage.root).free
    if free < needed:
        raise RecordingError(f'Zu wenig Speicher in {storage.root}: {format_size(free)} frei, gebraucht werden etwa {format_size(needed)}')


def process_game(storage, video, data, game, game_id, recording_id, info, fingerprint, config, should_stop):
    copy = info.can_copy
    while True:
        plan = plan_game(game, data, recording_id, info.times, config)
        check_space(storage, video, info, plan)
        storage.clear_work()
        folder = storage.work / recording_id / game_id
        folder.mkdir(parents=True)
        source = {'gameId': game_id, 'source': video.name, 'recording': recording_id}
        try:
            labels, clips = build_game(video, copy, info, plan, folder, source, should_stop)
            break
        except CopyError as error:
            if not copy:
                raise RecordingError(str(error)) from error
            log.warning('  Kopieren ohne Neukodierung geht nicht (%s), es wird neu kodiert', error)
            copy = False
            info = scan_video(video, should_stop, raw=False)

    drift = get_duration_drift(data, info.times[-1])
    warnings = []
    if drift is None:
        warnings.append('Die Aufnahme wurde nicht sauber beendet')
    elif abs(drift) > MAX_DURATION_DRIFT:
        warnings.append(f'Video und Uhrzeit passen nicht zusammen ({drift:.1f} s), Wurfzeiten in der Prüfseite ansehen')
    if any(label.get('timeSource') == 'arrival' for label in labels):
        warnings.append('Mehrere Handys ohne gemeinsame Uhr: Wurfzeiten sind ungenau')
    write_jsonl(folder / 'labels.jsonl', labels)
    write_jsonl(folder / 'clips.jsonl', clips)
    files = sorted(path.relative_to(folder).as_posix() for path in folder.rglob('*') if path.is_file())
    size = sum((folder / name).stat().st_size for name in files)
    counts = {kind: sum(label['kind'] == kind for label in labels) for kind in ('throw', 'negative', 'turn')}
    manifest = {
        'format': LABEL_FORMAT, 'gameId': game_id, 'recording': recording_id, 'createdAt': now(), 'source': {'file': video.name, **fingerprint},
        'recordingFormat': data.get('format'), 'gameIdFromRecording': not game_id.startswith('alt-'), 'liveId': game.get('liveId'),
        'teams': game.get('teams') or [], 'leftTeam': data.get('leftTeam'), 'video': data['video'], 'camera': data.get('camera'),
        'interruptions': data.get('interruptions') or [], 'durationSeconds': round(info.times[-1], 3), 'durationDrift': None if drift is None else round(drift, 3),
        'reencoded': not copy, 'config': vars(config), 'throwsInLog': plan.throw_count, 'counts': counts, 'excluded': plan.excluded,
        'warnings': warnings, 'bytes': size, 'files': files,
    }
    write_json(folder / 'manifest.json', manifest)

    game_folder = storage.game_folder(game_id)
    target = game_folder / recording_id
    if (target / 'manifest.json').exists():
        # --neu: nur die eigenen Dateien der alten Fassung ersetzen
        old = [path for path in storage.own_files(game_id) if path.is_relative_to(target)]
        storage.remove_files(target, old)
    if target.exists():
        raise RecordingError(f'In {target} liegen fremde Dateien, bitte zuerst wegräumen')
    game_folder.mkdir(parents=True, exist_ok=True)
    if not (game_folder / 'spiel.json').exists():
        storage.write_game(game_id, new_game(game_id))
    os.replace(folder, target)
    write_page(storage, game_id)
    if storage.read_game(game_id)['consent']['given']:
        build_index(storage)

    log.info('  %s Würfe, %s Szenen ohne Wurf, %s Standbilder, %s ausgelassen', counts['throw'], counts['negative'], counts['turn'], len(plan.excluded))
    for entry in plan.excluded:
        seconds = f'{entry["videoSeconds"]:.1f} s' if entry['videoSeconds'] is not None else 'ohne Zeit'
        log.info('    ausgelassen: Zug %s (%s): %s', entry['turn'], seconds, entry['text'])
    for warning in warnings:
        log.warning('  Achtung: %s', warning)
    log.info('  Prüfseite: %s', game_folder / 'pruefung.html')
    return size


# ─── Eine Aufnahme ───
def process_recording(storage, video, data_file, config, force=False, should_stop=lambda: False):
    """Verarbeitet alle Spiele einer Aufnahme, die noch fehlen. Rueckgabe: Anzahl neuer Spiele."""
    video, data_file = Path(video), Path(data_file)
    data = load_log(data_file)
    recording_id = get_recording_id(data, data_file)
    fingerprint = {'bytes': video.stat().st_size, 'log': hashlib.sha256(data_file.read_bytes()).hexdigest()}
    if not is_known_format(data):
        log.warning('%s hat ein neueres Format (%s), der Worker kennt nur bis %s', data_file.name, data.get('format'), KNOWN_RECORDING_FORMAT)
    with storage.lock():
        waiting = {}
        for game in data['games']:
            game_id = get_game_id(game)
            manifest = storage.game_folder(game_id) / recording_id / 'manifest.json'
            if game_id in waiting:
                log.warning('%s: Spiel %s steht doppelt im Protokoll, nur das erste zählt', video.name, game_id)
            elif not force and game_id in storage.deleted_games():
                log.info('%s: Spiel %s wurde gelöscht und bleibt gelöscht (--neu legt es wieder an)', video.name, game_id)
            elif not force and manifest.exists():
                log.info('%s: Spiel %s ist schon fertig', video.name, game_id)
                source = read_json(manifest).get('source', {})
                if any(source.get(key) != value for key, value in fingerprint.items()):
                    log.warning('  Achtung: Video oder Wurfprotokoll haben sich seitdem geändert. Neu verarbeiten mit: datei … --neu')
            else:
                waiting[game_id] = game
        if not data['games']:
            log.warning('%s: kein Spiel im Protokoll', video.name)
        if not waiting:
            return 0
        started = time.monotonic()
        log.info('%s: lese Zeiten (%s)', video.name, format_size(fingerprint['bytes']))
        info = scan_video(video, should_stop)
        if not info.can_copy:
            log.info('  Codec %s wird neu kodiert, das dauert länger', info.codec)
            info = scan_video(video, should_stop, raw=False)
        size = 0
        try:
            for game_id, game in waiting.items():
                log.info('Spiel %s', game_id)
                size += process_game(storage, video, data, game, game_id, recording_id, info, fingerprint, config, should_stop)
                deleted = storage.deleted_games()
                if game_id in deleted:
                    write_json(storage.deleted_file, sorted(deleted - {game_id}))
        finally:
            storage.clear_work()
        log.info('%s fertig in %.0f s. Auszug %s. Löschst du das Video, werden %s frei (unterm Strich %s gespart).', video.name, time.monotonic() - started,
                 format_size(size), format_size(fingerprint['bytes']), format_size(max(0, fingerprint['bytes'] - size)))
        log.info('Das Video bleibt liegen. Lösche es selbst, wenn du die Prüfseite angesehen hast.')
        return len(waiting)


def is_known_format(data):
    return isinstance(data.get('format'), int) and data['format'] <= KNOWN_RECORDING_FORMAT


# ─── Ordner beobachten ───
def find_partner(data_file):
    """Video zum Protokoll: gleicher Name, sonst der Name aus dem Protokoll."""
    for extension in VIDEO_EXTENSIONS:
        video = data_file.with_suffix(extension)
        if video.is_file():
            return video
    name = load_log(data_file)['video'].get('file')
    video = data_file.parent / Path(str(name)).name if name else None
    return video if video and video.is_file() else None


def find_data_file(video):
    if video.with_suffix('.json').is_file():
        return video.with_suffix('.json')
    for path in sorted(video.parent.glob('*.json')):
        try:
            if find_partner(path) == video:
                return path
        except RecordingError:
            continue
    raise RecordingError(f'Zu {video.name} fehlt das Wurfprotokoll (gleicher Name mit .json, Knopf „Würfe“ in /Aufnahme)')


def is_readable(path):
    # Solange der Explorer kopiert, sperrt Windows die Datei
    try:
        with open(path, 'rb') as file:
            return bool(file.read(1))
    except OSError:
        return False


class Watcher:
    """Merkt sich je Protokoll den letzten Stand der beiden Dateien. Verarbeitet wird, was sich settle Sekunden nicht aendert."""

    def __init__(self, storage, folder, config, settle, should_stop):
        self.storage, self.folder, self.config, self.settle, self.should_stop = storage, Path(folder), config, settle, should_stop
        self.states = {}
        self.lonely = {}        # Videos ohne Protokoll: seit wann, None = schon gemeldet

    def report_lonely_videos(self, moment):
        videos = [path for path in self.folder.iterdir() if path.suffix.lower() in VIDEO_EXTENSIONS]
        for video in videos:
            if video.with_suffix('.json').is_file():
                self.lonely.pop(video, None)
                continue
            since = self.lonely.setdefault(video, moment)
            if since is None or moment - since < self.settle:
                continue
            self.lonely[video] = None
            try:
                find_data_file(video)
            except RecordingError as error:
                log.warning('%s', error)

    def poll(self, clock=time.monotonic):
        try:
            self.report_lonely_videos(clock())
        except OSError as error:
            log.error('%s ist nicht lesbar: %s', self.folder, error)
            return
        for data_file in sorted(self.folder.glob('*.json')):
            if self.should_stop():
                return
            try:
                self.check(data_file, clock())
            except Stopped:
                raise
            except (RecordingError, OSError, cv2.error) as error:
                self.states.setdefault(data_file, {})['done'] = True
                log.error('%s: %s. Neuer Versuch, sobald sich die Dateien ändern oder der Worker neu startet.', data_file.name, error)
            except Exception:
                self.states.setdefault(data_file, {})['done'] = True
                log.exception('%s: unerwarteter Fehler', data_file.name)

    def check(self, data_file, moment):
        partners = [path for path in [data_file, *(data_file.with_suffix(extension) for extension in VIDEO_EXTENSIONS)] if path.is_file()]
        signature = self.sign(partners)
        state = self.states.get(data_file)
        if not state or state.get('signature') != signature:
            self.states[data_file] = {'signature': signature, 'since': moment, 'done': False}
            return
        if state['done'] or moment - state['since'] < self.settle or not all(is_readable(path) for path in partners):
            return
        video = find_partner(data_file)
        if not video:
            if not state.get('hinted'):
                log.info('%s: warte auf das Video', data_file.name)
                state['hinted'] = True
            return
        if video not in partners:
            # Anderer Name: auch dieses Video muss fertig geschrieben sein
            other = self.sign([video])
            if state.get('other') != other:
                state |= {'other': other, 'since': moment}
                return
            if not is_readable(video):
                return
        try:
            process_recording(self.storage, video, data_file, self.config, should_stop=self.should_stop)
        except RecordingError as error:
            if 'verarbeitet gerade' in str(error):
                return      # ein anderer Befehl laeuft: gleich noch einmal
            raise
        state['done'] = True

    @staticmethod
    def sign(paths):
        return tuple((path.name, path.stat().st_size, path.stat().st_mtime_ns) for path in paths)


def watch(storage, folder, config, settle):
    folder = Path(folder)
    if not folder.is_dir():
        raise RecordingError(f'Ordner {folder} gibt es nicht')
    with storage.lock('beobachten', 'Der Worker läuft schon für diesen Ausgabeordner.'):
        storage.stop_file.unlink(missing_ok=True)
        watcher = Watcher(storage, folder, config, settle, storage.stop_file.exists)
        log.info('Beobachte %s, Ausgabe %s', folder.resolve(), storage.root)
        try:
            while not storage.stop_file.exists():
                watcher.poll()
                time.sleep(min(POLL_SECONDS, max(1, settle)))
        except (Stopped, KeyboardInterrupt):
            pass
        storage.stop_file.unlink(missing_ok=True)
        log.info('Beendet. Angefangene Spiele kommen beim nächsten Start noch einmal dran.')


# ─── Befehle ───
def show_list(storage):
    for game_id in storage.list_games():
        game, manifests = storage.read_game(game_id), storage.list_manifests(game_id)
        teams = ' gegen '.join(str(team.get('name')) for team in manifests[0]['teams']) if manifests else ''
        throws = sum(manifest['counts']['throw'] for manifest in manifests)
        print(f'{game_id}  {teams}  {throws} Würfe, {len(get_review(storage, game_id))} geprüft, Datensatz: {game["split"] or "nein (Einwilligung fehlt)"}')
    if not storage.list_games():
        print('Noch keine Spiele')


def confirm_delete(storage, game_id, is_confirmed):
    game_id = storage.find_game(game_id)
    files = storage.own_files(game_id)
    sources = sorted({manifest['source']['file'] for manifest in storage.list_manifests(game_id)})
    print(f'Spiel {game_id}: {len(files)} Dateien, {format_size(sum(path.stat().st_size for path in files))} in {storage.game_folder(game_id)}')
    print('Das lässt sich nicht rückgängig machen.')
    if not is_confirmed and input('Zum Löschen "ja" eingeben: ').strip().lower() != 'ja':
        print('Nichts gelöscht')
        return
    with storage.lock():
        foreign = delete_game(storage, game_id)
    log.info('Spiel %s gelöscht', game_id)
    for path in foreign:
        print(f'Nicht vom Worker, bleibt liegen: {path}')
    print(f'Nicht gelöscht, bitte selbst prüfen: Originalvideo und Protokoll ({", ".join(sources)}), Kopien auf dem Handy, das gespeicherte Spiel auf der Webseite.')


def positive(text):
    value = float(text.replace(',', '.'))
    if not 0 <= value <= 60:
        raise argparse.ArgumentTypeError('erlaubt sind 0 bis 60')
    return value


def create_parser():
    parser = argparse.ArgumentParser(description='Schneidet Aufnahmen von /Aufnahme in Clips je Wurf. Das Originalvideo wird nie verändert.')
    commands = parser.add_subparsers(dest='command', required=True)

    def add(name, text):
        command = commands.add_parser(name, help=text, description=text)
        command.add_argument('--ausgabe', required=True, help='Ausgabeordner')
        return command

    def add_config(command):
        command.add_argument('--davor', type=positive, default=Config.before, help='Sekunden vor dem Eintrag (Standard 4)')
        command.add_argument('--danach', type=positive, default=Config.after, help='Sekunden nach dem Eintrag (Standard 1)')
        command.add_argument('--ohne-wurf', type=positive, default=Config.negatives, help='Szenen ohne Wurf je Wurf (Standard 0,3, 0 = keine)')

    command = add('beobachten', 'Ordner beobachten und neue Aufnahmen verarbeiten')
    command.add_argument('ordner')
    command.add_argument('--ruhe', type=positive, default=10, help='so viele Sekunden muss eine Datei unverändert sein (Standard 10)')
    add_config(command)
    add('beenden', 'Den Worker im Hintergrund beenden')
    command = add('datei', 'Eine einzelne Aufnahme verarbeiten')
    command.add_argument('video')
    command.add_argument('--daten', help='Wurfprotokoll, falls es anders heißt als das Video')
    command.add_argument('--neu', action='store_true', help='auch wenn das Spiel schon fertig ist oder gelöscht wurde')
    add_config(command)
    add('liste', 'Alle Spiele anzeigen')
    command = add('pruefung', 'Gespeicherte Prüfung aus der Prüfseite übernehmen')
    command.add_argument('datei')
    command = add('aufnehmen', 'Spiel in den Datensatz aufnehmen')
    command.add_argument('gameid')
    command.add_argument('--einwilligung', action='store_true', help='Alle Spieler haben der Aufnahme und der Nutzung als Trainingsdaten zugestimmt')
    command = add('loeschen', 'Alles zu einem Spiel löschen, was der Worker angelegt hat')
    command.add_argument('gameid')
    command.add_argument('--ja', action='store_true', help='ohne Rückfrage')
    return parser


def set_up_logging(storage):
    storage.root.mkdir(parents=True, exist_ok=True)
    log.setLevel(logging.INFO)
    file = RotatingFileHandler(storage.root / 'worker.log', maxBytes=2_000_000, backupCount=2, encoding='utf-8', delay=True)
    file.setFormatter(logging.Formatter('%(asctime)s %(levelname)s %(message)s'))
    log.addHandler(file)
    if sys.stdout:      # pythonw hat keine Konsole
        console = logging.StreamHandler(sys.stdout)
        console.setFormatter(logging.Formatter('%(message)s'))
        log.addHandler(console)


def to_config(options):
    if options.davor + options.danach < 0.5:
        raise RecordingError('--davor und --danach müssen zusammen mindestens 0,5 Sekunden ergeben')
    return Config(options.davor, options.danach, options.ohne_wurf)


def run(options, storage):
    if options.command == 'beobachten':
        watch(storage, options.ordner, to_config(options), options.ruhe)
    elif options.command == 'beenden':
        storage.stop_file.touch()
        print('Der Worker beendet sich in wenigen Sekunden')
    elif options.command == 'datei':
        video = Path(options.video)
        if not video.is_file():
            raise RecordingError(f'{video} gibt es nicht')
        data_file = Path(options.daten) if options.daten else find_data_file(video)
        process_recording(storage, video, data_file, to_config(options), options.neu)
    elif options.command == 'liste':
        show_list(storage)
    elif options.command == 'pruefung':
        with storage.lock():
            game_id, review = import_review(storage, options.datei)
            write_page(storage, game_id)
        log.info('Prüfung für %s übernommen: %s Labels, davon %s falsch oder unsicher', game_id, len(review), sum(entry['status'] != 'ok' for entry in review.values()))
    elif options.command == 'aufnehmen':
        with storage.lock():
            game = add_to_dataset(storage, options.gameid, options.einwilligung)
        log.info('Spiel %s ist im Datensatz (%s)', game['gameId'], 'Validierung' if game['split'] == 'validation' else 'Training')
        if not get_review(storage, game['gameId']):
            log.warning('Achtung: noch nicht geprüft. Falsch eingetragene Würfe sind falsche Trainingsdaten.')
    elif options.command == 'loeschen':
        confirm_delete(storage, options.gameid, options.ja)


def main(arguments=None):
    if sys.stdout:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    options = create_parser().parse_args(arguments)
    storage = Storage(options.ausgabe)
    set_up_logging(storage)
    try:
        run(options, storage)
        return 0
    except (RecordingError, OSError, cv2.error) as error:
        log.error('Fehler: %s', error)
        return 1
    except KeyboardInterrupt:
        log.info('Abgebrochen')
        return 1


if __name__ == '__main__':
    sys.exit(main())
