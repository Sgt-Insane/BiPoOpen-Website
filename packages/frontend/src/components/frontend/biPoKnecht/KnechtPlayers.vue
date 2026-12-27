<template>
    <div
        ref="root"
        class="KnechtPlayers"
        :class="{ 'kn-players--active': isActive, 'kn-players--rotated': rotated, 'kn-players--compact': compact }"
        :style="{ '--kn-team-color': getTeamColor(game.match, teamIndex) }"
        @click="startNextTurn"
    >
        <div class="kn-players-header">
            <Avatar v-if="team.logo" :name="teamName" :avatarImage="team.logo" shape="square" class="kn-team-logo" />
            <span class="kn-team-name" v-fit-text>{{ teamName }}</span>
            <span v-if="isActive" class="kn-turn-badge"><template v-if="turnBadge === 'Nachwurf'"><GlossaryWord term="gentleman">Nachwurf</GlossaryWord> · noch {{ nachwurfThrows }} {{ nachwurfThrows === 1 ? 'Wurf' : 'Würfe' }}</template><template v-else>{{ turnBadge }}</template></span>
            <!-- Der letzte Ball des anderen Teams liegt noch auf dem Feld: nicht warten, antippen und weiter -->
            <button v-if="canStartTurn" type="button" class="kn-next-pill">▶&#xFE0E; {{ ownPhone ? 'Zug abgeben' : 'Schon dran · tippen' }}</button>
            <!-- Airballs bis zum naechsten Shot -->
            <span v-if="airballsTowardsShot > 0" class="kn-shot-pill" v-hint="`${airballsTowardsShot} von 3 Airballs bis zum Shot`">🥃 {{ airballsTowardsShot }}/3</span>
            <!-- Serie auch sichtbar, wenn das Team gerade nicht wirft (Liste eingeklappt) -->
            <span v-for="hot in hotPlayers" :key="hot.playerIndex" class="kn-fire-pill" :class="`kn-fire-pill--${hot.fire}`" v-hint="`${hot.name}: ${hot.fire === 'on-fire' ? 'On Fire' : 'Heaten Up'}`">
                <KnechtIcon :name="hot.fire === 'on-fire' ? 'onfire' : 'heating'" />
                <span>{{ hot.name }}</span>
            </span>
            <span class="kn-team-score">{{ formatPoints(teamPoints) }} <small><GlossaryWord term="getroffen">getroffen</GlossaryWord></small></span>
        </div>

        <div class="kn-player-list" :class="{ 'kn-player-list--single': team.players.length === 1, 'kn-player-list--readonly': readonly }">
            <button
                v-for="(player, playerIndex) in team.players"
                :key="playerIndex"
                type="button"
                class="kn-player"
                :class="getPlayerClass(playerIndex)"
                :disabled="!canTake(playerIndex) && !canStartTurn"
                @pointerdown="pressedAt = Date.now()"
                @click="choosePlayer(playerIndex)"
            >
                <Avatar :name="player.name" :avatarImage="team.players.length === 1 ? team.logo : undefined" class="kn-player-avatar" />
                <span class="kn-player-text">
                    <span class="kn-player-name" v-fit-text>
                        {{ player.name }}
                        <span v-if="getFire(playerIndex) === 'on-fire'" class="kn-fire" v-hint="'On Fire'"><KnechtIcon name="onfire" /><KnechtIcon name="onfire" /></span>
                        <span v-else-if="getFire(playerIndex) === 'heating-up'" class="kn-fire" v-hint="'Heaten Up'"><KnechtIcon name="heating" /></span>
                    </span>
                    <!-- Offene Wuerfe in Wurfreihenfolge, der naechste ist hervorgehoben -->
                    <span v-if="openThrows[playerIndex].length" class="kn-open-throws" role="img" :aria-label="getOpenLabel(playerIndex)" v-hint="getOpenLabel(playerIndex)">
                        <span
                            v-for="(entry, index) in openThrows[playerIndex]"
                            :key="index"
                            class="kn-open-throw"
                            :class="[`kn-open-throw--${entry.kind}`, { 'kn-open-throw--next': index === 0 && isNext(playerIndex) }]"
                        ><KnechtIcon :name="entry.kind" /><template v-if="entry.count > 1">×{{ entry.count }}</template></span>
                    </span>
                    <span class="kn-player-stats" :class="{ 'kn-player-stats--extra': openThrows[playerIndex].length }" v-fit-text>{{ getPlayerLine(playerIndex) }}</span>
                </span>
                <!-- Antippen = Ball in der Hand: die Uhr laeuft bis zum Wurf -->
                <KnechtBallClock v-if="getBall(playerIndex)" :game="game" :ball="getBall(playerIndex)!" />
                <i v-else-if="canTake(playerIndex)" class="pi pi-stopwatch kn-player-start" aria-hidden="true"></i>
            </button>
        </div>
        <!-- Nutzertest: Neulinge merken nicht, dass man die Namen antippen kann. Hinweis, bis es einmal jemand gemacht hat. -->
        <div v-if="showThrowerHint" class="kn-thrower-hint">Wer den Ball in der Hand hat: Namen antippen, die Zeit läuft bis zum Wurf.</div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Avatar from '@/components/shared/Avatar.vue';
