<template>
    <div
        ref="root"
        class="KnechtRack"
        :class="[`kn-rack--${direction}`, { 'kn-rack--target': isTarget, 'kn-rack--waiting': !isTarget, 'kn-rack--rotated': rotated, 'kn-rack--picking': !!game.pick.value, 'kn-rack--hold': holdEnabled, 'kn-rack--readonly': readonly }]"
        :style="{ '--kn-team-color': getTeamColor(game.match, teamIndex) }"
        @click="onTableClick"
        @pointerdown.capture="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="cancelHold"
        @contextmenu="onContextMenu"
    >
        <!-- Hinter den Bechern: Airball (Ball ueber den Tisch) -->
        <div v-if="isTarget && !readonly" class="kn-zone kn-zone-airball" @click.stop="onAirballClick">
            <span class="kn-zone-label"><KnechtIcon name="airball" /> Airball</span>
        </div>

        <div class="kn-pyramid">
            <div v-for="(row, rowIndex) in CUP_ROWS" :key="rowIndex" class="kn-row">
                <button
                    v-for="cup in row"
                    :key="cup"
                    type="button"
                    class="kn-cup"
                    :class="getCupClass(cup)"
                    :disabled="!isTarget || readonly"
                    :data-cup="cup"
                    :aria-label="`Becher ${cup + 1}`"
                    @click.stop="onCupClick(cup, $event)"
                >
                    <KnechtIcon v-if="getCupMark(cup)" :name="getCupMark(cup)!" class="kn-cup-mark" />
                    <!-- In dieser Runde getroffen: der Ball liegt im Becher. Grosse Bombe in der Mitte, falls ein Treffer hier eine Bombe waere -->
                    <!-- Mit mehreren Handys: wer den Becher abgeraeumt hat (und auf der eigenen Seite: wer trinkt) -->
                    <template v-else-if="getOwner(cup)">
                        <Avatar :name="getPlayer(getOwner(cup)!.thrower.teamIndex, getOwner(cup)!.thrower.playerIndex).name" :avatarImage="getPlayer(getOwner(cup)!.thrower.teamIndex, getOwner(cup)!.thrower.playerIndex).logo" class="kn-cup-owner" :lazy="false" />
                        <span v-if="pending.has(cup)" class="kn-cup-owner-ball"></span>
                        <span v-if="showDrinkers" class="kn-cup-drinker" :title="`${getPlayer(teamIndex, getOwner(cup)!.drinker).name} trinkt`">🍺 {{ getInitials(getPlayer(teamIndex, getOwner(cup)!.drinker).name) }}</span>
                        <span v-if="isBombTarget(cup)" class="kn-cup-bomb-mark" title="Treffer hier = Bombe"><KnechtIcon name="bomb" /></span>
                    </template>
                    <template v-else-if="pending.has(cup)">
                        <span class="kn-cup-ball"></span>
                        <span v-if="isBombTarget(cup)" class="kn-cup-bomb-mark" title="Treffer hier = Bombe"><KnechtIcon name="bomb" /></span>
                    </template>
                    <span v-else class="kn-cup-number">{{ cup + 1 }}</span>
                </button>
            </div>
        </div>

        <!-- Vor und neben den Bechern: Nullwurf -->
        <div v-if="!readonly" class="kn-front">
            <span v-if="isTarget && !game.pick.value" class="kn-zone-label kn-zone-label-miss">
                <template v-if="bounceStep === 'spot'"><KnechtIcon name="bouncer" /> Bouncer · tippe, wo der Ball aufkam</template>
                <template v-else-if="bounceStep === 'cup'"><KnechtIcon name="bouncer" /> Bouncer · in welchen Becher? (daneben = Nullwurf)</template>
                <template v-else><KnechtIcon name="miss" /> Nullwurf · neben die Becher tippen</template>
            </span>
            <slot name="front"></slot>
        </div>

        <!-- Knecht Pro, Ballweg: erst bestaetigen, dann eintragen (es zaehlt der letzte Ball) -->
        <div v-if="isTarget && path.length && !game.pick.value" class="kn-path-bar" @click.stop @pointerdown.stop>
            <span class="kn-path-text" :class="{ 'kn-path-text--bad': !pathResult }">{{ pathText }}</span>
            <div class="kn-path-actions">
                <button type="button" class="kn-path-button" aria-label="Letzten Ball entfernen" @click="removeLastBall"><i class="pi pi-undo"></i></button>
                <button type="button" class="kn-path-button" aria-label="Ballweg verwerfen" @click="clearPath"><i class="pi pi-times"></i></button>
                <button type="button" class="kn-path-button kn-path-button--primary" :disabled="!pathResult" @click="commitPath">Eintragen</button>
            </div>
        </div>
        <KnechtBallPath v-if="isTarget && (path.length || hold?.active)" :path="path" :problems="pathProblems" :hold="loupe" :geometry="holdGeometry" :hittable="game.hittableCups.value" :ballSize="getBallSize()" />

        <!-- Zusatzbecher waehlen (Bouncer, Bombe) -->
        <div v-if="isTarget && game.pick.value" class="kn-pick" @click.stop>
            <KnechtIcon :name="pickIcon" />
            <span class="kn-pick-text">{{ pickText }}</span>
            <button type="button" class="kn-pick-cancel" @click="game.cancelPick()">Abbrechen</button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import KnechtIcon from './KnechtIcon.vue';
