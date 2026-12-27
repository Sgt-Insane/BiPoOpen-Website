<template>
    <div
        ref="root"
        class="KnechtRack"
        :class="[`kn-rack--${direction}`, { 'kn-rack--target': isTarget, 'kn-rack--waiting': !isTarget, 'kn-rack--rotated': rotated, 'kn-rack--picking': !!game.pick.value, 'kn-rack--locked': isTarget && !readonly && game.needsPlayer.value, 'kn-rack--readonly': readonly }]"
        :style="{ '--kn-team-color': getTeamColor(game.match, teamIndex) }"
        @click="onClick(null)"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @contextmenu="onContextMenu"
        @dragstart.prevent
    >
        <!-- Hinter den Bechern: Airball (Ball ueber den Tisch), nach Kante oder Tisch "Vom Tisch" -->
        <div v-if="isTarget && !readonly" class="kn-zone kn-zone-airball" :class="{ 'kn-zone--off-table': !!game.pendingBall.value, 'kn-zone--aimed': !!airballAt }" @click.stop="onClick('airball')">
            <span class="kn-zone-label"><KnechtIcon :name="game.pendingBall.value ? 'offTable' : 'airball'" /> {{ game.pendingBall.value ? 'Vom Tisch' : 'Airball' }}</span>
        </div>

        <!-- Eines der vier Tischfelder: moeglichst quadratisch, die Becher stehen hinten. Drumherum ist kein Tisch -->
        <div class="kn-table">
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
                    @click.stop="onClick(cup)"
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

        <!-- Pro-Modus: auf das gesperrte Feld getippt -->
        <div v-if="warning && isTarget && game.needsPlayer.value" :key="game.playerAsked.value" class="kn-player-warning" role="alert"><i class="pi pi-stopwatch"></i> Erst Spieler antippen!</div>

        <!-- Vor und neben den Bechern: Nullwurf -->
        <div v-if="!readonly" class="kn-front">
            <span v-if="isTarget && !game.pick.value" class="kn-zone-label kn-zone-label-miss">
                <template v-if="game.needsPlayer.value"><i class="pi pi-stopwatch"></i> <span>Erst antippen, wer wirft<br />Dann den Ball eintragen</span></template>
                <template v-else-if="game.pendingBall.value"><span>Wohin danach?<br />Becher = rein · Tisch = bleibt liegen</span></template>
                <template v-else-if="game.trickshotPending.value"><KnechtIcon name="trickshot" /> <span>Trickshot: {{ getPlayer(1 - teamIndex, game.selectedPlayer.value).name }} wirft<br />Tisch = Nullwurf</span></template>
                <template v-else><KnechtIcon name="miss" /> <span>Tisch tippen = Nullwurf<br />Halten = Kante / Bouncer</span></template>
            </span>
            <slot name="front"></slot>
        </div>
        </div>

        <!-- Ball an der Kante oder auf dem Tisch (Halten), danach "Wohin danach?" -->
        <KnechtBallPath v-if="showPath" :path="path" :holding="!!holdContact" :countdown="game.pendingCountdown.value" :geometry="geometry!" :ballSize="geometry!.radius * 2 * BALL_TO_CUP" :flipped="rotated" />

        <!-- Gehaltener Ball ueber der Airball-Zone: loslassen = Airball (bzw. "Vom Tisch") -->
        <Teleport v-if="airballAt && geometry" to="body">
            <span class="kn-landed kn-landed--held" :style="{ left: `${airballAt.x}px`, top: `${airballAt.y}px`, width: `${geometry.radius * 2 * BALL_TO_CUP}px`, height: `${geometry.radius * 2 * BALL_TO_CUP}px` }" aria-hidden="true"></span>
        </Teleport>

        <!-- Nullwurf: der Ball bleibt kurz genau an der getippten Stelle liegen -->
        <Teleport v-if="flash" to="body">
            <span :key="flash.id" class="kn-landed" :style="flash.style" aria-hidden="true"></span>
        </Teleport>

        <!-- Zusatzbecher waehlen (Bouncer, Bombe) -->
        <div v-if="isTarget && game.pick.value" class="kn-pick" @click.stop>
            <KnechtIcon :name="pickIcon" />
            <span class="kn-pick-text">{{ pickText }}</span>
            <button type="button" class="kn-pick-cancel" @click="game.cancelPick()">Abbrechen</button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import KnechtIcon from './KnechtIcon.vue';