import GlossaryWord from '@/components/shared/GlossaryWord.vue';
import KnechtBallClock from './KnechtBallClock.vue';
import KnechtIcon from './KnechtIcon.vue';
import { countAirballs, getBallNumber, getFinalPlayerPoints, getFireState, getNachwurfThrowsLeft, getPlayerOpenThrows, getTeamPoints, type OpenThrow } from './knechtEngine';
import { getTeamColor, formatPoints, getTeam, getTeamName } from './KnechtUtilFunctions';
import type { BiPoKnechtGame } from './useBiPoKnecht';

const props = defineProps<{
    game: BiPoKnechtGame;
    teamIndex: number;
    rotated?: boolean;
    compact?: boolean;
    ownPhone?: boolean;     // mehrere Handys: das andere Team hat ein eigenes
    readonly?: boolean;     // nur zuschauen (Live-Seite)
}>();

const state = computed(() => props.game.state.value);
const team = computed(() => getTeam(props.game.match, props.teamIndex));
const teamName = computed(() => getTeamName(props.game.match, props.teamIndex));
const isActive = computed(() => props.game.isStarted.value && state.value.status === 'playing' && state.value.activeTeamIndex === props.teamIndex);
const teamPoints = computed(() => getTeamPoints(state.value)[props.teamIndex]);
const playerPoints = computed(() => getFinalPlayerPoints(state.value)[props.teamIndex]);

const nachwurfThrows = computed(() => getNachwurfThrowsLeft(state.value));
const turnBadge = computed(() => {
    // On-Fire-Lauf: genau ein Spieler wirft, nach einem Fang der Faenger
    const { fireRun, current } = state.value.round;
    if (fireRun) return fireRun.open ? `On Fire · ${team.value.players[fireRun.player]?.name}` : `Trickshot · ${team.value.players[current?.lockedPlayer ?? 0]?.name}`;
    if (state.value.nachwurfTeamIndex === props.teamIndex) return 'Nachwurf';
    // Letzter Becher getroffen, der Zug laeuft noch: der naechste Ball darf nur noch in diesen Becher (beide drin = Sofortsieg)
    if (state.value.decider?.teamIndex === props.teamIndex) return 'Letzter Becher · 2. Ball auch rein = Sofortsieg';
    if (state.value.round.ballsBack) return `Balls Back · Ball ${getBallNumber(state.value)}/2`;
    return `Am Zug · Ball ${getBallNumber(state.value)}/2`;
});

// ─── Hinweis zum Antippen ───
// Bleibt auf diesem Geraet, bis jemand einmal einen Spieler angetippt hat oder ein Spiel zu Ende ist.
const HINT_KEY = 'knechtThrowerHintSeen';
const readHintSeen = () => { try { return localStorage.getItem(HINT_KEY) === '1'; } catch { return false; } };
const hintSeen = ref(readHintSeen());
const markHintSeen = () => {
    hintSeen.value = true;
    try { localStorage.setItem(HINT_KEY, '1'); } catch { /* privater Modus: Hinweis kommt beim naechsten Mal wieder */ }
};
const showThrowerHint = computed(() => !props.readonly && !hintSeen.value && isActive.value);
watch(() => props.game.isOver.value, over => { if (over && !props.readonly) markHintSeen(); });