import KnechtBallPath from './KnechtBallPath.vue';
import Avatar from '@/components/shared/Avatar.vue';
import { classifyPoint, describePath, getPathProblems, getPathResult, isSameZone, type BallZone, type PathBall } from './knechtBallPath';
import type { CupRemoval } from './knechtCupOwners';
import { classifyMiss, type RackGeometry } from './knechtEdges';
import { vibrate } from './knechtHaptics';
import { CUP_ROWS, getStandingCups } from './knechtEngine';
import type { KnechtIconName } from './knechtIcons';
import { getTeamColor } from './KnechtUtilFunctions';
import type { BiPoKnechtGame } from './useBiPoKnecht';

const props = defineProps<{
    game: BiPoKnechtGame;
    teamIndex: number;                              // wem die Becher gehoeren
    direction: 'up' | 'down' | 'left' | 'right';    // Richtung der Tischkante hinter den Bechern
    isTarget: boolean;                              // auf diese Becher wird gerade geworfen
    rotated?: boolean;                              // Spielermodus: fuer das Team am anderen Tischende gedreht
    owners?: Map<number, CupRemoval> | null;        // mehrere Handys: wer welchen Becher abgeraeumt hat
    showDrinkers?: boolean;                         // eigene Becher: wer sie trinken muss
    readonly?: boolean;                             // nur zuschauen (Live-Seite): ohne Eingabeflaechen
    pro?: boolean;                                  // Knecht Pro: Bouncer in zwei Tipps (Aufprall, dann Becher)
}>();

// Knecht Pro, Bouncer aktiv: erst die Aufprallstelle, dann der Becher
const bounceStep = computed(() => {
    if (!props.pro || !props.game.bouncerArmed.value || props.game.pick.value) return null;
    return props.game.bounceSpot.value ? 'cup' : 'spot';
});

const getOwner = (cup: number) => standing.value.has(cup) ? null : props.owners?.get(cup) ?? null;
const getPlayer = (team: number, player: number) => {
    const entry = team === 0 ? props.game.match.team1 : props.game.match.team2;
    // 1 gegen 1 (Liga): Team-Logo statt Profilbild
    return { name: entry.players[player]?.name ?? '', logo: entry.players.length === 1 ? entry.logo : undefined };
};
const getInitials = (name: string) => name.split(/\s+/).filter(Boolean).map(part => part[0]).join('').slice(0, 2).toUpperCase();

const rack = computed(() => props.game.state.value.racks[props.teamIndex]);
const standing = computed(() => new Set(getStandingCups(rack.value)));
const pending = computed(() => new Set(rack.value.pending));