import KnechtBallPath from './KnechtBallPath.vue';
import Avatar from '@/components/shared/Avatar.vue';
import { HOLD_MS, addContact, contactPoint, cupAt, dragContact, rimContact, tableContact, type BallContact } from './knechtBallPath';
import type { CupRemoval } from './knechtCupOwners';
import { getSpot, type RackGeometry } from './knechtEdges';
import { vibrate } from './knechtHaptics';
import { CUP_ROWS, getAimedCups, getStandingCups } from './knechtEngine';
import type { KnechtIconName } from './knechtIcons';
import { getAirballSide } from './knechtQuadrants';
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
}>();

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
// Bis hierhin (in Becherradien) beruehrt der Ball den Becher noch: Tippen = Treffer, Halten = Kante
const CUP_REACH = 1 + BALL_TO_CUP;
const root = ref<HTMLElement | null>(null);

// Lage der Becher auf dem Bildschirm (nach allen Drehungen)
const getGeometry = (): RackGeometry | null => {
    const cups = [...(root.value?.querySelectorAll<HTMLElement>('.kn-cup[data-cup]') ?? [])];
    if (cups.length !== 10) return null;
    const centers: { x: number; y: number }[] = [];
    let radius = 0;
    cups.forEach(element => {
        const rect = element.getBoundingClientRect();
        centers[Number(element.dataset.cup)] = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        // Groesster Wert: ein gerade gedrueckter Becher ist etwas verkleinert
        radius = Math.max(radius, Math.min(rect.width, rect.height) / 2);
    });
    const hit = new Set(rack.value.hit);
    return { centers, radius, standing: centers.map((_, cup) => cup).filter(cup => !hit.has(cup)) };
};
// Fuer die Anzeige des Balls: folgt dem Feld, wenn es sich verschiebt (Handy gedreht, Tisch wird groesser)
const geometry = shallowRef<RackGeometry | null>(null);
const refreshGeometry = () => { if (props.isTarget && (holdContact.value || props.game.pendingBall.value)) geometry.value = getGeometry(); };

type Point = { x: number; y: number };
const contains = (rect: DOMRect | undefined, { x, y }: Point) => !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
const getAirballRect = () => root.value?.querySelector('.kn-zone-airball')?.getBoundingClientRect();
const markBall = (point: Point, radius: number) => props.game.markBall(point.x, point.y, radius * 2 * BALL_TO_CUP);

// Hinweis nach einem Tipp auf das gesperrte Feld (Pro-Modus)
const WARNING_MS = 1600;
const warning = ref(false);
let warningTimer: ReturnType<typeof setTimeout> | null = null;
watch(() => props.game.playerAsked.value, () => {
    if (warningTimer) clearTimeout(warningTimer);
    warning.value = true;
    warningTimer = setTimeout(() => { warning.value = false; }, WARNING_MS);
});
onBeforeUnmount(() => { if (warningTimer) clearTimeout(warningTimer); });

// ─── Tippen = fertig ───
// time: Finger beruehrt das Feld = Zeitpunkt des Wurfs
const enterCup = (cup: number, field: RackGeometry, time?: number) => {
    if (!props.game.tapCup(cup, time)) return;
    markBall(field.centers[cup], field.radius);
    vibrate('hit');
};

