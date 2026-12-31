# Video-Worker

Schneidet Aufnahmen von der Live-Seite (herunterladen unter Profil → Aufnahmen) auf dem PC in kurze Clips je Wurf und legt die Beschriftung aus dem Knecht dazu. Das sind die Trainingsdaten für die spätere Wurferkennung. Alles bleibt auf dem PC, es wird nichts hochgeladen.

**Das Originalvideo wird nie verändert oder gelöscht.** Der Worker zeigt nur an, wie viel Platz frei würde.

Braucht Python 3 und OpenCV (`cv2`), beides ist installiert. ffmpeg ist nicht nötig.

## Einrichten

Ordner am besten lokal, nicht in OneDrive (15 Minuten Video sind rund 1,35 GB). Diese Zeilen in jedem neuen PowerShell-Fenster zuerst ausführen:

```powershell
$Worker  = "$HOME\Dev\BiPoOpen-Website\tools\video-worker\worker.py"
$Eingang = "$HOME\Videos\BiPo\Eingang"
$Ausgabe = "$HOME\Videos\BiPo\Auswertung"
New-Item -ItemType Directory -Force $Eingang, $Ausgabe | Out-Null
```

Nach dem Spiel **beide** Dateien vom Handy in den Eingang legen: Video und Würfe (`bipo-….mp4` und `bipo-….json`).

## Laufen lassen

```powershell
# Im Fenster (Ende mit Strg+C)
python $Worker beobachten $Eingang --ausgabe $Ausgabe

# Oder unsichtbar im Hintergrund
Start-Process pythonw -ArgumentList "`"$Worker`" beobachten `"$Eingang`" --ausgabe `"$Ausgabe`""
Get-Content "$Ausgabe\worker.log" -Tail 20 -Encoding utf8
python $Worker beenden --ausgabe $Ausgabe

# Nur eine Aufnahme
python $Worker datei "$Eingang\bipo-2026-12-27-200000.mp4" --ausgabe $Ausgabe
```

Der Worker wartet, bis die Dateien fertig kopiert sind, und verarbeitet jedes Spiel einmal. Bricht er ab, fängt er das angefangene Spiel beim nächsten Start neu an, fertige bleiben. `datei … --neu` verarbeitet ein Spiel noch einmal.

Einstellungen: `--davor 4` und `--danach 1` (Sekunden um den Eintrag), `--ohne-wurf 0.3` (Szenen ohne Wurf je Wurf).

## Prüfen und in den Datensatz aufnehmen

```powershell
# Alle Spiele mit gameId
python $Worker liste --ausgabe $Ausgabe

$Spiel = "gameId aus der Liste"
Start-Process "$Ausgabe\spiele\$Spiel\pruefung.html"

# In der Seite "Prüfung speichern", dann:
python $Worker pruefung "$HOME\Downloads\pruefung-$Spiel.json" --ausgabe $Ausgabe

# Nur wenn ALLE Spieler der Aufnahme und der Nutzung als Trainingsdaten zugestimmt haben
python $Worker aufnehmen $Spiel --einwilligung --ausgabe $Ausgabe
```

Als falsch oder unsicher markierte Labels kommen nicht in den Datensatz. Ungeprüfte schon, mit `"reviewed": false`.

## Spiel löschen

```powershell
python $Worker loeschen $Spiel --ausgabe $Ausgabe
```

Fragt nach (vorher Prüfseite und Player schließen) und löscht nur, was der Worker angelegt hat, auch aus dem Datensatz. Originalvideo, Protokoll, Kopien auf dem Handy und das gespeicherte Spiel auf der Webseite musst du selbst löschen. Der Worker legt das Spiel danach nicht wieder an.

## Was entsteht

```
Auswertung\
  spiele\<gameId>\
    spiel.json                 Einwilligung (consent), Training oder Validierung
    pruefung.html              Prüfseite
    <Aufnahme>\
      manifest.json            Quelle, Einstellungen, ausgelassene Würfe mit Grund, Warnungen
      labels.jsonl             eine Zeile je Wurf, Szene ohne Wurf und Becherstand
      clips.jsonl              Zeit jedes Bilds je Clip
      clips\  standbilder\  vorschau\
  datensatz\
    index.jsonl                alle Labels der Spiele mit Einwilligung, ohne Namen
    uebersicht.json            Zahlen je Spiel
  worker.log
```

- **Zeiten:** `videoSeconds` = Moment des Eintragens im Originalvideo, der Wurf liegt etwas davor. `throwSeconds`, `throwFrame` (Bildnummer) und `window` (4 s davor bis 1 s danach) zählen ab Clipbeginn. `timeSource`: `server` ist genau, `estimated` und `arrival` sind ungenauer.
- **Clips** sind unveränderte Kopien der Originalbilder mit echten Zeitstempeln. Sie müssen mit einem Schlüsselbild anfangen und beginnen deshalb bis zu ein paar Sekunden vor `window`. Überlappende Würfe teilen sich einen Clip, jeder hat sein eigenes Label. Lässt sich ein Video nicht kopieren, wird neu kodiert (`"reencoded": true`): dann gelten nur die Zeiten in `clips.jsonl`, und der Browser spielt die Clips evtl. nicht ab.
- **Becher** sind von 0 bis 9 nummeriert, wie im Knecht-Code. Die Prüfseite zeigt 1 bis 10. `ownCups` ist `null`, wenn der Stand nicht sicher ist.
- **Ausgelassen** werden Würfe ohne Videozeit, während einer Unterbrechung, danach (falls die Videozeit verschoben ist), nach dem Videoende und bei fehlenden Bildern.
- **Aufteilung** immer nach ganzen Spielen und dauerhaft: das 3., 8., 13. … Spiel ist Validierung (rund 20 %).
- **Alte Aufnahmen** ohne gameId bekommen eine feste Ersatz-ID (`alt-…`).

## Tests

```powershell
Set-Location "$HOME\Dev\BiPoOpen-Website\tools\video-worker"
python -B -m unittest
```

Meldungen wie `tag … 'VP80' is not supported` kommen von OpenCV und sind harmlos.
