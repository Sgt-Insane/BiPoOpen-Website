import { reactive } from 'vue';
import RELEASES from '@/releases.json';
import { isDemoMode } from '@/util/demoGames';

// Entwickler-Features: neue Funktionen sind schon auf der Live-Seite, aber erst sichtbar, wenn
// (a) ihre Version in releases.json veroeffentlicht ist (Eintrag ohne "draft": true) – dann fuer alle, oder
// (b) der Entwicklermodus auf diesem Geraet an ist und das Feature unter /Entwickler eingeschaltet wurde.
//
// Ablauf fuer ein neues Feature:
//   1. Hier eintragen mit der geplanten Version, im Code mit isFeatureOn('…') verstecken
//   2. Mergen: auf der Live-Seite nur im Entwicklermodus sichtbar (7× auf „Neuigkeiten“ tippen oder /Entwickler)
//   3. Freigeben: in releases.json beim Eintrag dieser Version "draft": true entfernen und mergen
//      -> Feature fuer alle sichtbar, die GitHub Action verschickt den Update-Push
//
// Versionsnummern MAJOR.MINOR.PATCH: grosses Update = erste Zahl, neues Feature = zweite, Bugfix/Optimierung = dritte.
// Vorschlag fuer die naechste Nummer aus den Commits seit der letzten Version: npm run version:next

// notes: das Wichtige (immer sichtbar, die ersten drei kommen in den Update-Push), details: Kleinigkeiten zum Aufklappen
// push: false = Version wird veroeffentlicht (Neuigkeiten, Features frei), aber ohne Update-Push. Fehlt es, gibt es den Push.
export type Release = { version: string; date: string; title: string; notes: string[]; details?: string[]; draft?: boolean; push?: boolean };

// Die Schalter unter /Entwickler blenden nur ein: jedes Feature braucht seinen Einstieg auf der Webseite selbst
export const FEATURES = {
    live: {
        title: 'Live-Ticker',
        description: 'Laufende Knecht-Spiele live auf der Startseite verfolgen. Neue Knecht-Spiele gehen automatisch live.',
        release: '2.1.0',
    },
    profil: {
        title: 'Profil',
        description: 'Standard-Profil auf diesem Handy: Knopf oben rechts und Seite „Mein Profil“.',
        release: '2.1.0',
    },
    anstossen: {
        title: 'Mehrere Handys & Anstoßen',
        description: 'Jeder spielt mit seinem Handy: Lobby per Anstoßen oder PIN, Bereit, Beitreten zu laufenden Spielen. Einstieg im Formular „Spiel eintragen“.',
        release: '2.1.0',
    },
    shareOverlay: {
        title: 'Story-Overlay',
        description: 'Statistik eines Spiels als durchsichtiges Bild im Story-Format, zum Drüberlegen über ein eigenes Foto.',
        release: '2.1.0',
    },
    karte: {
        title: 'Karte & Standort',
        description: 'Standort beim Eintragen, „BiPo Karte“ mit Heatmap, Kachel auf der Startseite und „Lieblingsorte“ im Spielerprofil.',
        release: '2.1.0',
    },
    aufnahme: {
        title: 'Spiel filmen',
        description: 'Ein zweites Handy auf dem Stativ filmt das Knecht-Spiel: Live-Spiel antippen, dann „Dieses Spiel filmen“. Video und Würfe werden zusammen gespeichert, als Trainingsdaten für die automatische Wurferkennung.',
        release: '2.2.0',
    },
    stream: {
        title: 'Livestream senden',
        description: 'Das Kamera-Handy überträgt das Spiel live: „Spiel filmen“ einschalten, Live-Spiel antippen, „Dieses Spiel filmen“, „Livestream starten“. Zuschauen können alle, auf der Live-Seite des Spiels unter dem Spielfeld.',
        release: '2.3.0',
    },
} satisfies Record<string, { title: string; description: string; release: string }>;

export type FeatureKey = keyof typeof FEATURES;

const ALL_RELEASES = RELEASES as Release[];
export const publishedReleases = ALL_RELEASES.filter(release => !release.draft);
export const draftReleases = ALL_RELEASES.filter(release => release.draft);

export const isReleased = (key: FeatureKey) => publishedReleases.some(release => release.version === FEATURES[key].release);

// ─── Entwicklermodus (nur dieses Geraet) ───
const STORAGE_KEY = 'bipo_dev_features';
type DevState = { enabled: boolean; features: Partial<Record<FeatureKey, boolean>> };

const load = (): DevState => {
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '') as Partial<DevState>;
        return { enabled: !!stored.enabled, features: stored.features ?? {} };
    } catch {
        // Dev-Server: Entwicklermodus von Anfang an an
        return { enabled: isDemoMode, features: {} };
    }
};

export const devState = reactive<DevState>(load());

const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(devState)); } catch { /* privater Modus */ }
};

export const setDevMode = (enabled: boolean) => {
    devState.enabled = enabled;
    save();
};

// Im Entwicklermodus sind unveroeffentlichte Features standardmaessig an, einzeln abschaltbar
export const isFeatureToggledOn = (key: FeatureKey) => devState.features[key] ?? true;

export const setFeature = (key: FeatureKey, on: boolean) => {
    devState.features[key] = on;
    save();
};

export const isFeatureOn = (key: FeatureKey) => isReleased(key) || (devState.enabled && isFeatureToggledOn(key));

// Nur im Entwicklermodus zu sehen (an, aber noch nicht veroeffentlicht): dann bekommt das Element ein kleines DEV.
// Mehrere Features: sichtbar, wenn eines an ist - DEV nur, solange keines davon veroeffentlicht ist.
export const isDevOnly = (keys: FeatureKey | FeatureKey[]) => {
    const list = Array.isArray(keys) ? keys : [keys];
    return list.every(key => !isReleased(key)) && list.some(isFeatureOn);
};

// Update-Push genau so, wie ihn das Backend baut (packages/backend/src/controllers/Push.ts)
export const buildReleasePush = (release: Release) => ({
    title: `🎉 Update ${release.version}${release.title ? ` · ${release.title}` : ''}`,
    body: release.notes.slice(0, 3).join(' · ') || 'Neue Version der BiPo-Open-Seite',
    url: '/Neuigkeiten',
    tag: `release-${release.version}`,
});
