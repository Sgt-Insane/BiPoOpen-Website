"""Liest das Wurfprotokoll einer Aufnahme (/Aufnahme, recordingLog.ts) und plant daraus Clips, Standbilder und Labels.

Reine Logik ohne OpenCV und ohne Schreibzugriff. Alle Zeiten in Sekunden ab Videobeginn.
Format 1 (alt): keine gameId, keine timeSource. Format 2: gameId je Spiel, gemeinsame Uhr.
"""
import hashlib
import json
import re
from bisect import bisect_left
from dataclasses import dataclass, field
from pathlib import Path

LABEL_FORMAT = 1
KNOWN_RECORDING_FORMAT = 2
VIDEO_EXTENSIONS = ('.mp4', '.webm', '.mkv')
THROW_TYPES = ('throw', 'trickshot', 'deathcup')
CUP_COUNT = 10
# Groessere Luecke zwischen zwei Bildern: die Kamera hat gestockt, der Wurf ist evtl. nicht zu sehen
MAX_FRAME_GAP = 0.5
# Bleibt die Videozeit bei einer Unterbrechung stehen, ist das Video kuerzer als die Uhrzeit sagt
MAX_DURATION_DRIFT = 0.5
MAX_CLIP_SECONDS = 30.0
# Abstand der Szenen ohne Wurf zum naechsten Wurf, zusaetzlich zu before/after. Bei der Ankunftszeit ist der Wurf ungenauer.
NEGATIVE_MARGIN = 2.0
ARRIVAL_MARGIN = 3.0

REASONS = {
    'no-video-time': 'keine Videozeit (vor oder nach der Aufnahme eingetragen)',
    'interrupted': 'Aufnahme war unterbrochen',
    'shifted': 'nach einer Unterbrechung, Videozeit verschoben',
    'after-end': 'nach dem Ende des Videos',
    'frame-gap': 'Bilder fehlen im Video',
}


class RecordingError(Exception):
    """Aufnahme laesst sich nicht verarbeiten, Text ist fuer den Nutzer."""


@dataclass
class Config:
    before: float = 4.0
    after: float = 1.0
    negatives: float = 0.3      # Szenen ohne Wurf je Wurf


@dataclass
class Clip:
    name: str
    kind: str                   # throws | negative
    start: float
    end: float
    labels: list = field(default_factory=list)


@dataclass
class Plan:
    clips: list
    stills: list
    excluded: list
    throw_count: int


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and abs(value) != float('inf')


def short_hash(*parts, length=16):
    return hashlib.sha256('|'.join(str(part) for part in parts).encode()).hexdigest()[:length]


def load_log(path):
    try:
        data = json.loads(Path(path).read_text(encoding='utf-8-sig'))
    except (ValueError, OSError) as error:
        raise RecordingError(f'{Path(path).name} ist nicht lesbar: {error}') from error
    if not isinstance(data, dict) or not isinstance(data.get('games'), list) or not isinstance(data.get('video'), dict) or not is_number(data.get('startedAt')):
        raise RecordingError(f'{Path(path).name} ist kein Wurfprotokoll von /Aufnahme')
    for game in data['games']:
        if not isinstance(game, dict) or not isinstance(game.get('actions'), list) or not all(isinstance(action, dict) and is_number(action.get('time')) for action in game['actions']):
            raise RecordingError(f'{Path(path).name}: ein Spiel ist beschädigt')
    return data


def get_game_id(game):
    """gameId, bei alten Aufnahmen eine feste Ersatz-ID (auch fuer ein zweites Kamera-Handy gleich)."""
    game_id = game.get('gameId')
    if isinstance(game_id, str) and re.fullmatch(r'[0-9a-zA-Z][0-9a-zA-Z-]{0,63}', game_id):
        return game_id.lower()
    return 'alt-' + short_hash(game.get('liveId'), game.get('startedAt'))


