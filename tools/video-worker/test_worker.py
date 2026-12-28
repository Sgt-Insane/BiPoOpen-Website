"""Tests: python -B -m unittest (im Ordner tools/video-worker). Das Testvideo entsteht hier, mit der Bildnummer im Bild."""
import hashlib
import json
import shutil
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import worker
from ablage import Storage, read_json, read_jsonl
from aufnahme import Config, RecordingError, get_game_id, get_own_cups, get_recording_id, get_shift_start, plan_game, split_turns
from datensatz import add_to_dataset, build_index, choose_split, delete_game
from schnitt import scan_video

SIZE = (320, 240)
BITS = 11
FAST, SLOW = 0.02, 0.07             # 50 Bilder/s, ab der Haelfte nur noch rund 14
FAST_FRAMES, SLOW_FRAMES = 1000, 430
DURATION = FAST_FRAMES * FAST + SLOW_FRAMES * SLOW
STARTED_AT = 1_766_800_000_000
GAME = '11111111-1111-4111-8111-111111111111'
OTHER = '22222222-2222-4222-8222-222222222222'


def frame_time(number):
    return number * FAST if number < FAST_FRAMES else FAST_FRAMES * FAST + (number - FAST_FRAMES) * SLOW


def draw(number):
    image = np.full((SIZE[1], SIZE[0], 3), 90, np.uint8)
    for bit in range(BITS):
        color = 255 if number >> bit & 1 else 0
        cv2.rectangle(image, (8 + bit * 28, 80), (28 + bit * 28, 160), (color,) * 3, -1)
    return image


def read_number(image):
    scale = image.shape[1] / SIZE[0]
    return sum(1 << bit for bit in range(BITS) if image[int(120 * scale), int((18 + bit * 28) * scale)].mean() > 128)


def read_vint(data, position, keep_marker=False):
    length = 9 - data[position].bit_length()
    value = int.from_bytes(data[position:position + length], 'big')
    return value if keep_marker else value & (1 << 7 * length) - 1, position + length


def set_block_times(path, to_time):
    """Schreibt jedem Bild einer WebM-Datei eine eigene Zeit: so entsteht die schwankende Bildrate von MediaRecorder."""
    data = bytearray(path.read_bytes())
    position = number = cluster = 0
    while position < len(data):
        element, position = read_vint(data, position, True)
        size, position = read_vint(data, position)
        if element in (0x18538067, 0x1F43B675, 0xA0):       # Segment, Cluster, BlockGroup: hinein
            continue
        if element == 0xE7:
            cluster = int.from_bytes(data[position:position + size], 'big')
        elif element in (0xA3, 0xA1):
            data[position + 1:position + 3] = struct.pack('>h', round(to_time(number) * 1000) - cluster)
            number += 1
        position += size
    path.write_bytes(data)
    return number


def make_video(path):
    writer = cv2.VideoWriter(str(path), cv2.CAP_FFMPEG, cv2.VideoWriter_fourcc(*'VP80'), 50, SIZE, [cv2.VIDEOWRITER_PROP_KEY_INTERVAL, 40])
    assert writer.isOpened()
    for number in range(FAST_FRAMES + SLOW_FRAMES):
        writer.write(draw(number))
    writer.release()
    assert set_block_times(path, frame_time) == FAST_FRAMES + SLOW_FRAMES


def throw(team, seconds, outcome='miss', standing=range(10), pending=(), **extra):
    return {'type': 'throw', 'player': 0, 'outcome': outcome, 'time': STARTED_AT + round((seconds or -5) * 1000), 'clock': 'server', 'team': team,
            'playerName': ['Anna', 'Ben'][team], 'standingCups': list(standing), 'pendingCups': list(pending), 'seenAt': None, 'timeSource': 'server',
            'videoSeconds': seconds, **extra}


def make_game(actions, game_id=GAME, **extra):
    return {'gameId': game_id, 'liveId': 'abc', 'status': 'done', 'startedAt': 1, 'startTeamIndex': 0, 'clockOffsetMs': None, 'multipleDevices': True,
            'teams': [{'name': 'Team </script><b>A', 'players': ['Anna']}, {'name': 'Team B', 'players': ['Ben']}], 'actions': actions, **extra}