// Airball, bzw. "Vom Tisch" ("Wohin danach?" und Trickshot): Ball ist ueber den Tisch weg
const enterAirball = (field: RackGeometry, tap?: Point, time?: number) => {
    const offTable = !!props.game.pendingBall.value;
    const side = tap && getAirballSide(getSpot(tap, field), getAimedCups(props.game.state.value));
    if (!props.game.throwMiss('airball', { side }, time)) return;
    vibrate(offTable ? 'table' : 'airball');
    const rect = getAirballRect();
    const point = tap ?? (rect && { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    if (point) markBall(point, field.radius);
};

const enterTable = (field: RackGeometry, tap?: Point, time?: number) => {
    if (!props.game.throwMiss('miss', tap && { spot: getSpot(tap, field) }, time)) return;
    vibrate('table');
};

// Auf niedrigen Bildschirmen ragen die hinteren Becher in die Airball-Zone: der Becher unter dem Finger geht vor
const isAirball = (point: Point, field: NonNullable<ReturnType<typeof getGeometry>>) => {
    const cup = cupAt(point, field, 1);
    return contains(getAirballRect(), point) && !(cup !== null && props.game.hittableCups.value.has(cup));
};

const enterTap = (tap: Point, time: number) => {
    const field = getGeometry();
    if (!field) return;
    const pick = props.game.pick.value;
    if (pick) {
        // Zusatzbecher: nur die moeglichen Becher zaehlen, dafuer mit etwas mehr Spielraum
        const cup = cupAt(tap, field, 1.4, pick.candidates);
        if (cup !== null) enterCup(cup, field);
        return;
    }
    if (isAirball(tap, field)) return enterAirball(field, tap, time);
    // Der naechste treffbare Becher, den der Ball hier beruehren wuerde. Zwischen den Bechern gibt es keinen Tisch.
    // Mitten auf dem Platz eines abgeraeumten Bechers ist wieder Tisch.
    const cup = cupAt(tap, field, CUP_REACH, [...props.game.hittableCups.value]);
    if (cup !== null) return enterCup(cup, field, time);
    enterTable(field, tap, time);
};

// ─── Tippen oder Halten ───
// Ausgewertet wird der Finger selbst und nicht das Klick-Ereignis: der Browser verschiebt Klicks auf nahe Schaltflaechen und
// laesst sie ausfallen, wenn der Finger etwas rutscht. Es zaehlt die Stelle, an der der Finger aufgesetzt hat.
const TAP_SLIP = 24;                    // so weit darf der Finger beim Tippen rutschen, darueber war es ein Wischen
type Press = { pointerId: number; start: Point; at: Point; time: number; timer: ReturnType<typeof setTimeout> | null };
let press: Press | null = null;
// Finger haelt: der Ball klebt an der Kante bzw. liegt auf dem Tisch unter dem Finger
const holdContact = shallowRef<BallContact | null>(null);
// Finger haelt den Ball ueber der Airball-Zone (dann gibt es keinen holdContact)
const airballAt = shallowRef<Point | null>(null);

const cancelPress = () => {
    if (press?.timer) clearTimeout(press.timer);
    press = null;
    holdContact.value = null;
    airballAt.value = null;
};

// Der Browser schickt nach dem Loslassen noch einen Klick. Das Feld hat sich dann schon geaendert, er koennte sonst
// einen zweiten Wurf eintragen oder einen Knopf treffen, der gerade erst erschienen ist.
const swallowClick = (event: Event) => { stopSwallowing(); event.stopPropagation(); event.preventDefault(); };
let swallowTimer: ReturnType<typeof setTimeout> | null = null;
const stopSwallowing = () => {
    if (swallowTimer) clearTimeout(swallowTimer);
    swallowTimer = null;
    window.removeEventListener('click', swallowClick, true);
    window.removeEventListener('pointerdown', stopSwallowing, true);
};
const swallowNextClick = () => {
    stopSwallowing();
    window.addEventListener('click', swallowClick, true);
    window.addEventListener('pointerdown', stopSwallowing, true);
    swallowTimer = setTimeout(stopSwallowing, 500);
};

const clampToRack = ({ x, y }: Point): Point => {
    const rect = root.value!.getBoundingClientRect();
    return { x: Math.min(Math.max(x, rect.left), rect.right), y: Math.min(Math.max(y, rect.top), rect.bottom) };
};

const startHold = () => {
    if (!press) return;
    press.timer = null;
    // Finger ist schon unterwegs: ein langsames Wischen, kein Halten
    if (Math.hypot(press.at.x - press.start.x, press.at.y - press.start.y) > TAP_SLIP) return cancelPress();
    const field = getGeometry();
    if (!field || !props.isTarget || props.game.pick.value) return;
    geometry.value = field;
    if (isAirball(press.start, field)) {
        airballAt.value = press.at;
        vibrate('airball');
        return;
    }
    // Der Becher unter dem Finger beim Aufsetzen gilt, bis der Finger weiterzieht (siehe dragContact)
    const cup = cupAt(press.start, field, CUP_REACH);
    holdContact.value = cup === null ? tableContact(clampToRack(press.at), field) : rimContact(press.at, cup, field);
    vibrate(cup === null ? 'table' : 'edge');
};

const onPointerDown = (event: PointerEvent) => {
    if (!props.isTarget || props.readonly || event.button !== 0) return;
    if ((event.target as HTMLElement | null)?.closest('.KnechtControls, .kn-pick')) return;
    // Pro-Modus: erst den Werfer antippen (die Karten leuchten)
    if (props.game.needsPlayer.value) { cancelPress(); props.game.askForPlayer(); vibrate('edge'); return; }
    // Zweiter Finger, waehrend der erste liegt: zaehlt nicht
    if (press && !event.isPrimary) return;
    cancelPress();
    const point = { x: event.clientX, y: event.clientY };
    press = { pointerId: event.pointerId, start: point, at: point, time: Date.now(), timer: !props.game.pick.value ? setTimeout(startHold, HOLD_MS) : null };
    try { root.value?.setPointerCapture(event.pointerId); } catch { /* egal */ }
};

const onPointerMove = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    press.at = { x: event.clientX, y: event.clientY };
    const contact = holdContact.value;
    if ((!contact && !airballAt.value) || !geometry.value) return;
    // Hinter den Tisch gezogen: Airball, solange der Finger dort bleibt
    if (isAirball(press.at, geometry.value)) {
        if (!airballAt.value) vibrate('airball');
        airballAt.value = press.at;
        holdContact.value = null;
        return;
    }
    airballAt.value = null;
    const next = dragContact(clampToRack(press.at), geometry.value, contact ?? tableContact(clampToRack(press.at), geometry.value));
    // Einrasten und Loesen spuert man
    if (!contact || next.kind !== contact.kind || (next.kind === 'rim' && contact.kind === 'rim' && next.cup !== contact.cup)) vibrate(next.kind === 'rim' ? 'edge' : 'table');
    holdContact.value = next;
};

const onPointerUp = (event: PointerEvent) => {
    if (event.button === 0 && !(event.target as HTMLElement | null)?.closest('.KnechtControls, .kn-pick')) swallowNextClick();
    if (!press || event.pointerId !== press.pointerId) return;
    const { start, time } = press;
    const contact = holdContact.value;
    const airball = airballAt.value;
    const slip = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    cancelPress();
    if (airball) {
        const field = getGeometry();
        if (field) enterAirball(field, airball, time);
    } else if (contact) props.game.placeBall(contact, time);
    else if (slip <= TAP_SLIP) enterTap(start, time);
};

const onPointerCancel = (event: PointerEvent) => { if (event.pointerId === press?.pointerId) cancelPress(); };

// Klick ohne Finger oder Maus (Tastatur, Bedienungshilfen): keine Stelle, nur das Ziel
const onClick = (target: number | 'airball' | null) => {
    if (!props.isTarget || props.readonly) return;
    if (props.game.needsPlayer.value) return props.game.askForPlayer();
    const field = getGeometry();
    if (!field) return;
    if (props.game.pick.value) { if (typeof target === 'number') enterCup(target, field); }
    else if (target === 'airball') enterAirball(field);
    else if (target !== null && props.game.hittableCups.value.has(target)) enterCup(target, field);
    else enterTable(field);
};

// Lange druecken oeffnet sonst das Kontextmenue des Browsers
const onContextMenu = (event: Event) => { if (props.isTarget) event.preventDefault(); };

// ─── Ball auf dem Feld ───
const path = computed(() => {
    const placed = props.game.pendingBall.value?.path ?? [];
    return holdContact.value ? addContact(placed, holdContact.value) : placed;
});
const showPath = computed(() => props.isTarget && !props.readonly && !!path.value.length && !!geometry.value && !props.game.pendingHolds.value.has('overlay'));

// Anderer Werfer oder anderes Team, waehrend der Finger liegt: das Halten gehoert nicht mehr zu diesem Wurf
watch(() => [props.isTarget, props.game.selectedPlayer.value, props.game.pick.value], cancelPress);
watch(() => props.game.pendingBall.value, refreshGeometry, { flush: 'post' });

// ─── Landestelle des Nullwurfs ───
// Synchron: der Tisch liegt dann noch so da wie beim Wurf (danach ist oft das andere Team dran)
const FLASH_MS = 900;      // so lang wie die Animation kn-landed
let flashTimer: ReturnType<typeof setTimeout> | null = null;
const flash = shallowRef<{ id: number; style: Record<string, string> } | null>(null);
watch(() => props.game.missFlash.value, miss => {
    if (!miss || props.readonly || miss.rackTeam !== props.teamIndex) return;
    if (flashTimer) clearTimeout(flashTimer);
    flash.value = null;
    const field = getGeometry();
    if (!field) return;
    const { x, y } = contactPoint({ kind: 'table', spot: miss.spot }, field);
    const size = `${field.radius * 2 * BALL_TO_CUP}px`;
    flash.value = { id: miss.id, style: { left: `${x}px`, top: `${y}px`, width: size, height: size } };
    // Eigener Timer: das Ende der Animation meldet der Browser nicht immer (Seite im Hintergrund)
    flashTimer = setTimeout(() => { flash.value = null; }, FLASH_MS);
}, { flush: 'sync' });

let observer: ResizeObserver | null = null;
onMounted(() => {
    refreshGeometry();
    window.addEventListener('resize', refreshGeometry);
    if (typeof ResizeObserver === 'undefined' || !root.value) return;
    observer = new ResizeObserver(refreshGeometry);
    observer.observe(root.value);
});
onBeforeUnmount(() => {
    cancelPress();
    if (flashTimer) clearTimeout(flashTimer);
    stopSwallowing();
    window.removeEventListener('resize', refreshGeometry);
    observer?.disconnect();
});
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

/* Halten, ohne dass der Browser scrollt, markiert oder ein Menue oeffnet */
.kn-rack--target:not(.kn-rack--readonly){
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
}

.kn-rack--target{
    cursor: pointer;
    background: var(--bp-surface);
}
.kn-table{
    display: flex;
    flex: 1 1 0;
    flex-direction: inherit;
    align-items: stretch;
    min-width: 0;
    min-height: 0;
}
.kn-rack--target .kn-table{
    margin: 0 8px 8px;
    border-radius: 6px;
    background: var(--bp-fill-strong);
    box-shadow: inset 0 0 0 2px var(--bp-border-strong);
}
.kn-rack--target.kn-rack--down .kn-table{ margin: 8px 8px 0; }
/* Hochkant: hoechstens so hoch wie breit, der Rest der Hoehe gehoert dem Airball-Bereich */
.kn-rack--target.kn-rack--up .kn-table,
.kn-rack--target.kn-rack--down .kn-table{ flex: 0 1 min(100cqw - 16px, 100cqh - 66px); }
.kn-rack--target.kn-rack--left .kn-table{ margin: 8px 8px 8px 0; }
.kn-rack--target.kn-rack--right .kn-table{ margin: 8px 0 8px 8px; }
/* Nur zuschauen: ohne Airball-Bereich und Hinweis fuellt der Tisch die ganze Flaeche, die Becher stehen mittig */
.KnechtRack.kn-rack--readonly.kn-rack--target .kn-table{ flex: 1 1 0; margin: 8px; }
.KnechtRack.kn-rack--readonly.kn-rack--target .kn-pyramid{ justify-content: center; padding: 0; }
.kn-rack--readonly{
    pointer-events: none;
}
.kn-rack--waiting{
    background: var(--bp-fill-soft);
    filter: grayscale(.85);
    opacity: .5;
    pointer-events: none;
}

/* Pro-Modus, noch kein Werfer angetippt: Becher blass, aber in ihrer Farbe. Hier laesst sich gerade nichts eintragen */
.kn-pyramid,
.kn-zone{ transition: opacity .2s ease, background .15s ease; }
.kn-rack--locked .kn-pyramid{ opacity: .32; }
.kn-rack--locked .kn-zone{ opacity: .45; }
.kn-rack--locked{ cursor: default; }
.kn-rack--locked .kn-cup{ cursor: default; transform: none; }
.kn-rack--locked .kn-zone-label-miss .pi{ color: #F5A524; font-size: 17px; }
.kn-rack--locked .kn-zone-label-miss{ color: var(--bp-text-strong); }

.kn-player-warning{
    position: absolute;
    left: 50%;
    top: 50%;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 18px;
    border-radius: 999px;
    background: #F5A524;
    color: #1F2328;
    font-size: 17px;
    font-weight: 800;
    white-space: nowrap;
    box-shadow: 0 6px 20px rgba(0, 0, 0, .35);
    transform: translate(-50%, -50%);
    pointer-events: none;
    animation: kn-player-warning .35s ease-out;
}
@keyframes kn-player-warning{
    0%{ transform: translate(-50%, -50%) scale(.8); opacity: 0; }
    60%{ transform: translate(-50%, -50%) scale(1.08); opacity: 1; }
}

/* ─── Zonen ─── */
.kn-zone{
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1 0 46px;
    margin: 6px 24px 6px;
    border: 2px dashed var(--bp-border-strong);
    border-radius: 999px;
    background: transparent;
}
.kn-zone:active{
    background: rgba(97, 195, 217, .18);
}
/* Gehaltener Ball schwebt darueber: loslassen traegt ihn hier ein */
.kn-zone.kn-zone--aimed{
    border: 3px solid #F5A524;
    background: rgba(245, 165, 36, .22);
}
.kn-zone--aimed .kn-zone-label{ color: var(--bp-text-strong); }
/* Vom Tisch: deutlich anders als Airball, damit man den Wechsel sieht */
.kn-zone--off-table{
    border-color: #F5A524;
    background: rgba(245, 165, 36, .16);
}
.kn-zone--off-table .kn-zone-label{ color: var(--bp-text-strong); }
.kn-rack--left .kn-zone,
.kn-rack--right .kn-zone{
    flex: 0 0 11%;
    margin: 24px 8px;
    border-radius: 24px;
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
    /* Hochkant: Tischfeld (siehe .kn-table) ohne die Zeile fuer Hinweis oder Knopf und den Abstand zur Hinterkante, das
       Dreieck ist 3,7 Becher hoch. 19 % der Breite lassen seitlich Tisch frei. */
    --kn-cup: min(19cqw, max(9cqh, (min(100cqw - 16px, 100cqh - 66px) - 70px) / 3.7));
    display: flex;
    flex-direction: column-reverse;
    align-items: center;
    justify-content: center;
    flex: 1;
    min-height: 0;
    min-width: 0;
}
.kn-rack--down .kn-pyramid{ flex-direction: column; }
/* Becher stehen an der Hinterkante, der freie Tisch liegt davor */
.kn-rack--target.kn-rack--up .kn-pyramid,
.kn-rack--target.kn-rack--down .kn-pyramid{ justify-content: flex-end; padding: 10px 0; }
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
    /* Fast Rand an Rand, die Reihen liegen versetzt ineinander (CUP_STEP und ROW_STEP in knechtQuadrants.ts) */
    gap: calc(var(--kn-cup) * .03);
    margin: calc(var(--kn-cup) * -.054) 0;
}
.kn-rack--left .kn-row,
.kn-rack--right .kn-row{ margin: 0 calc(var(--kn-cup) * -.054); }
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
    bottom: -4%;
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
/* Hochkant teilen sich Hinweis, "Ball zurueck?" und Re-Rack eine Zeile: mehr Platz fuer die Becher, und nichts verrutscht */
.kn-rack--target.kn-rack--up .kn-front,
.kn-rack--target.kn-rack--down .kn-front{
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    flex-basis: 56px;
    padding: 4px 10px 8px;
}
.kn-rack--target.kn-rack--up .kn-front > *,
.kn-rack--target.kn-rack--down .kn-front > *{ grid-area: 1 / 1; }
.kn-rack--up .kn-front:has(.kn-control-rerack, .kn-catch-slot > *) .kn-zone-label-miss,
.kn-rack--down .kn-front:has(.kn-control-rerack, .kn-catch-slot > *) .kn-zone-label-miss{ visibility: hidden; }
/* Schiri: hier steht nur der Hinweis (Nullwurf / Bouncer-Schritte), die Knoepfe liegen beim werfenden Team */
.kn-rack--left .kn-front,
.kn-rack--right .kn-front{
    width: 20cqw;
    padding: 10px 6px;
}
/* Wartender Tisch: keine Eingabe, das Dreieck steht mittig */
.kn-rack--waiting.kn-rack--left .kn-front,
.kn-rack--waiting.kn-rack--right .kn-front{ display: none; }
.kn-zone-label-miss{
    /* Immer zwei Zeilen: die Becher verschieben sich nicht, wenn der Hinweis wechselt */
    min-height: 30px;
    line-height: 1.4;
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

/* ─── Landestelle des Nullwurfs (Bildschirmkoordinaten, ueber dem Knecht) ─── */
.kn-landed{
    position: fixed;
    z-index: 1040;
    transform: translate(-50%, -50%);
    border: 2px solid #1F2328;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #FFFFFF 0%, #FFF7E6 55%, #E4D9C0 100%);
    box-shadow: 0 2px 6px rgba(0, 0, 0, .3);
    pointer-events: none;
    animation: kn-landed .9s ease-out forwards !important;
}
.kn-landed--held{ animation: none !important; }
@keyframes kn-landed{
    0%, 65%{ opacity: 1; }
    100%{ opacity: 0; }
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