def get_recording_id(log, path):
    """Name der Aufnahme. Mit Startzeit, falls zwei Handys in derselben Sekunde starten. Kopien wie "x (1).mp4" bleiben gleich."""
    name = Path(str(log['video'].get('file') or Path(path).name)).stem
    return re.sub(r'[^0-9a-zA-Z_-]+', '-', name)[:60].strip('-') + '-' + short_hash(log['startedAt'], length=6)


def get_time_source(action, game):
    if 'timeSource' in action:
        return action['timeSource']
    # Format 1: mit mehreren Handys zaehlte die Ankunftszeit
    return 'arrival' if game.get('multipleDevices') else 'estimated'


def to_interruptions(log):
    """(von, bis) in Videosekunden. Offenes Ende: bis zum Schluss."""
    result = []
    for entry in log.get('interruptions') or []:
        if isinstance(entry, dict) and is_number(entry.get('from')):
            end = entry.get('to')
            result.append(((entry['from'] - log['startedAt']) / 1000, (end - log['startedAt']) / 1000 if is_number(end) else float('inf')))
    return sorted(result)


def get_duration_drift(log, duration):
    """Um wie viel das Video kuerzer ist als die Aufnahme gedauert hat. None: Ende unbekannt (abgebrochen)."""
    return (log['endedAt'] - log['startedAt']) / 1000 - duration if is_number(log.get('endedAt')) else None


def get_shift_start(log, duration):
    """Ab hier stimmen die Videozeiten nicht mehr. None: alles in Ordnung."""
    interruptions = to_interruptions(log)
    if not interruptions:
        return None
    drift = get_duration_drift(log, duration)
    return interruptions[0][0] if drift is None or abs(drift) > MAX_DURATION_DRIFT else None


def overlaps(start, end, ranges):
    return any(start < other_end and end > other_start for other_start, other_end in ranges)


def find_exclusion(seconds, window, duration, interruptions, shift_start, gaps):
    if not is_number(seconds) or seconds < 0:
        return 'no-video-time'
    if overlaps(*window, interruptions):
        return 'interrupted'
    if shift_start is not None and seconds >= shift_start:
        return 'shifted'
    if seconds > duration + 0.1:
        return 'after-end'
    if overlaps(*window, gaps):
        return 'frame-gap'
    return None


def describe_throw(game, index, recording_id, left_team):
    """Label eines Wurfs. action: der Eintrag aus dem Knecht unveraendert, damit neue Felder nicht verloren gehen."""
    action = game['actions'][index]
    kind = action.get('type')
    previous = game['actions'][index - 1] if index else {}
    team = action.get('team')
    outcome = action.get('outcome') if kind == 'throw' else 'miss' if kind == 'trickshot' else 'deathcup'
    pending = action.get('pendingCups')
    is_hit = outcome == 'hit'
    edge = action.get('edge')
    return {
        'id': f'{recording_id}/{action["time"]}',
        'kind': 'throw',
        'thrower': action.get('playerName'),
        'playerIndex': action.get('player'),
        'team': team,
        'side': None if team not in (0, 1) or left_team not in (0, 1) else 'left' if team == left_team else 'right',
        'result': outcome,
        'cup': action.get('cup') if is_hit else None,
        'extraCups': action.get('extraCups') or [],
        'bouncer': bool(action.get('bouncer')),
        'bomb': is_hit and isinstance(pending, list) and action.get('cup') in pending,
        'edge': edge if isinstance(edge, dict) else None,
        'spot': action.get('spot'),
        # Nullwurf, der nach Kante oder Tisch (oder beim Trickshot) hinten vom Tisch ging
        'offTable': bool(action.get('offTable')),
        # Vom Mitspieler gefangen, bzw. der Wurf nach dem Fangen
        'caught': kind == 'trickshot',
        'trickshot': previous.get('type') == 'trickshot' and previous.get('catcher') == action.get('player') and previous.get('team') == team,
        # Becher, auf die geworfen wird, vor dem Wurf. pending: in diesem Zug getroffen, steht evtl. noch
        'standingCups': action.get('standingCups'),
        'pendingCups': pending,
        'enteredAt': action['time'],
        'clock': action.get('clock', 'local'),
        'timeSource': get_time_source(action, game),
        'videoSeconds': action.get('videoSeconds'),
        'action': action,
    }


