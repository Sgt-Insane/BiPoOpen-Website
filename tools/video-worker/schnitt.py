"""Videozugriff mit OpenCV: Zeiten lesen, Clips schneiden, Bilder herausholen. Liest das Original nur.

Clips werden ohne Neukodierung kopiert (Bild fuer Bild das Original, echte Zeitstempel, schnell). Dafuer muss ein Clip
mit einem Schluesselbild beginnen: er faengt deshalb bis zu ein paar Sekunden vor dem Fenster des Wurfs an. Geht das
Kopieren nicht (fremder Codec, gedrehtes Video), wird neu kodiert.

Zeiten kommen immer aus den Zeitstempeln der Bilder, nie aus Bildnummer mal Bildrate: MediaRecorder nimmt mit
schwankender Bildrate auf.
"""
import statistics
from bisect import bisect_left, bisect_right
from dataclasses import dataclass

import cv2

from aufnahme import RecordingError

# Codec -> (Kennung beim Schreiben, Dateiendung). Beide spielt der Browser ab.
COPY_CODECS = {'h264': ('avc1', '.mp4'), 'avc1': ('avc1', '.mp4'), 'VP80': ('VP80', '.webm'), 'VP90': ('VP90', '.webm')}
STRIP_WIDTH = 320


class CopyError(Exception):
    """Kopieren ohne Neukodierung hat nicht geklappt."""


class Stopped(Exception):
    """Der Nutzer hat den Worker beendet."""


@dataclass
class VideoInfo:
    times: list         # Zeit jedes Bilds in Sekunden
    keys: list          # Nummern der Schluesselbilder
    codec: str
    can_copy: bool


@dataclass
class CutClip:
    file: str
    times: list         # Zeit jedes Bilds im Clip, in Sekunden ab Videobeginn der Aufnahme


def open_video(path, raw=False):
    capture = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG, [cv2.CAP_PROP_FORMAT, -1] if raw else [])
    if not capture.isOpened():
        raise RecordingError(f'{path.name} lässt sich nicht öffnen (unvollständig oder beschädigt?)')
    return capture


def scan_video(path, should_stop=lambda: False, raw=True):
    """raw: liest nur die Pakete, ohne zu dekodieren, auch bei 1 GB schnell. Sonst zaehlen nur Bilder, die sich
    wirklich dekodieren lassen (zum Neukodieren)."""
    capture = open_video(path, raw)
    try:
        codec = int(capture.get(cv2.CAP_PROP_FOURCC)).to_bytes(4, 'little').decode('latin-1')
        is_rotated = capture.get(cv2.CAP_PROP_ORIENTATION_META) not in (0, -1)
        times, keys = [], []
        while capture.grab():
            if capture.get(cv2.CAP_PROP_LRF_HAS_KEY_FRAME):
                keys.append(len(times))
            times.append(capture.get(cv2.CAP_PROP_POS_MSEC) / 1000)
            if should_stop():
                raise Stopped
    finally:
        capture.release()
    if len(times) < 2:
        raise RecordingError(f'{path.name} enthält keine Bilder')
    is_ordered = all(a < b for a, b in zip(times, times[1:]))
    return VideoInfo(sorted(times), keys, codec, raw and codec in COPY_CODECS and is_ordered and not is_rotated and keys[:1] == [0])


def get_frame_range(info, clip, from_key):
    first, stop = bisect_left(info.times, clip.start), bisect_left(info.times, clip.end)
    if from_key:
        # Schluesselbild am oder vor dem Anfang
        first = info.keys[max(0, bisect_right(info.keys, min(first, len(info.times) - 1)) - 1)]
    return first, max(stop, first + 1)