def make_log(games, **extra):
    return {'format': 2, 'startedAt': STARTED_AT, 'startEventAt': None, 'clock': {'offsetMs': 0, 'errorMs': 5, 'synced': True},
            'endedAt': STARTED_AT + round(DURATION * 1000), 'video': {'file': 'bipo-2026-12-27-200000.webm', 'mimeType': 'video/webm', 'width': 320, 'height': 240, 'frameRate': 50},
            'camera': {'label': 'Test'}, 'leftTeam': 0, 'interruptions': [], 'games': games, **extra}


ACTIONS = [
    throw(0, None),
    throw(0, 6.013, 'hit', cup=4, bouncer=True, extraCups=[5]),
    throw(1, 8.5, 'airball'),
    throw(1, 22.777, edge={'cup': 2, 'side': 'vorne', 'count': 1}),
    throw(0, 40.4, 'hit', standing=[0, 1, 2, 3, 6, 7, 8, 9], cup=0),
]


class PlanTest(unittest.TestCase):
    times = [index / 50 for index in range(5001)]       # 100 s

    def plan(self, actions, config=Config(), times=None, **extra):
        log = make_log([make_game(actions)], endedAt=STARTED_AT + 100_000, **extra)
        return plan_game(log['games'][0], log, 'r', times or self.times, config)

    def test_merges_overlaps_but_keeps_one_label_per_throw(self):
        plan = self.plan([throw(0, 10), throw(0, 12), throw(1, 30)], Config(negatives=0))
        self.assertEqual([(clip.start, clip.end, len(clip.labels)) for clip in plan.clips], [(6, 13, 2), (26, 31, 1)])
        self.assertEqual([label['window'] for label in plan.clips[0].labels], [(6, 11), (8, 13)])

    def test_long_series_is_split_without_cutting_a_throw(self):
        plan = self.plan([throw(0, 5 + 3 * index) for index in range(20)], Config(negatives=0))
        self.assertGreater(len(plan.clips), 1)
        for clip in plan.clips:
            self.assertLessEqual(clip.end - clip.start, 30)
            for label in clip.labels:
                self.assertTrue(clip.start <= label['window'][0] and label['window'][1] <= clip.end)
        self.assertEqual(sum(len(clip.labels) for clip in plan.clips), 20)

    def test_excludes_throws_without_time_after_the_end_and_in_frame_gaps(self):
        times = [time for time in self.times if not 48 < time < 49]
        plan = self.plan([throw(0, None), throw(0, 20), throw(1, 50), throw(1, 200)], times=times)
        self.assertEqual([entry['reason'] for entry in plan.excluded], ['no-video-time', 'frame-gap', 'after-end'])
        self.assertEqual(plan.throw_count, 4)

    def test_interruption_with_running_video_time_only_hits_its_own_window(self):
        breaks = [{'from': STARTED_AT + 30_000, 'to': STARTED_AT + 33_000}]
        plan = self.plan([throw(0, 20), throw(0, 32), throw(1, 60)], interruptions=breaks)
        self.assertEqual([entry['reason'] for entry in plan.excluded], ['interrupted'])

    def test_interruption_that_stops_the_video_shifts_everything_after(self):
        breaks = [{'from': STARTED_AT + 30_000, 'to': STARTED_AT + 33_000}]
        times = self.times[:4851]                       # 3 s kuerzer als die Uhrzeit
        plan = self.plan([throw(0, 20), throw(0, 32), throw(1, 60), throw(0, 80)], times=times, interruptions=breaks)
        self.assertEqual([entry['reason'] for entry in plan.excluded], ['interrupted', 'shifted', 'shifted'])
        self.assertTrue(all(clip.end < 30 for clip in plan.clips))
        # Abgebrochen: Ende unbekannt, also ebenfalls nicht trauen
        self.assertEqual(get_shift_start(make_log([], endedAt=None, interruptions=breaks), 97), 30)

    def test_negatives_stay_away_from_every_throw(self):
        plan = self.plan([throw(0, 10), throw(0, 40), throw(1, None), throw(1, 70), throw(0, 95)], Config(negatives=3))
        negatives = [clip for clip in plan.clips if clip.kind == 'negative']
        self.assertGreater(len(negatives), 2)
        for clip in negatives:
            self.assertAlmostEqual(clip.end - clip.start, 5)
            self.assertGreater(clip.start, 10)
            self.assertLess(clip.end, 95)
            for seconds in (10, 40, 70, 95):
                self.assertTrue(clip.end <= seconds - 6 or clip.start >= seconds + 3, (clip.start, seconds))
            # Dazwischen liegt ein Wurf ohne Zeit
            self.assertFalse(clip.start < 70 and clip.end > 40)

    def test_negatives_avoid_throws_that_were_undone(self):
        actions = [throw(0, 5), throw(1, 95)]
        log = make_log([make_game(actions, undone=[{'type': 'throw', 'time': 1, 'videoSeconds': 50}, {'type': 'throw', 'time': 2, 'videoSeconds': None}])], endedAt=STARTED_AT + 100_000)
        negatives = [clip for clip in plan_game(log['games'][0], log, 'r', self.times, Config(negatives=5)).clips if clip.kind == 'negative']
        self.assertGreater(len(negatives), 2)
        for clip in negatives:
            self.assertTrue(clip.end <= 44 or clip.start >= 53, clip.start)

    def test_cup_state_of_both_sides_per_turn(self):
        game = make_game([
            throw(0, 10, 'hit', cup=4, extraCups=[5]), throw(0, 12, 'hit', standing=[0, 1, 2, 3, 6, 7, 8, 9], pending=[4, 5], cup=9),
            throw(1, 20), throw(0, 30, standing=[0, 1, 2, 3, 6, 7, 8]), {'type': 'ownCup', 'team': 0, 'player': 0, 'cups': [1], 'time': 5},
            throw(1, 40, standing=[0, 2])])
        turns = split_turns(game)
        self.assertEqual(turns, [[0, 1], [2], [3], [5]])
        self.assertEqual(get_own_cups(game, turns, 0), list(range(10)))
        self.assertEqual(get_own_cups(game, turns, 1), [0, 1, 2, 3, 6, 7, 8])
        self.assertIsNone(get_own_cups(game, turns, 3))

    def test_labels_name_trickshot_and_bomb(self):
        catch = {'type': 'trickshot', 'player': 0, 'catcher': 1, 'time': STARTED_AT + 9, 'team': 0, 'videoSeconds': 10, 'standingCups': [1], 'pendingCups': []}
        plan = self.plan([catch, throw(0, 14, player=1), throw(0, 50, 'hit', cup=4, pending=[4])], Config(negatives=0))
        labels = [label for clip in plan.clips for label in clip.labels]
        self.assertEqual([(label['result'], label['caught'], label['trickshot'], label['bomb']) for label in labels],
                         [('miss', True, False, False), ('miss', False, True, False), ('hit', False, False, True)])

    def test_label_marks_balls_that_left_the_table(self):
        plan = self.plan([throw(0, 14, edge={'cup': 2, 'side': 'hinten', 'count': 1}, offTable=True), throw(0, 50)], Config(negatives=0))
        self.assertEqual([(label['result'], label['offTable']) for clip in plan.clips for label in clip.labels], [('miss', True), ('miss', False)])

    def test_old_format_and_unsafe_ids(self):
        old = make_game([], startedAt=77)
        del old['gameId']
        self.assertRegex(get_game_id(old), r'^alt-[0-9a-f]{16}$')
        self.assertEqual(get_game_id(old), get_game_id({**old}))
        self.assertNotEqual(get_game_id(old), get_game_id({**old, 'startedAt': 78}))
        self.assertRegex(get_game_id({**old, 'gameId': '../../weg'}), r'^alt-')
        self.assertRegex(get_recording_id(make_log([], video={'file': '..\\..\\ä b.mp4'}), 'x.json'), r'^[0-9a-zA-Z_-]+$')


class WorkerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Umlaut im Pfad mit Absicht
        cls.base = Path(tempfile.mkdtemp(prefix='bipo-video-worker-prüfung-'))
        cls.addClassCleanup(shutil.rmtree, cls.base)
        make_video(cls.base / 'vorlage.webm')
        worker.log.addHandler(worker.logging.NullHandler())
        worker.log.propagate = False

    def setUp(self):
        self.folder = Path(tempfile.mkdtemp(dir=self.base))
        self.video = self.folder / 'bipo-2026-12-27-200000.webm'
        self.data_file = self.video.with_suffix('.json')
        shutil.copyfile(self.base / 'vorlage.webm', self.video)
        self.storage = Storage(self.folder / 'Auswertung')
        self.write_log(make_log([make_game(ACTIONS)]))

    def tearDown(self):
        shutil.rmtree(self.folder)

    def write_log(self, data):
        self.data_file.write_text(json.dumps(data), encoding='utf-8')

    def process(self, **options):
        return worker.process_recording(self.storage, self.video, self.data_file, Config(), **options)

    def result(self, game_id=GAME):
        [manifest] = self.storage.list_manifests(game_id)
        return manifest, self.storage.read_labels(game_id, manifest), self.storage.game_folder(game_id) / manifest['recording']

    def check_clips(self, folder, by_timestamp):
        """Jedes Bild im Clip traegt seine Nummer: stimmt es genau mit der Zeit im Original ueberein?"""
        for clip in read_jsonl(folder / 'clips.jsonl'):
            capture = cv2.VideoCapture(str(folder / clip['clip']), cv2.CAP_FFMPEG)
            numbers = []
            while capture.grab():
                if by_timestamp:
                    self.assertAlmostEqual(capture.get(cv2.CAP_PROP_POS_MSEC) / 1000, clip['frameTimes'][len(numbers)], delta=0.002)
                numbers.append(read_number(capture.retrieve()[1]))
            capture.release()
            self.assertEqual(len(numbers), len(clip['frameTimes']))
            self.assertEqual(numbers, list(range(numbers[0], numbers[0] + len(numbers))), 'Bild fehlt oder doppelt')
            for number, seconds in zip(numbers, clip['frameTimes']):
                self.assertAlmostEqual(frame_time(number), clip['videoSeconds'] + seconds, delta=0.0015)
            yield clip, numbers

    def check_throws(self, folder, labels, by_timestamp):
        clips = {clip['clip']: numbers for clip, numbers in self.check_clips(folder, by_timestamp)}
        for label in labels:
            if label['kind'] != 'throw':
                continue
            seconds, numbers = label['videoSeconds'], clips[label['clip']]
            step = FAST if seconds < 20 else SLOW
            self.assertLessEqual(abs(frame_time(numbers[label['throwFrame']]) - seconds), step / 2 + 0.001)
            origin = frame_time(numbers[0])
            # Neu kodiert faengt der Clip mit dem ersten Bild im Fenster an, kopiert mit dem Schluesselbild davor
            self.assertAlmostEqual(origin + label['window'][0], seconds - 4, delta=0.002 if by_timestamp else step)
            self.assertAlmostEqual(origin + label['window'][1], seconds + 1, delta=0.002)
            self.assertGreaterEqual(frame_time(numbers[-1]), seconds + 1 - step - 0.001)
            self.assertLessEqual(origin, seconds - 4 + (0 if by_timestamp else step))

    def test_cuts_exactly_with_variable_frame_rate(self):
        before = hashlib.sha256(self.video.read_bytes()).hexdigest()
        self.assertEqual(self.process(), 1)
        manifest, labels, folder = self.result()
        self.assertFalse(manifest['reencoded'])
        self.assertEqual(manifest['warnings'], [])
        throws = [label for label in labels if label['kind'] == 'throw']
        self.assertEqual([(label['thrower'], label['result'], label['cup'], label['bouncer']) for label in throws],
                         [('Anna', 'hit', 4, True), ('Ben', 'airball', None, False), ('Ben', 'miss', None, False), ('Anna', 'hit', 0, False)])
        self.assertEqual([entry['reason'] for entry in manifest['excluded']], ['no-video-time'])
        self.assertEqual(len({label['clip'] for label in throws}), 3)       # die ersten zwei ueberlappen
        self.check_throws(folder, labels, True)
        negatives = [label for label in labels if label['kind'] == 'negative']
        self.assertTrue(negatives)

        stills = [label for label in labels if label['kind'] == 'turn']
        self.assertEqual([still['turn'] for still in stills], [1, 2, 3])
        for still in stills:
            image = cv2.imdecode(np.fromfile(folder / still['image'], np.uint8), cv2.IMREAD_COLOR)
            self.assertLessEqual(abs(frame_time(read_number(image)) - still['videoSeconds']), SLOW / 2 + 0.001)
        self.assertEqual(stills[1]['ownCups'], [0, 1, 2, 3, 6, 7, 8, 9])
        self.assertEqual(hashlib.sha256(self.video.read_bytes()).hexdigest(), before)
        # Jede Datei steht im Manifest, sonst bliebe sie beim Loeschen liegen
        files = {path.relative_to(folder).as_posix() for path in folder.rglob('*') if path.is_file()}
        self.assertEqual(files, {*manifest['files'], 'manifest.json'})

    def test_reencodes_when_copying_is_impossible(self):
        with mock.patch.dict('schnitt.COPY_CODECS', clear=True):
            self.process()
        manifest, labels, folder = self.result()
        self.assertTrue(manifest['reencoded'])
        self.check_throws(folder, labels, False)

    def test_each_game_once_and_again_only_on_request(self):
        self.assertEqual(self.process(), 1)
        self.assertEqual(self.process(), 0)
        self.assertEqual(self.process(force=True), 1)
        self.assertEqual(len(self.storage.list_manifests(GAME)), 1)

    def test_resumes_after_being_stopped(self):
        self.write_log(make_log([make_game(ACTIONS), make_game(ACTIONS[1:3], OTHER)]))
        with self.assertRaises(worker.Stopped):
            self.process(should_stop=lambda: len(self.storage.list_games()) == 1)
        self.assertEqual(self.storage.list_games(), [GAME])
        self.assertFalse(self.storage.work.exists())
        self.assertEqual(self.process(), 1)
        self.assertEqual(self.storage.list_games(), [GAME, OTHER])

    def test_old_recording_without_game_id(self):
        game = make_game([{key: value for key, value in action.items() if key not in ('timeSource', 'clock')} for action in ACTIONS], multipleDevices=False, clockOffsetMs=12)
        del game['gameId']
        data = make_log([game], format=1)
        del data['clock']
        self.write_log(data)
        self.process()
        [game_id] = self.storage.list_games()
        manifest, labels, _ = self.result(game_id)
        self.assertFalse(manifest['gameIdFromRecording'])
        self.assertEqual({label['timeSource'] for label in labels if label['kind'] == 'throw'}, {'estimated'})

    def test_watcher_waits_until_files_are_complete(self):
        complete = self.video.read_bytes()
        self.video.write_bytes(complete[:1000])
        watcher = worker.Watcher(self.storage, self.folder, Config(), 10, lambda: False)
        with mock.patch('worker.process_recording', wraps=worker.process_recording) as process:
            for moment in (0, 5):
                watcher.poll(lambda: moment)
            self.video.write_bytes(complete)
            for moment in (11, 20):         # waechst noch: die Ruhezeit beginnt neu
                watcher.poll(lambda: moment)
            process.assert_not_called()
            for moment in (22, 30, 40):
                watcher.poll(lambda: moment)
            process.assert_called_once()
        self.assertEqual(self.storage.list_games(), [GAME])

    def test_watcher_survives_broken_files_and_retries_after_a_change(self):
        complete = self.video.read_bytes()
        self.video.write_bytes(b'kaputt')
        (self.folder / 'fremd.json').write_text('[]')
        watcher = worker.Watcher(self.storage, self.folder, Config(), 0, lambda: False)
        for moment in range(3):
            watcher.poll(lambda: moment)
        self.assertEqual(self.storage.list_games(), [])
        self.video.write_bytes(complete)
        for moment in range(3, 6):
            watcher.poll(lambda: moment)
        self.assertEqual(self.storage.list_games(), [GAME])

    def test_watcher_recovers_when_a_file_is_locked_at_first(self):
        watcher = worker.Watcher(self.storage, self.folder, Config(), 0, lambda: False)
        with mock.patch.object(worker.Watcher, 'sign', side_effect=PermissionError('gesperrt')):
            watcher.poll(lambda: 0)
        for moment in (1, 2):
            watcher.poll(lambda: moment)
        self.assertEqual(self.storage.list_games(), [GAME])

    def test_watcher_reports_a_video_without_log_once(self):
        self.data_file.unlink()
        watcher = worker.Watcher(self.storage, self.folder, Config(), 10, lambda: False)
        with self.assertLogs(worker.log, 'WARNING') as logs:
            for moment in (0, 5, 11, 20):
                watcher.poll(lambda: moment)
        self.assertEqual(len(logs.output), 1)
        self.assertIn('fehlt das Wurfprotokoll', logs.output[0])

    def test_warns_when_a_finished_recording_has_changed(self):
        self.process()
        with self.assertNoLogs(worker.log, 'WARNING'):
            self.process()
        self.write_log(make_log([make_game(ACTIONS[:3])]))
        with self.assertLogs(worker.log, 'WARNING') as logs:
            self.assertEqual(self.process(), 0)
        self.assertIn('--neu', logs.output[0])

    def test_delete_can_be_repeated_after_a_locked_file(self):
        self.process()
        add_to_dataset(self.storage, GAME, True)
        _, _, folder = self.result()
        original = Path.unlink

        def unlink(path, **options):
            if path.parent.name == 'clips':
                raise PermissionError(f'{path.name} ist offen')
            original(path, **options)
        with mock.patch.object(Path, 'unlink', unlink), self.assertRaisesRegex(RecordingError, 'teilweise'):
            delete_game(self.storage, GAME)
        self.assertEqual(read_jsonl(self.storage.dataset / 'index.jsonl'), [])
        self.assertEqual(self.storage.list_games(), [GAME])
        self.assertEqual(delete_game(self.storage, GAME), [])
        self.assertFalse(folder.parent.exists())

    def test_dataset_needs_consent_and_splits_by_game(self):
        self.write_log(make_log([make_game(ACTIONS, f'{number}{GAME[1:]}') for number in range(1, 4)]))
        self.process()
        games = self.storage.list_games()
        with self.assertRaisesRegex(RecordingError, 'einwilligung'):
            add_to_dataset(self.storage, games[0], False)
        self.assertEqual(build_index(self.storage), [])
        for game_id in games:
            add_to_dataset(self.storage, game_id, True)
        rows = read_jsonl(self.storage.dataset / 'index.jsonl')
        splits = {game_id: {row['split'] for row in rows if row['gameId'] == game_id} for game_id in games}
        self.assertEqual(list(splits.values()), [{'train'}, {'train'}, {'validation'}])
        self.assertNotIn('Anna', json.dumps(rows))
        for row in rows:
            self.assertTrue((self.storage.root / (row.get('clip') or row['image'])).is_file())

    def test_split_reaches_a_fifth(self):
        splits = []
        with mock.patch.object(Storage, 'list_games', lambda _: range(len(splits))), mock.patch.object(Storage, 'read_game', lambda _, index: {'split': splits[index]}):
            for _ in range(20):
                splits.append(choose_split(self.storage))
        self.assertEqual(splits.count('validation'), 4)

    def test_review_removes_wrong_labels_until_the_label_changes(self):
        self.process()
        add_to_dataset(self.storage, GAME, True)
        _, labels, _ = self.result()
        page = (self.storage.game_folder(GAME) / 'pruefung.html').read_text(encoding='utf-8')
        self.assertNotIn('</script><b>', page)
        first, second = labels[0], labels[1]
        file = self.folder / 'pruefung-x.json'
        file.write_text(json.dumps({'gameId': GAME, 'labels': {first['id']: {'status': 'falsch', 'check': first['check']},
                                                             second['id']: {'status': 'falsch', 'check': 'alt'}, 'fremd': {'status': 'ok'}}}))
        self.assertEqual(worker.main(['pruefung', '--ausgabe', str(self.storage.root), str(file)]), 0)
        self.close_log()
        ids = {row['id'] for row in read_jsonl(self.storage.dataset / 'index.jsonl')}
        self.assertNotIn(first['id'], ids)
        self.assertIn(second['id'], ids)

    def close_log(self):
        for handler in list(worker.log.handlers):
            if not isinstance(handler, worker.logging.NullHandler):
                worker.log.removeHandler(handler)
                handler.close()

    def test_delete_asks_and_removes_only_own_files(self):
        self.write_log(make_log([make_game(ACTIONS), make_game(ACTIONS, OTHER)]))
        self.process()
        add_to_dataset(self.storage, GAME, True)
        _, _, folder = self.result()
        foreign = folder / 'clips' / 'mein-video.mp4'
        foreign.write_bytes(b'x')
        command = ['loeschen', GAME, '--ausgabe', str(self.storage.root)]
        with mock.patch('builtins.input', return_value='nein'):
            worker.main(command)
        self.assertIn(GAME, self.storage.list_games())
        with mock.patch('builtins.input', return_value='ja'):
            worker.main(command)
        self.close_log()
        self.assertEqual(self.storage.list_games(), [OTHER])
        self.assertEqual([path for path in self.storage.game_folder(GAME).rglob('*') if path.is_file()], [foreign])
        self.assertTrue(self.video.is_file() and self.data_file.is_file())
        self.assertEqual(read_jsonl(self.storage.dataset / 'index.jsonl'), [])
        # Der Waechter legt es nicht wieder an
        self.assertEqual(self.process(), 0)
        self.assertEqual(read_json(self.storage.deleted_file), [GAME])

    def test_only_one_writer(self):
        with self.storage.lock(), self.assertRaisesRegex(RecordingError, 'verarbeitet gerade'):
            self.process()

    def test_reads_timestamps_not_frame_rate(self):
        info = scan_video(self.video)
        self.assertEqual(len(info.times), FAST_FRAMES + SLOW_FRAMES)
        self.assertLess(max(abs(time - frame_time(number)) for number, time in enumerate(info.times)), 0.001)


if __name__ == '__main__':
    unittest.main()