const choosePlayer = (playerIndex: number) => {
    markHintSeen();
    // Der letzte Ball des anderen Teams liegt noch da: ein Tipp beendet dessen Zug und startet gleich die Uhr
    if (canStartTurn.value) props.game.settlePending();
    props.game.takeBall(playerIndex, pressedAt ?? undefined);
    pressedAt = null;
};
// Der letzte Ball des Zugs liegt noch auf dem Feld, das andere Team will schon werfen: sein Feld antippen, der Ball ist weg
const canStartTurn = computed(() => !props.readonly && !isActive.value && props.game.pendingEndsTurn.value);
// Allein im Team ist klar, wer jetzt den Ball hat
const startNextTurn = () => {
    if (!canStartTurn.value) return;
    props.game.settlePending();
    if (team.value.players.length === 1) props.game.takeBall(0);
};
// Zeitpunkt, an dem der Finger die Karte beruehrt (Tastatur: keiner)
let pressedAt: number | null = null;

// Auch fuer den Mitspieler, der noch nicht dran ist, seinen Ball aber schon in der Hand hat
const canTake = (playerIndex: number) => !props.readonly && isActive.value && props.game.canTakeBall(playerIndex);
const getBall = (playerIndex: number) => isActive.value ? props.game.heldBalls.value.find(ball => ball.player === playerIndex) : undefined;

const getFire = (playerIndex: number) => getFireState(state.value, props.teamIndex, playerIndex) ?? 'normal';

// ─── Offene Wuerfe ───
const OPEN_LABELS: Record<OpenThrow, string> = { trickshot: 'Trickshot', ballsback: 'Balls Back', onfire: 'On Fire', nachwurf: 'Nachwurf' };
// Gleiche Wuerfe hintereinander als ein Symbol mit Anzahl, sonst reicht der Platz auf dem Handy nicht
const openThrows = computed(() => team.value.players.map((_, playerIndex) => {
    const list: { kind: OpenThrow; count: number }[] = [];
    if (!isActive.value) return list;
    getPlayerOpenThrows(state.value, props.teamIndex, playerIndex).forEach(kind => {
        const last = list.at(-1);
        if (last?.kind === kind) last.count++;
        else list.push({ kind, count: 1 });
    });
    return list;
}));
const isNext = (playerIndex: number) => props.game.allowedThrowers.value.includes(playerIndex);
const getOpenLabel = (playerIndex: number) => `Offene Würfe: ${openThrows.value[playerIndex].map(({ kind, count }) => count > 1 ? `${count}× ${OPEN_LABELS[kind]}` : OPEN_LABELS[kind]).join(', dann ')}`;

const airballsTowardsShot = computed(() => countAirballs(state.value.turns, props.teamIndex) % 3);

const hotPlayers = computed(() => team.value.players
    .map((player, playerIndex) => ({ playerIndex, name: player.name, fire: getFire(playerIndex) }))
    .filter(entry => entry.fire !== 'normal'));

// Zuschauer: solange beide werfen koennten, ist noch nicht bekannt, wer wirft
const isThrower = (playerIndex: number) => isActive.value && props.game.selectedPlayer.value === playerIndex
    && (!props.readonly || props.game.allowedThrowers.value.length === 1);

// Pro-Modus: auf das gesperrte Feld getippt, die waehlbaren Karten blinken zweimal kraeftig auf
const root = ref<HTMLElement | null>(null);
watch(() => props.game.playerAsked.value, () => {
    root.value?.querySelectorAll<HTMLElement>('.kn-player--needed').forEach(card => card.animate?.([
        { transform: 'scale(1)', background: '#F5A524', boxShadow: '0 0 0 4px #F5A524' },
        { transform: 'scale(1.05)', boxShadow: '0 0 0 12px rgba(245, 165, 36, .55)' },
        { transform: 'scale(1)', boxShadow: '0 0 0 2px #F5A524' },
    ], { duration: 380, iterations: 2, easing: 'ease-out' }));
}, { flush: 'post' });