def cut_clips(path, info, clips, folder, copy, should_stop=lambda: False):
    """Schneidet alle Clips in einem Durchgang. Ergebnis: Clipname -> CutClip."""
    ranges = {clip.name: get_frame_range(info, clip, copy) for clip in clips}
    waiting = sorted(clips, key=lambda clip: ranges[clip.name][0])
    result = {}
    active = {}
    capture = open_video(path, raw=copy)
    if copy:
        code, extension = COPY_CODECS[info.codec]
    else:
        code, extension = 'mp4v', '.mp4'
    try:
        size = (int(capture.get(cv2.CAP_PROP_FRAME_WIDTH)), int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT)))
        for index in range(len(info.times)):
            if not waiting and not active:
                break
            if should_stop():
                raise Stopped
            if not capture.grab():
                raise CopyError('Video endet beim Schneiden zu früh') if copy else RecordingError(f'{path.name} endet beim Lesen zu früh')
            starting = []
            while waiting and ranges[waiting[0].name][0] == index:
                starting.append(waiting.pop(0))
            if not starting and not active:
                continue
            ok, data = capture.retrieve()
            if not ok:
                raise CopyError('Bild nicht lesbar') if copy else RecordingError(f'{path.name}: Bild {index} ist nicht lesbar')
            for clip in starting:
                first, stop = ranges[clip.name]
                times = info.times[first:stop]
                file = clip.name + extension
                if copy:
                    # Zeiteinheit 1 ms, die echte Zeit bekommt jedes Bild einzeln
                    writer = cv2.VideoWriter(str(folder / file), cv2.CAP_FFMPEG, cv2.VideoWriter_fourcc(*code), 1000.0, size,
                                             [cv2.VIDEOWRITER_PROP_RAW_VIDEO, 1, cv2.VIDEOWRITER_PROP_KEY_INTERVAL, 10 ** 6])
                else:
                    steps = [b - a for a, b in zip(times, times[1:])]
                    rate = min(240.0, 1 / statistics.median(steps)) if steps else 30.0
                    writer = cv2.VideoWriter(str(folder / file), cv2.CAP_FFMPEG, cv2.VideoWriter_fourcc(*code), round(rate, 2), (data.shape[1], data.shape[0]))
                if not writer.isOpened():
                    raise CopyError('Clip lässt sich nicht anlegen') if copy else RecordingError(f'{file} lässt sich nicht schreiben')
                active[clip.name] = writer
                result[clip.name] = CutClip(file, times)
            for name, writer in list(active.items()):
                first, stop = ranges[name]
                if copy:
                    writer.set(cv2.VIDEOWRITER_PROP_KEY_FLAG, 1 if capture.get(cv2.CAP_PROP_LRF_HAS_KEY_FRAME) else 0)
                    writer.set(cv2.VIDEOWRITER_PROP_PTS, round((info.times[index] - info.times[first]) * 1000))
                    writer.set(cv2.VIDEOWRITER_PROP_DTS_DELAY, 0)
                writer.write(data)
                if index + 1 >= stop:
                    writer.release()
                    del active[name]
    finally:
        capture.release()
        for writer in active.values():
            writer.release()
    return result


def write_jpeg(path, image, quality):
    # Nicht imwrite: das scheitert unter Windows an Umlauten im Pfad
    ok, data = cv2.imencode('.jpg', image, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise RecordingError(f'{path.name} lässt sich nicht speichern')
    path.write_bytes(data.tobytes())


def nearest(times, seconds):
    index = bisect_left(times, seconds)
    if index and (index == len(times) or seconds - times[index - 1] <= times[index] - seconds):
        return index - 1
    return index


def extract_images(folder, cut, copy, stills, strips):
    """Dekodiert einen fertigen Clip einmal: prueft ihn und holt die Bilder heraus.
    stills: [(Sekunde, Zieldatei)], strips: [([Sekunden], Zieldatei)] = Bildstreifen fuer die Pruefseite."""
    wanted = {}
    for seconds, target in stills:
        wanted.setdefault(nearest(cut.times, seconds), []).append((target, None))
    tiles = {target: [None] * len(moments) for moments, target in strips}
    for moments, target in strips:
        for position, seconds in enumerate(moments):
            wanted.setdefault(nearest(cut.times, seconds), []).append((target, position))
    capture = open_video(folder / cut.file)
    try:
        count = 0
        while capture.grab():
            if copy and count < len(cut.times) and abs(capture.get(cv2.CAP_PROP_POS_MSEC) / 1000 - (cut.times[count] - cut.times[0])) > 0.002:
                raise CopyError(f'{cut.file}: Zeitstempel weichen ab')
            if count in wanted:
                ok, image = capture.retrieve()
                if not ok:
                    raise CopyError(f'{cut.file}: Bild {count} ist nicht lesbar')
                for target, position in wanted[count]:
                    if position is None:
                        write_jpeg(target, image, 92)
                    else:
                        height = round(image.shape[0] * STRIP_WIDTH / image.shape[1])
                        tiles[target][position] = cv2.resize(image, (STRIP_WIDTH, height), interpolation=cv2.INTER_AREA)
            count += 1
    finally:
        capture.release()
    if count != len(cut.times):
        error = f'{cut.file} hat {count} statt {len(cut.times)} Bilder'
        raise CopyError(error) if copy else RecordingError(error)
    for target, images in tiles.items():
        write_jpeg(target, cv2.hconcat(images), 80)