const getCupClass = (cup: number) => {
    const pick = props.game.pick.value;
    const isHittable = props.isTarget && props.game.hittableCups.value.has(cup);
    return {
        'kn-cup--standing': standing.value.has(cup),
        'kn-cup--pending': pending.value.has(cup),
        'kn-cup--hit': !standing.value.has(cup) && !pending.value.has(cup),
        'kn-cup--hittable': isHittable && !pick,
        'kn-cup--bomb': isHittable && !pick && pending.value.has(cup),
        // Weg und nicht mehr zu treffen: ausgegraut, samt Profilbild. Der Bombenbecher bleibt aktiv.
        'kn-cup--gone': !standing.value.has(cup) && !isBombTarget(cup),
        'kn-cup--candidate': !!pick && props.isTarget && pick.candidates.includes(cup) && !pick.chosen.includes(cup),
        'kn-cup--chosen': !!pick && props.isTarget && (pick.chosen.includes(cup) || pick.cup === cup),
    };
};

// Bei der Auswahl der Zusatzbecher zeigen die gewaehlten Becher Bombe bzw. Bouncer
const pickIcon = computed<KnechtIconName>(() => props.game.pick.value?.type === 'bomb' ? 'bomb' : 'bouncer');

const getCupMark = (cup: number): KnechtIconName | null => {
    const pick = props.game.pick.value;
    if (pick && props.isTarget && (pick.chosen.includes(cup) || pick.cup === cup)) return pickIcon.value;
    return null;
};

const isBombTarget = (cup: number) => props.isTarget && !props.game.pick.value && props.game.hittableCups.value.has(cup);

const pickText = computed(() => {
    const pick = props.game.pick.value;
    if (!pick) return '';
    const left = pick.needed - pick.chosen.length;
    if (pick.type === 'bomb') return `Bombe! Noch ${left} Becher wählen`;
    return 'Bouncer: zweiten Becher wählen';
});

// ─── Eingaben (Ball-Anzeige in Bildschirmkoordinaten, siehe useBiPoKnecht.markBall) ───
// Ball (40 mm) zu Becheroeffnung (ca. 95 mm): der Ball wird immer im echten Verhaeltnis zum Becher gezeichnet
const BALL_TO_CUP = 0.42;
const root = ref<HTMLElement | null>(null);
const getBallSize = () => (root.value?.querySelector('.kn-cup')?.getBoundingClientRect().width ?? 44) * BALL_TO_CUP;

// Wo der Finger wirklich war: Chrome rueckt Tipps auf dem Handy auf nahe Schaltflaechen (Touch-Korrektur),
// das Klick-Ereignis landet dann auf dem Becher, obwohl knapp daneben (= Kante) getippt wurde.
// pointerdown kommt unkorrigiert, daher zaehlt diese Position.
const lastPointer = ref<{ x: number; y: number; time: number } | null>(null);
const rememberPointer = (event: PointerEvent) => { lastPointer.value = { x: event.clientX, y: event.clientY, time: event.timeStamp }; };
const getTapPoint = (event: MouseEvent) => {
    const pointer = lastPointer.value;
    return pointer && event.timeStamp - pointer.time < 1000 ? pointer : { x: event.clientX, y: event.clientY };
};

const onCupClick = (cup: number, event: MouseEvent) => {
    if (takeClick(event)) return;
    // Tipp ausserhalb des runden Bechers (Touch-Korrektur): ist ein Wurf auf den Tisch bzw. an die Kante.
    // Tastatur (detail 0) hat keine Position und trifft immer.
    const cupRect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const tap = getTapPoint(event);
    if (!props.game.pick.value && event.detail > 0 && Math.hypot(tap.x - (cupRect.left + cupRect.width / 2), tap.y - (cupRect.top + cupRect.height / 2)) > cupRect.width / 2) return onTableClick(event);
    // Platz eines abgeraeumten Bechers (oder sonst nicht treffbar): zaehlt wie ein Tipp auf den Tisch
    const pick = props.game.pick.value;
    const tappable = pick ? pick.candidates.includes(cup) || pick.cup === cup : props.game.hittableCups.value.has(cup);
    if (!tappable) return onTableClick(event);
    // Knecht Pro: Bouncer braucht erst die Aufprallstelle - ein Tipp auf einen Becher zaehlt dann als Aufprall dort
    if (bounceStep.value === 'spot') return onTableClick(event);
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (props.game.tapCup(cup)) {
        props.game.markBall('hit', rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width * BALL_TO_CUP);
        vibrate('hit');
    }
};