const getPlayerClass = (playerIndex: number) => {
    const allowed = props.game.allowedThrowers.value.includes(playerIndex);
    return {
        'kn-player--selected': isThrower(playerIndex),
        // Pro-Modus: hier muss erst jemand angetippt werden
        'kn-player--needed': props.game.needsPlayer.value && canTake(playerIndex) && !getBall(playerIndex),
        'kn-player--done': isActive.value && props.game.playersDone.value.includes(playerIndex) && !openThrows.value[playerIndex].length,
        'kn-player--locked': isActive.value && !allowed && !canTake(playerIndex) && !openThrows.value[playerIndex].length,
        // Noch nicht dran, hat aber noch Wuerfe offen
        'kn-player--waiting': isActive.value && !allowed && !canTake(playerIndex) && openThrows.value[playerIndex].length > 0,
        'kn-player--heating-up': getFire(playerIndex) === 'heating-up',
        'kn-player--on-fire': getFire(playerIndex) === 'on-fire',
    };
};

const getPlayerLine = (playerIndex: number) => {
    const points = formatPoints(playerPoints.value[playerIndex] ?? 0);
    const streak = state.value.streaks[props.teamIndex][playerIndex] ?? 0;
    const parts = [`${points} getroffen`];
    if (streak > 0) parts.push(`Serie ${streak}`);
    if (isActive.value && props.game.playersDone.value.includes(playerIndex)) parts.push(openThrows.value[playerIndex].length ? 'wirft gleich noch' : 'hat geworfen');
    // Nur einer darf (z.B. der Mitspieler hat schon geworfen, On Fire): sagen, sonst wirkt der andere wie blockiert
    else if (isThrower(playerIndex)) parts.push(!props.readonly && team.value.players.length > 1 && props.game.allowedThrowers.value.length === 1 ? `nur ${team.value.players[playerIndex].name} wirft` : 'wirft');
    return parts.join(' · ');
};
</script>

<style scoped>
.KnechtPlayers{
    display: flex;
    flex-direction: column;
    gap: 6px;
    container-type: inline-size;
    padding: 8px 10px 10px;
    background: var(--bp-surface);
    transition: opacity .25s ease, filter .25s ease;
}
.kn-players--rotated{ transform: rotate(180deg); }
.KnechtPlayers:not(.kn-players--active) .kn-players-header > :not(.kn-fire-pill):not(.kn-shot-pill):not(.kn-next-pill),
.KnechtPlayers:not(.kn-players--active) .kn-player-list{
    opacity: .5;
    filter: grayscale(.8);
}