def split_turns(game):
    """Zuege als Listen von Positionen in actions: Wuerfe eines Teams am Stueck."""
    turns = []
    last = None
    for index, action in enumerate(game['actions']):
        if action.get('type') not in THROW_TYPES:
            continue
        # Wieder mehr Becher beim selben Team: Verlaengerung
        grown = last and len(action.get('standingCups') or []) > len(last.get('standingCups') or []) and last.get('standingCups') is not None
        if last is None or action.get('team') != last.get('team') or grown:
            turns.append([])
        turns[-1].append(index)
        last = action
    return turns


def get_own_cups(game, turns, turn_index):
    """Becher des werfenden Teams zu Beginn des Zugs. Das Protokoll nennt nur die des Gegners, deshalb aus dem Zug
    davor abgeleitet. None, wenn das nicht sicher geht (Strafbecher, eigener Becher, Verlaengerung)."""
    first = turns[turn_index][0]
    if game['actions'][first].get('team') not in (0, 1):
        return None
    previous = turns[turn_index - 1][-1] if turn_index else -1
    if any(action.get('type') in ('ownCup', 'elbow') for action in game['actions'][previous + 1:first]):
        return None
    if turn_index == 0:
        return list(range(CUP_COUNT))
    action = game['actions'][previous]
    if action.get('team') != 1 - game['actions'][first]['team'] or not isinstance(action.get('standingCups'), list):
        return None
    taken = {action.get('cup'), *(action.get('extraCups') or [])} if action.get('outcome') == 'hit' else set()
    return [cup for cup in action['standingCups'] if cup not in taken] or None


def merge_clips(throws, duration, config):
    """Ueberlappende Wuerfe in einen Clip, jeder behaelt sein eigenes Label. Lange Serien werden geteilt: dann
    ueberlappen sich zwei Clips, kein Wurf wird zerschnitten."""
    clips = []
    for label, (start, end) in throws:
        start, end = max(0.0, start), min(duration + 0.001, end)
        if clips and start <= clips[-1].end and end - clips[-1].start <= MAX_CLIP_SECONDS:
            clips[-1].end = max(clips[-1].end, end)
        else:
            clips.append(Clip(f'wurf-{len(clips) + 1:03d}', 'throws', start, end))
        label['window'] = (start, end)
        label['truncated'] = end - start < config.before + config.after - 0.01
        clips[-1].labels.append(label)
    return clips