// Lage der Becher auf dem Bildschirm (nach allen Drehungen), fuer die Kanten-Erkennung
const getGeometry = (): RackGeometry | null => {
    const cups = [...(root.value?.querySelectorAll<HTMLElement>('.kn-cup[data-cup]') ?? [])];
    if (cups.length !== 10) return null;
    const centers: { x: number; y: number }[] = [];
    let radius = 0;
    cups.forEach(element => {
        const rect = element.getBoundingClientRect();
        centers[Number(element.dataset.cup)] = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        radius = Math.min(rect.width, rect.height) / 2;
    });
    const hit = new Set(rack.value.hit);
    return { centers, radius, standing: centers.map((_, cup) => cup).filter(cup => !hit.has(cup)) };
};

// Tippen auf den freien Tisch = Nullwurf, nur auf dem Feld, auf das geworfen wird
const onTableClick = (event: MouseEvent) => {
    if (takeClick(event)) return;
    if (!props.isTarget || props.game.pick.value) return;
    const geometry = getGeometry();
    const tap = getTapPoint(event);
    const detail: { spot?: { x: number; y: number }; edge?: EdgeHit } = geometry ? classifyMiss(tap, geometry) : {};
    // Knecht Pro: erster Tipp beim Bouncer = Aufprallstelle (kein Nullwurf)
    if (bounceStep.value === 'spot') {
        props.game.setBounceSpot(detail.spot ?? { x: 0, y: 0 });
        props.game.markBall('miss', tap.x, tap.y, getBallSize());
        vibrate('table');
        return;
    }
    if (props.game.throwMiss('miss', detail)) {
        props.game.markBall('miss', tap.x, tap.y, getBallSize());
        vibrate(detail.edge ? 'edge' : 'table');
    }
};

// Airball: der Ball landet irgendwo hinter dem Tisch
const onAirballClick = (event: MouseEvent) => {
    if (takeClick(event)) return;
    if (props.game.pick.value) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (props.game.throwMiss('airball')) {
        vibrate('airball');
        props.game.markBall('airball', rect.left + rect.width * (.15 + Math.random() * .7), rect.top + rect.height * (.2 + Math.random() * .6), getBallSize());
    }
};

// ─── Knecht Pro: Ballweg mit Lupe ───
// Finger halten: Lupe erscheint, die Stelle unter dem Finger (Kante, Becher, Tisch) wird hervorgehoben, Loslassen legt
// einen Ball ab. Weitere Baelle (halten oder einfach tippen) zeigen den Weg, ein Ball laesst sich mit Halten verschieben.
// Eingetragen wird erst mit "Eintragen": es zaehlt, wo der letzte Ball liegt.
const HOLD_MS = 320;
const MOVE_TOLERANCE = 12;
const path = ref<PathBall[]>([]);
type Hold = { pointerId: number; startX: number; startY: number; x: number; y: number; zone: BallZone; active: boolean; moving: number | null; timer: ReturnType<typeof setTimeout> | null };
const hold = ref<Hold | null>(null);
const holdGeometry = ref<RackGeometry | null>(null);
let swallowClickUntil = 0;

// Halten nur, wenn gerade normal eingetragen wird (nicht beim Bouncer in zwei Tipps oder bei der Becherauswahl)
const holdEnabled = computed(() => !!props.pro && props.isTarget && !props.game.pick.value && !props.game.bouncerArmed.value);
const pathProblems = computed(() => getPathProblems(path.value, props.game.hittableCups.value));
const pathResult = computed(() => getPathResult(path.value, props.game.hittableCups.value));
const pathText = computed(() => {
    const firstProblem = pathProblems.value.find(Boolean);
    return firstProblem ? `Ball ${pathProblems.value.indexOf(firstProblem) + 1}: ${firstProblem}` : describePath(path.value, pathResult.value);
});
const loupe = computed(() => hold.value?.active ? { x: hold.value.x, y: hold.value.y, zone: hold.value.zone, moving: hold.value.moving } : null);