/* Heaten Up / On Fire: auch beim wartenden Team gut sichtbar */
.kn-next-pill{
    flex-shrink: 0;
    margin: -3px 0;
    padding: 4px 10px;
    border: none;
    border-radius: 999px;
    background: var(--kn-team-color);
    color: white;
    font: inherit;
    font-size: 12px;
    font-weight: 800;
    white-space: nowrap;
    cursor: pointer;
}
.kn-shot-pill{
    padding: 2px 7px;
    border-radius: 999px;
    background: #FFF1D6;
    color: #8A5A00;
    font-size: 10px;
    font-weight: 800;
    white-space: nowrap;
}
.kn-fire-pill{
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    padding: 2px 8px;
    border-radius: 999px;
    color: white;
    font-size: 10px;
    font-weight: 800;
    white-space: nowrap;
}
.kn-fire-pill--heating-up{
    background: #F76B15;
    animation: kn-fire-pulse 1.4s ease-in-out infinite;
}
.kn-fire-pill--on-fire{
    background: linear-gradient(90deg, #E5484D, #F76B15, #F5A524, #F76B15, #E5484D);
    background-size: 200% 100%;
    animation: kn-fire-flow 1.2s linear infinite, kn-fire-pulse 1s ease-in-out infinite;
}
@keyframes kn-fire-pulse{
    0%, 100%{ box-shadow: 0 0 0 0 rgba(247, 107, 21, .55); }
    50%{ box-shadow: 0 0 0 5px rgba(247, 107, 21, 0); }
}
@keyframes kn-fire-flow{
    0%{ background-position: 0 0; }
    100%{ background-position: 200% 0; }
}
.kn-player--heating-up{
    border-color: #F76B15;
    box-shadow: 0 0 0 1px #F76B15, 0 0 12px rgba(247, 107, 21, .35);
}
.kn-player--on-fire{
    border-color: #E5484D;
    animation: kn-player-fire 1s ease-in-out infinite alternate;
}
@keyframes kn-player-fire{
    0%{ box-shadow: 0 0 0 1px #E5484D, 0 0 10px rgba(229, 72, 77, .45); }
    100%{ box-shadow: 0 0 0 2px #F5A524, 0 0 22px rgba(247, 107, 21, .7); }
}
@media (prefers-reduced-motion: reduce){
    .kn-fire-pill, .kn-player--on-fire{ animation: none; }
}

.kn-players-header{
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 22px;
}
.kn-team-logo{
    width: 22px !important;
    height: 22px !important;
    min-width: 22px;
}
.kn-team-name{
    flex: 1;
    min-width: 30%;     /* langer Hinweis daneben (letzter Becher): der bricht um, nicht der Name in einzelne Buchstaben */
    overflow: hidden;
    white-space: nowrap;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: .05em;
    text-transform: uppercase;
    color: var(--kn-team-color);
}
.kn-turn-badge{
    min-width: 0;
    padding: 2px 8px;
    border-radius: 10px;
    background: var(--kn-team-color);
    color: white;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: .04em;
    text-transform: uppercase;
    text-align: center;
}
.kn-team-score{
    font-size: 16px;
    font-weight: 800;
    color: var(--bp-text-strong);
    white-space: nowrap;
}
.kn-team-score small{
    font-size: 10px;
    font-weight: 600;
    color: var(--bp-text-muted);
}

.kn-player-list{
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
    gap: 6px;
}
.kn-player-list--single{
    grid-template-columns: minmax(0, 320px);
    justify-content: center;
}
.kn-player{
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 7px 9px;
    border: 1.5px solid var(--bp-border);
    border-radius: 12px;
    background: var(--bp-surface);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: border-color .2s ease, background .2s ease, opacity .2s ease, box-shadow .2s ease;
}
/* Noch keine Uhr: zeigt, dass Antippen sie startet */
.kn-player-start{
    flex-shrink: 0;
    margin-left: auto;
    font-size: 15px;
    color: var(--bp-text-subtle);
}
/* Pro-Modus: erst antippen, wer wirft */
.kn-player--needed{
    animation: kn-player-needed 1.1s ease-in-out infinite;
}
.kn-player--needed .kn-player-start{ font-size: 22px; color: #F5A524; }
@keyframes kn-player-needed{
    0%, 100%{ box-shadow: 0 0 0 2px #F5A524; }
    50%{ box-shadow: 0 0 0 5px rgba(245, 165, 36, .35); }
}
.kn-player:disabled{
    cursor: default;
}
/* Wer gerade wirft: kraeftig in Teamfarbe, damit man es auch aus der Entfernung am Tisch sieht */
.kn-player--selected{
    border-color: var(--kn-team-color);
    background: color-mix(in srgb, var(--kn-team-color) 16%, var(--bp-surface));
    box-shadow: 0 0 0 2px var(--kn-team-color);
}
.kn-player--selected .kn-player-stats{
    color: var(--kn-team-color);
    font-weight: 700;
}
.kn-thrower-hint{
    font-size: 11px;
    text-align: center;
    color: var(--bp-text-muted);
}
.kn-player--done,
.kn-player--locked{
    opacity: .4;
}
.kn-player--waiting{ background: var(--bp-surface); opacity: .85; }
.kn-open-throws{
    display: flex;
    align-items: center;
    gap: 3px;
    margin-top: 2px;
}
.kn-open-throw{
    display: inline-flex;
    align-items: center;
    padding: 1px 3px;
    border: 1.5px solid currentColor;
    border-radius: 6px;
    color: var(--bp-text-muted);
    font-size: 12px;
    font-weight: 800;
    line-height: 1.25;
}
.kn-open-throw--next{
    border-color: transparent;
    background: var(--kn-open-color, var(--kn-team-color));
    color: white;
}
.kn-open-throw--onfire{ --kn-open-color: #D9480F; }
.kn-open-throw--ballsback{ --kn-open-color: #1F7A99; }
.kn-open-throw--nachwurf{ --kn-open-color: #1F8A70; }
.kn-player-avatar{
    width: 30px !important;
    height: 30px !important;
    min-width: 30px;
    font-size: 11px !important;
}
.kn-player-text{
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.kn-player-name{
    overflow: hidden;
    white-space: nowrap;
    font-size: 14px;
    font-weight: 700;
    color: var(--bp-text-strong);
}
/* inline-flex: Symbole neben dem Namen, sonst stehen sie untereinander und die Karte wird hoeher */
.kn-fire{
    display: inline-flex;
    vertical-align: -.2em;
    font-size: 13px;
    color: #F76B15;
}
.kn-player-stats{
    overflow: hidden;
    white-space: nowrap;
    font-size: 11px;
    color: var(--bp-text-muted);
}

/* Schmal (z.B. werfendes Team auf dem kleinen Tisch im Schiri-Modus): alles in einer flachen Leiste, damit das
   Spielfeld gross bleibt. Kopf in einer Zeile (Teamname, Am Zug, Punkte), Karten nebeneinander ohne Profilbild.
   Heaten Up / On Fire steht dann an der Karte, nicht doppelt im Kopf. Nichts wird uebereinandergeschoben. */
@container (max-width: 420px){
    .KnechtPlayers{ gap: 4px; padding: 5px 8px 6px; }
    .kn-players-header{ gap: 5px; min-height: 18px; }
    .KnechtPlayers:not(.kn-players--compact) .kn-fire-pill{ display: none; }
    .kn-fire-pill{ max-width: 100%; }
    .kn-fire-pill > span{ white-space: normal; overflow-wrap: anywhere; }
    .kn-turn-badge{ padding: 1px 6px; font-size: 9px; letter-spacing: .02em; }
    .kn-team-score{ font-size: 14px; }
    .kn-team-score small{ display: none; }
    .kn-player-list{ gap: 4px; }
    /* Hoch genug, um den Namen am Tisch sicher zu treffen */
    .kn-player{ min-height: 40px; padding: 3px 7px; border-radius: 9px; }
    .kn-player-avatar{ display: none !important; }
    .kn-player-name{ font-size: 13px; }
    /* Eine Flamme reicht (Rahmen und Symbole zeigen es auch), sonst rutscht sie neben der Uhr unter den Namen */
    .kn-fire{ font-size: 1em; }
    .kn-fire .KnechtIcon + .KnechtIcon{ display: none; }
    .kn-player-stats{ font-size: 10px; }
    /* Symbole statt Zahlen: sonst wird die Karte hoeher und das Feld kleiner */
    .kn-player-stats--extra{ display: none; }
    .kn-open-throws{ margin-top: 0; }
    .kn-thrower-hint{ display: none; }
    /* 1 gegen 1 nur zuschauen: der Name steht schon im Kopf. Im Spiel startet die Karte die Uhr */
    .kn-player-list--single.kn-player-list--readonly{ display: none; }
}

/* Kompakt: wartendes Team im Spielermodus */
.kn-players--compact .kn-player-list{ display: none; }
.kn-players--compact{ padding: 6px 10px; }
/* Wartendes Team: die Serie muss man vom anderen Tischende aus sehen */
.kn-players--compact .kn-fire-pill{ padding: 3px 10px; font-size: 13px; }
.kn-players--compact .kn-fire-pill .KnechtIcon{ font-size: 18px; }
</style>