def plan_negatives(labels, undone, blocked, duration, count, config, recording_id):
    """Szenen ohne Wurf, gleichmaessig ueber das Spiel verteilt. Nur zwischen erstem und letztem Wurf: davor wird
    evtl. eingeworfen, danach nur so geworfen."""
    timed = [label for label in labels if is_number(label['videoSeconds'])]
    if len(timed) < 2:
        return []
    blocked = list(blocked)
    for label in timed:
        margin = NEGATIVE_MARGIN + (ARRIVAL_MARGIN if label['timeSource'] == 'arrival' else 0)
        blocked.append((label['videoSeconds'] - config.before - margin, label['videoSeconds'] + config.after + margin))
    # Zurueckgenommener Eintrag: geworfen wurde vermutlich trotzdem. Die Zeit kann eine Ankunftszeit sein
    for seconds in undone:
        margin = NEGATIVE_MARGIN + ARRIVAL_MARGIN
        blocked.append((seconds - config.before - margin, seconds + config.after + margin))
    # Wurf ohne Videozeit: er kann irgendwo zwischen seinen Nachbarn liegen
    last = 0.0
    is_open = False
    for label in labels:
        if not is_number(label['videoSeconds']):
            is_open = True
            continue
        if is_open:
            blocked.append((last, label['videoSeconds']))
        last, is_open = label['videoSeconds'], False
    length = config.before + config.after
    end = min(duration, max(label['videoSeconds'] for label in timed))
    if is_open:
        blocked.append((last, duration))
    position = min(label['videoSeconds'] for label in timed)
    slots = []
    for start, stop in sorted([*blocked, (end, float('inf'))]):
        free = min(start, end) - position
        fitting = int(free // length) if free > 0 else 0
        spare = (free - fitting * length) / (fitting + 1) if fitting else 0
        slots += [position + spare + index * (length + spare) for index in range(fitting)]
        position = max(position, stop)
    if len(slots) > count:
        slots = [slots[int((index + 0.5) * len(slots) / count)] for index in range(count)]
    clips = []
    for index, start in enumerate(slots):
        window = (start, start + length)
        clips.append(Clip(f'ohne-{index + 1:03d}', 'negative', *window, [{
            'id': f'{recording_id}/ohne-{round(start * 1000)}', 'kind': 'negative', 'result': 'none', 'window': window,
        }]))
    return clips


def plan_game(game, log, recording_id, times, config):
    """times: Zeit jedes Bilds im Video."""
    duration = times[-1]
    interruptions = to_interruptions(log)
    shift_start = get_shift_start(log, duration)
    gaps = [(a, b) for a, b in zip(times, times[1:]) if b - a > MAX_FRAME_GAP]
    left_team = log.get('leftTeam')

    turns = split_turns(game)
    turn_of = {index: number for number, turn in enumerate(turns) for index in turn}
    labels = {}
    usable = []
    excluded = []
    for index in turn_of:
        label = describe_throw(game, index, recording_id, left_team)
        label['turn'] = turn_of[index] + 1
        labels[index] = label
        seconds = label['videoSeconds']
        window = (seconds - config.before, seconds + config.after) if is_number(seconds) else (0, 0)
        reason = find_exclusion(seconds, window, duration, interruptions, shift_start, gaps)
        if reason:
            excluded.append({'id': label['id'], 'turn': label['turn'], 'thrower': label['thrower'], 'result': label['result'],
                             'videoSeconds': seconds, 'reason': reason, 'text': REASONS[reason]})
        else:
            usable.append((index, label, window))
    # Nachtraeglich eingefuegte Wuerfe koennen in der Liste vor frueheren stehen
    usable.sort(key=lambda entry: entry[2])
    clips = merge_clips([(label, window) for _, label, window in usable], duration, config)
    clip_of = {label['id']: clip.name for clip in clips for label in clip.labels}

    stills = []
    known_times = sorted(label['videoSeconds'] for label in labels.values() if is_number(label['videoSeconds']))
    for number, turn in enumerate(turns):
        first = next((entry for entry in usable if entry[0] in turn), None)
        if not first:
            continue
        label = first[1]
        # Vor dem Wurf, aber nach dem vorherigen Eintrag: dann steht der Becherstand
        position = bisect_left(known_times, label['videoSeconds'])
        earlier = known_times[position - 1] + 0.5 if position else 0.0
        seconds = min(max(label['window'][0], earlier), label['videoSeconds'])
        stills.append({
            'id': f'{recording_id}/zug-{number + 1}', 'kind': 'turn', 'turn': number + 1, 'team': label['team'], 'side': label['side'],
            'videoSeconds': round(seconds, 3), 'clipName': clip_of[label['id']],
            'targetCups': label['standingCups'], 'pendingCups': label['pendingCups'], 'ownCups': get_own_cups(game, turns, number),
        })

    blocked = [(start - 1, end + 1) for start, end in interruptions] + gaps
    if shift_start is not None:
        blocked.append((shift_start - 1, float('inf')))
    count = round(len(usable) * config.negatives)
    undone = [entry['videoSeconds'] for entry in game.get('undone') or [] if isinstance(entry, dict) and entry.get('type') in THROW_TYPES and is_number(entry.get('videoSeconds'))]
    negatives = plan_negatives(list(labels.values()), undone, blocked, duration, count, config, recording_id) if count else []
    return Plan(clips + negatives, stills, excluded, len(labels))