const isInAirball = (x: number, y: number) => {
    const rect = root.value?.querySelector('.kn-zone-airball')?.getBoundingClientRect();
    return !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
};
const zoneAt = (x: number, y: number): BallZone | null => {
    if (isInAirball(x, y)) return { kind: 'airball' };
    const geometry = holdGeometry.value ?? getGeometry();
    return geometry ? classifyPoint({ x, y }, geometry) : null;
};
const ZONE_HAPTICS = { cup: 'hit', rim: 'edge', table: 'table', airball: 'airball' } as const;

const clearTimer = () => { if (hold.value?.timer) clearTimeout(hold.value.timer); };
const cancelHold = () => { clearTimer(); hold.value = null; };

const onPointerDown = (event: PointerEvent) => {
    rememberPointer(event);
    if (!holdEnabled.value || hold.value || (event.target as HTMLElement | null)?.closest('.kn-path-bar')) return;
    const zone = zoneAt(event.clientX, event.clientY);
    if (!zone) return;
    // Auf einem schon gelegten Ball: dieser wird verschoben
    const size = getBallSize();
    const moving = path.value.findIndex(ball => Math.hypot(ball.x - event.clientX, ball.y - event.clientY) <= size);
    hold.value = {
        pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, zone, active: false,
        moving: moving >= 0 ? moving : null,
        timer: setTimeout(() => {
            if (!hold.value) return;
            holdGeometry.value = getGeometry();
            hold.value = { ...hold.value, active: true, timer: null };
            try { root.value?.setPointerCapture(event.pointerId); } catch { /* egal */ }
            vibrate(ZONE_HAPTICS[hold.value.zone.kind]);
        }, HOLD_MS),
    };
};

const onPointerMove = (event: PointerEvent) => {
    const current = hold.value;
    if (!current || event.pointerId !== current.pointerId) return;
    if (!current.active) {
        if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > MOVE_TOLERANCE) cancelHold();
        return;
    }
    const zone = zoneAt(event.clientX, event.clientY) ?? current.zone;
    if (!isSameZone(zone, current.zone)) vibrate(ZONE_HAPTICS[zone.kind]);
    hold.value = { ...current, x: event.clientX, y: event.clientY, zone };
};

const onPointerUp = (event: PointerEvent) => {
    const current = hold.value;
    if (!current || event.pointerId !== current.pointerId) return;
    clearTimer();
    hold.value = null;
    if (!current.active) return;
    // Der Klick nach dem Loslassen soll nichts eintragen
    swallowClickUntil = event.timeStamp + 600;
    const ball: PathBall = { x: current.x, y: current.y, zone: current.zone };
    path.value = current.moving !== null ? path.value.map((entry, index) => index === current.moving ? ball : entry) : [...path.value, ball];
};

// Lange druecken oeffnet sonst das Kontextmenue des Browsers
const onContextMenu = (event: Event) => { if (holdEnabled.value) event.preventDefault(); };

// true: der Klick ist erledigt (direkt nach dem Halten, oder als weiterer Ball im Ballweg)
const takeClick = (event: MouseEvent) => {
    if (event.timeStamp < swallowClickUntil) { event.stopPropagation(); return true; }
    if (!path.value.length || !props.isTarget || props.game.pick.value || event.detail === 0) return false;
    event.stopPropagation();
    const tap = getTapPoint(event);
    const zone = zoneAt(tap.x, tap.y);
    if (!zone) return true;
    path.value = [...path.value, { x: tap.x, y: tap.y, zone }];
    vibrate(ZONE_HAPTICS[zone.kind]);
    return true;
};

const removeLastBall = () => { path.value = path.value.slice(0, -1); };
const clearPath = () => { path.value = []; holdGeometry.value = null; };

const commitPath = () => {
    const result = pathResult.value;
    if (!result) return;
    const last = path.value[path.value.length - 1];
    clearPath();
    if (result.outcome === 'airball') {
        if (props.game.throwMiss('airball')) vibrate('airball');
        return;
    }
    if (result.outcome === 'miss') {
        if (props.game.throwMiss('miss', { ...(result.spot && { spot: result.spot }), ...(result.edge && { edge: result.edge }) })) {
            props.game.markBall('miss', last.x, last.y, getBallSize());
            vibrate(result.edge ? 'edge' : 'table');
        }
        return;
    }
    // Treffer, vorher auf dem Tisch = Bouncer (Aufprallstelle wie beim Bouncer in zwei Tipps)
    if (result.bounceSpot) {
        if (!props.game.bouncerArmed.value) props.game.toggleBouncer();
        props.game.setBounceSpot(result.bounceSpot);
    }
    if (props.game.tapCup(result.cup, result.edge)) {
        props.game.markBall('hit', last.x, last.y, getBallSize());
        vibrate('hit');
    }
};

// Anderes Team am Zug, Spielstand geaendert (z.B. Rueckgaengig) oder Pro aus: offener Ballweg verfaellt
watch(() => [props.isTarget, props.pro, props.game.actions.value.length], () => { cancelHold(); clearPath(); });
onBeforeUnmount(cancelHold);
</script>

<style scoped>
.KnechtRack{
    position: relative;
    display: flex;
    align-items: stretch;
    width: 100%;
    height: 100%;
    container-type: size;
    background: var(--bp-fill);
    transition: background .25s ease, opacity .25s ease, filter .25s ease;
}
.kn-rack--up{ flex-direction: column; }
.kn-rack--down{ flex-direction: column-reverse; }
.kn-rack--left{ flex-direction: row; }
.kn-rack--right{ flex-direction: row-reverse; }
.kn-rack--rotated{ transform: rotate(180deg); }
/* Knecht Pro: Halten fuer die Lupe, ohne dass der Browser scrollt, markiert oder ein Menue oeffnet */
.kn-rack--hold{
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
}

/* ─── Knecht Pro: Ballweg bestaetigen ─── */
.kn-path-bar{
    position: absolute;
    left: 8px;
    right: 8px;
    bottom: 8px;
    z-index: 6;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 14px;
    background: var(--bp-surface);
    box-shadow: 0 6px 18px rgba(0, 0, 0, .2);
}
.kn-path-text{
    font-size: 13px;
    font-weight: 700;
    color: var(--bp-text-strong);
}
.kn-path-text--bad{
    color: #E5484D;
}
.kn-path-actions{
    display: flex;
    gap: 6px;
}
.kn-path-button{
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    height: 40px;
    padding: 0 12px;
    border: 1px solid var(--bp-border);
    border-radius: 10px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
}
.kn-path-button--primary{
    flex: 1;
    border: none;
    background: var(--main-color);
    color: white;
}
.kn-path-button:disabled{
    opacity: .4;
    cursor: default;
}

.kn-rack--target{
    cursor: pointer;
    background: var(--bp-fill-strong);
    box-shadow: inset 0 0 0 1.5px rgba(31, 35, 40, .08);
}
.kn-rack--readonly{
    pointer-events: none;
}
.kn-rack--waiting{
    background: var(--bp-fill-soft);
    filter: grayscale(.85);
    opacity: .5;
    pointer-events: none;
}

/* ─── Zonen ─── */
.kn-zone{
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 18%;
    margin: 6px;
    border: 1.5px dashed rgba(31, 35, 40, .18);
    border-radius: 14px;
    background: rgba(97, 195, 217, .06);
    transition: background .15s ease;
}
.kn-zone:active{
    background: rgba(97, 195, 217, .18);
}
.kn-rack--left .kn-zone,
.kn-rack--right .kn-zone{
    flex-basis: 14%;
}
.kn-zone-label{
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: .06em;
    text-transform: uppercase;
    color: var(--bp-text-subtle);
    pointer-events: none;
}
.kn-zone-label .KnechtIcon{
    font-size: 15px;
}
.kn-rack--left .kn-zone-airball .kn-zone-label{ writing-mode: vertical-rl; transform: rotate(180deg); }
.kn-rack--right .kn-zone-airball .kn-zone-label{ writing-mode: vertical-rl; }

/* ─── Becher (Draufsicht: farbiger Rand, heller Boden) ─── */
.kn-pyramid{
    --kn-cup: min(16.5cqw, 11cqh);
    display: flex;
    flex-direction: column-reverse;
    align-items: center;
    justify-content: center;
    gap: calc(var(--kn-cup) * .14);
    flex: 1;
    min-height: 0;
    min-width: 0;
}
.kn-rack--down .kn-pyramid{ flex-direction: column; }
/* Schiri (Tisch von der Seite): neben dem Dreieck liegen Airball-Zone (14 %) und Hinweis (20 %), das Dreieck
   ist etwa 4,4 Becher breit. 13,5 % der Breite fuellt den Platz dazwischen aus, mit etwas Abstand. */
.kn-rack--left .kn-pyramid,
.kn-rack--right .kn-pyramid{
    --kn-cup: min(13.5cqw, 19cqh);
    flex-direction: row-reverse;
}
.kn-rack--right .kn-pyramid{ flex-direction: row; }
.kn-rack--waiting .kn-pyramid{
    --kn-cup: min(12cqw, 17cqh);
}
/* Wartender Tisch: deutlich kleiner als der, auf den geworfen wird */
.kn-rack--waiting.kn-rack--left .kn-pyramid,
.kn-rack--waiting.kn-rack--right .kn-pyramid{
    --kn-cup: min(12cqw, 11.5cqh);
}

/* Nur zuschauen: ohne Eingabeflaechen darf das Dreieck den Tisch ausfuellen */
.kn-rack--readonly .kn-pyramid{ --kn-cup: min(16.5cqw, 18cqh); }
.kn-rack--readonly.kn-rack--waiting .kn-pyramid{ --kn-cup: min(14cqw, 17cqh); }
.kn-rack--readonly.kn-rack--left .kn-pyramid,
.kn-rack--readonly.kn-rack--right .kn-pyramid{ --kn-cup: min(17cqw, 18cqh); }
.kn-rack--readonly.kn-rack--waiting.kn-rack--left .kn-pyramid,
.kn-rack--readonly.kn-rack--waiting.kn-rack--right .kn-pyramid{ --kn-cup: min(15cqw, 13cqh); }

.kn-row{
    display: flex;
    justify-content: center;
    gap: calc(var(--kn-cup) * .14);
}
/* Becher 1 jeder Reihe liegt aus Sicht des Werfers links (siehe knechtFormations.ts).
   Wartendes Team unten und linker Tisch im Schiedsrichter-Modus sind dafuer gespiegelt. */
.kn-rack--down .kn-row{ flex-direction: row-reverse; }
.kn-rack--left .kn-row{ flex-direction: column-reverse; }
.kn-rack--right .kn-row{ flex-direction: column; }

.kn-cup{
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--kn-cup);
    height: var(--kn-cup);
    padding: 0;
    border: none;
    border-radius: 50%;
    background: color-mix(in srgb, var(--kn-team-color) 18%, var(--bp-surface));
    box-shadow: inset 0 0 0 calc(var(--kn-cup) * .11) var(--kn-team-color);
    color: var(--kn-team-color);
    cursor: default;
    transition: transform .12s ease, background .2s ease, box-shadow .2s ease, opacity .2s ease;
}
.kn-cup-mark{
    font-size: calc(var(--kn-cup) * .4);
}
.kn-cup-number{
    font-size: calc(var(--kn-cup) * .3);
    font-weight: 800;
    line-height: 1;
    opacity: .55;
    pointer-events: none;
}
.kn-cup--hit .kn-cup-number{
    color: var(--bp-text-subtle);
    opacity: .6;
}
.kn-cup-owner{
    width: 82% !important;
    height: 82% !important;
    font-size: calc(var(--kn-cup) * .26) !important;
    pointer-events: none;
}
/* Abgeraeumt: Becher, Bild des Werfers, Ball und Trinker treten zurueck, damit die stehenden Becher herausstechen */
.kn-cup--gone:not(.kn-cup--chosen) .kn-cup-owner,
.kn-cup--gone:not(.kn-cup--chosen) .kn-cup-owner-ball,
.kn-cup--gone:not(.kn-cup--chosen) .kn-cup-ball,
.kn-cup--gone:not(.kn-cup--chosen) .kn-cup-drinker{
    filter: grayscale(1);
    opacity: .4;
}
.kn-cup-owner-ball{
    position: absolute;
    left: -4%;
    bottom: -4%;
    width: 34%;
    height: 34%;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #FFFFFF 0%, #EFEFEF 55%, #CFCFCF 100%);
    box-shadow: 0 1px 3px rgba(31, 35, 40, .35);
    pointer-events: none;
}
.kn-cup-drinker{
    position: absolute;
    left: 50%;
    bottom: -14%;
    transform: translateX(-50%);
    padding: 0 4px;
    border-radius: 999px;
    background: #F5B82E;
    color: #1F2328;
    font-size: calc(var(--kn-cup) * .2);
    font-weight: 800;
    line-height: 1.4;
    white-space: nowrap;
    pointer-events: none;
}
.kn-cup-ball{
    width: 42%;
    height: 42%;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #FFFFFF 0%, #EFEFEF 55%, #CFCFCF 100%);
    box-shadow: 0 1px 3px rgba(31, 35, 40, .3);
}

.kn-cup--hittable{
    cursor: pointer;
}
.kn-cup--hittable:active{
    transform: scale(.9);
}
.kn-cup--hit{
    background: transparent;
    box-shadow: inset 0 0 0 1.5px var(--bp-border-strong);
}
.kn-cup--pending{
    background: color-mix(in srgb, var(--kn-team-color) 10%, var(--bp-surface));
    box-shadow: inset 0 0 0 calc(var(--kn-cup) * .11) color-mix(in srgb, var(--kn-team-color) 55%, var(--bp-surface));
}
.kn-cup--bomb{
    cursor: pointer;
}
/* Bombenbecher: grosses Symbol mitten auf dem Bild des Werfers, hier ist jeder Treffer eine Bombe */
.kn-cup-bomb-mark{
    position: absolute;
    inset: 14%;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: #F5A524;
    box-shadow: 0 0 0 2px var(--bp-surface), 0 2px 6px rgba(0, 0, 0, .3);
    color: #1F2328;
    font-size: calc(var(--kn-cup) * .5);
    pointer-events: none;
}
.kn-cup--candidate{
    cursor: pointer;
    animation: kn-glow 1.2s ease-in-out infinite;
}
.kn-cup--chosen{
    background: var(--bp-inverse-bg);
    box-shadow: inset 0 0 0 calc(var(--kn-cup) * .11) var(--bp-inverse-bg);
    color: var(--bp-inverse-text);
}
.kn-rack--picking .kn-cup:not(.kn-cup--candidate):not(.kn-cup--chosen){
    opacity: .35;
}

@keyframes kn-glow{
    0%, 100%{ outline: 2px solid rgba(245, 165, 36, .9); outline-offset: 2px; }
    50%{ outline: 2px solid rgba(245, 165, 36, .3); outline-offset: 5px; }
}

/* ─── Vorderer Bereich (Nullwurf + Steuerung) ─── */
.kn-front{
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    flex: 0 0 auto;
    min-height: 0;
    padding: 8px 10px 10px;
}
/* Schiri: hier steht nur der Hinweis (Nullwurf / Bouncer-Schritte), die Knoepfe liegen beim werfenden Team */
.kn-rack--left .kn-front,
.kn-rack--right .kn-front{
    width: 20%;
    padding: 10px 6px;
}
/* Wartender Tisch: keine Eingabe, das Dreieck steht mittig */
.kn-rack--waiting.kn-rack--left .kn-front,
.kn-rack--waiting.kn-rack--right .kn-front{ display: none; }
.kn-zone-label-miss{
    font-size: 10px;
    text-align: center;
}
/* Schmale Spalte neben dem Dreieck: Symbol ueber dem Text, Text bricht zwischen Woertern um */
.kn-rack--left .kn-zone-label-miss,
.kn-rack--right .kn-zone-label-miss{
    flex-direction: column;
    gap: 3px;
    max-width: 100%;
    font-size: 9px;
    letter-spacing: .03em;
    overflow-wrap: anywhere;
    hyphens: auto;
}

/* ─── Zusatzbecher waehlen ─── */
.kn-pick{
    position: absolute;
    left: 50%;
    top: 8px;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 8px 8px 14px;
    border-radius: 999px;
    background: #1F2328;
    color: white;
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
    transform: translateX(-50%);
    box-shadow: 0 6px 18px rgba(0, 0, 0, .2);
}
.kn-pick-cancel{
    padding: 6px 10px;
    border: none;
    border-radius: 999px;
    background: rgba(255, 255, 255, .15);
    color: white;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
}
</style>
