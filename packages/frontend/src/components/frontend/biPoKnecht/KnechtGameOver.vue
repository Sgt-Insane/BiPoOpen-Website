<template>
    <div class="KnechtGameOver">
        <div class="kn-over-scroll">
            <!-- Kopf: Sieger und Ergebnis -->
            <div class="kn-over-head" :style="{ '--kn-team-color': getTeamColor(match, winner) }">
                <div class="kn-over-trophy">🏆</div>
                <div class="kn-over-winner">{{ getTeamName(match, winner) }} gewinnt!</div>
                <div class="kn-over-score">
                    <span :style="{ color: getTeamColor(match, 0) }">{{ formatPoints(teamPoints[0]) }}</span>
                    <span class="kn-over-colon">:</span>
                    <span :style="{ color: getTeamColor(match, 1) }">{{ formatPoints(teamPoints[1]) }}</span>
                </div>
                <div class="kn-over-teams">{{ getTeamName(match, 0) }} gegen {{ getTeamName(match, 1) }}</div>
                <div class="kn-over-reason">{{ reasonText }}<template v-if="duration"> · {{ duration }}</template></div>
            </div>

            <!-- Der letzte Ball kann noch gefangen worden sein: dann geht das Spiel mit dem Trickshot weiter -->
            <KnechtCatch v-if="catchTeam !== null && step === 'awards' && !lockedText" class="kn-over-catch" :game="game" :team="catchTeam" @catch="$emit('catch', $event)" />

            <!-- Schritt 1: Titel (je Spieler einer, nicht die Auszeichnungen im Profil) -->
            <template v-if="step === 'awards'">
                <div class="kn-over-section-title">Titel</div>
                <!-- Jeder Spieler, der geworfen hat, bekommt einen Titel (das Auffaelligste aus seinem Spiel) -->
                <div class="kn-awards">
                    <div v-if="!awardEntries.length" class="kn-award-none">Diesmal keine Titel – nächstes Spiel!</div>
                    <div v-for="{ award, index } in awardEntries" :key="index" class="kn-award" :style="{ '--kn-team-color': getTeamColor(match, stats[index].teamIndex) }">
                        <span class="kn-award-icon">{{ award.icon }}</span>
                        <span class="kn-award-text">
                            <span class="kn-award-title">{{ award.title }}</span>
                            <span class="kn-award-player">{{ stats[index].name }}</span>
                            <span class="kn-award-detail">{{ award.detail }}</span>
                        </span>
                    </div>
                </div>
                <button v-if="isFeatureOn('shareOverlay')" type="button" class="kn-over-share" @click="shareOpen = true">
                    <i class="pi pi-share-alt"></i> Story-Overlay teilen<DevBadge feature="shareOverlay" />
                </button>
            </template>

            <!-- Schritt 2: Zusammenfassung, Verlauf bearbeiten, Schiedsrichter -->
            <template v-else>
                <!-- Schiedsrichter zuerst: wird sonst unter dem langen Spielverlauf leicht uebersehen -->
                <template v-if="refereeUsed">
                    <label class="kn-over-section-title" for="kn-referee">Schiedsrichter</label>
                    <input id="kn-referee" v-model="referee" class="kn-referee" type="text" maxlength="40" placeholder="Name (optional)" autocomplete="off" />
                </template>

                <template v-if="throwTimes">
                    <div class="kn-over-section-title">Haltezeit <span class="kn-over-section-hint">Ball in der Hand bis zum Wurf</span></div>
                    <div class="kn-over-times">
                        <div v-for="entry in throwTimes.players" :key="`${entry.teamIndex}-${entry.playerIndex}`" class="kn-over-time" :style="{ '--kn-team-color': getTeamColor(match, entry.teamIndex) }">
                            <span>{{ getPlayerName(match, entry.teamIndex, entry.playerIndex) }}</span>
                            <span class="kn-over-time-value">
                                <strong>{{ entry.average === null ? '–' : `Ø ${formatSeconds(entry.average)}` }}</strong>
                                <small>{{ entry.count }} gemessen<template v-if="entry.estimated"> · {{ entry.estimated }} geschätzt</template></small>
                            </span>
                        </div>
                    </div>
                </template>

                <div class="kn-over-section-title">Punktestand</div>
                <KnechtScoreboard :match="match" :state="game.state.value" />

                <div class="kn-over-section-title">
                    Spielverlauf
                    <span class="kn-over-section-hint">Antippen zum Korrigieren</span>
                </div>
                <KnechtTimeline :match="match" :state="game.state.value" editable @edit="editTurn = $event" />

                <div v-if="isDemoMode" class="kn-over-dev">Demo-Modus: das Spiel erscheint auf der Webseite, wird aber nur lokal im Browser gespeichert.</div>
            </template>
        </div>

        <div class="kn-over-footer">
            <template v-if="step === 'awards'">
                <!-- Mehrere Handys: nur den eigenen letzten Eintrag zuruecknehmen -->
                <button type="button" class="kn-over-button kn-over-button-secondary" :disabled="!undoAllowed" v-hint="'Letzten Wurf rückgängig machen'" @click="game.undo()">
                    <i class="pi pi-undo"></i>
                </button>
                <button type="button" class="kn-over-button kn-over-button-primary" @click="step = 'summary'">
                    Weiter zur Zusammenfassung
                </button>
            </template>
            <template v-else>
                <template v-if="canSave">
                    <button type="button" class="kn-over-button kn-over-button-secondary kn-over-button-rematch" :disabled="saving || !!lockedText" aria-label="Speichern und Revanche" v-hint="'Spiel speichern und mit denselben Teams nochmal spielen'" @click="save(true)">
                        <i class="pi pi-replay"></i> Revanche
                    </button>
                    <button type="button" class="kn-over-button kn-over-button-primary" :disabled="saving || !!lockedText" @click="save(false)">
                        <i v-if="saving || lockedText" class="pi pi-spin pi-spinner"></i>
                        <span v-if="lockedText">{{ lockedText }}</span>
                        <span v-else-if="!saving">{{ saveLabel }}</span>
                    </button>
                </template>
                <div v-else class="kn-over-guest">Das andere Handy (hat das Spiel gestartet) trägt es ein.</div>
            </template>
        </div>

        <KnechtSheet :visible="shareOpen" title="Story-Overlay" subtitle="Durchwischen, dann teilen oder speichern" @update:visible="shareOpen = false">
            <ShareStickerPanel v-if="shareOpen" :match="shareMatch" />
        </KnechtSheet>
        <KnechtSheet :visible="editTurn !== null" title="Eintrag korrigieren" subtitle="Spätere Würfe werden wenn nötig angepasst" @update:visible="editTurn = null">
            <KnechtTurnEditor v-if="editTurn !== null" :game="game" :turnIndex="editTurn" @done="editTurn = null" />
        </KnechtSheet>
    </div>
</template>

<script setup lang="ts">
import DevBadge from '@/components/shared/DevBadge.vue';
import { computed, ref } from 'vue';
import { useToast } from 'primevue/usetoast';
import { isDemoMode } from '@/util/demoGames';
import KnechtCatch from './KnechtCatch.vue';
import KnechtScoreboard from './KnechtScoreboard.vue';
import KnechtTimeline from './KnechtTimeline.vue';
import KnechtSheet from './KnechtSheet.vue';
import KnechtTurnEditor from './KnechtTurnEditor.vue';
import { getTeamPoints } from './knechtEngine';
import { formatSeconds, getThrowTimes } from './knechtThrowTimes';
import {
    getTeamColor, buildKnechtMatch, formatDuration, formatPoints, getAwards, getPlayerStats, getPlayerName, getSaveLabel, getTeamName, saveKnechtGame,
    type KnechtAward,
} from './KnechtUtilFunctions';
import type { BiPoKnechtGame } from './useBiPoKnecht';
import ShareStickerPanel from '@/components/shared/ShareSticker/ShareStickerPanel.vue';
import { isFeatureOn } from '@/util/featureFlags';

const props = withDefaults(defineProps<{
    game: BiPoKnechtGame;
    refereeUsed: boolean;
    canSave?: boolean;
    undoAllowed?: boolean;  // mehrere Handys: letzter Eintrag stammt von diesem Handy
    // Mehrere Handys: Speichern ueber das Live-Spiel, damit nur ein Handy eintraegt
    saveHandler?: (result: Match, rematch: boolean) => Promise<boolean>;
    lockedText?: string;    // anderes Handy traegt gerade ein
    catchTeam?: number | null;      // letzter Ball war ein Nullwurf dieses Teams: "Ball zurueck?"
}>(), { canSave: true, undoAllowed: true, catchTeam: null });
const emit = defineEmits<{ saved: [match: Match, rematch: boolean]; catch: [player: number] }>();

const toast = useToast();
const match = props.game.match;

// Story-Overlay: das fertige Spiel (mit Verlauf und Punkten) als Bild teilen
const shareOpen = ref(false);
const shareMatch = computed(() => buildKnechtMatch(match, props.game.state.value));

const step = ref<'awards' | 'summary'>('awards');
const editTurn = ref<number | null>(null);
const referee = ref('');
const saving = ref(false);
let saved = false;

const state = computed(() => props.game.state.value);
const winner = computed(() => state.value.winnerTeamIndex ?? 0);
const teamPoints = computed(() => getTeamPoints(state.value));
const stats = computed(() => getPlayerStats(match, state.value));
const awardEntries = computed(() => getAwards(stats.value)
    .map((award, index) => ({ award, index }))
    .filter((entry): entry is { award: KnechtAward; index: number } => !!entry.award));
const duration = computed(() => formatDuration(match.time, state.value.turns.at(-1)?.time));
const saveLabel = getSaveLabel(match.time ?? 0);
// Nur gemessene Zeiten (Spieler angetippt) zaehlen in den Schnitt
const throwTimes = computed(() => getThrowTimes(state.value.turns, state.value.markers));

const reasonText = computed(() => {
    const overtime = state.value.overtimeCount ? ` (nach ${state.value.overtimeCount}. Verlängerung)` : '';
    switch (state.value.endReason) {
        case 'doubleLastCup': return `Zwei Bälle im letzten Becher – Sofortsieg${overtime}`;
        case 'nachwurfDouble': return `Im Nachwurf mit zwei Bällen im letzten Becher gewonnen${overtime}`;
        case 'deathcup': return `💀 Deathcup – Sofortsieg${overtime}`;
        default: return state.value.markers.some(marker => marker.kind === 'nachwurf')
            ? `Alle Becher getroffen, Nachwurf verfehlt${overtime}`
            : `Alle Becher getroffen${overtime}`;
    }
});

const save = async (rematch: boolean) => {
    if (saving.value || saved) return;
    saving.value = true;
    const result = buildKnechtMatch(match, state.value, props.refereeUsed ? referee.value : undefined);
    let success = false;
    try {
        success = props.saveHandler ? await props.saveHandler(result, rematch) : await saveKnechtGame(result);
    } catch {
        success = false;
    }
    saving.value = false;

    if (!success) {
        if (props.saveHandler) return;     // Hinweis kommt vom saveHandler
        toast.add({ severity: 'error', summary: 'Spiel nicht gespeichert – bitte nochmal versuchen', life: 4000 });
        return;
    }
    saved = true;
    emit('saved', result, rematch);
};
</script>

<style scoped>
.kn-over-catch{ margin: 8px 0; }
.KnechtGameOver{
    position: fixed;
    inset: 0;
    z-index: 1100;
    display: flex;
    flex-direction: column;
    background: var(--page-gray);
}
.kn-over-scroll{
    flex: 1;
    overflow-y: auto;
    padding: 16px 16px 24px;
}

.kn-over-head{
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 20px 16px;
    border: 1px solid var(--bp-border);
    border-top: 5px solid var(--kn-team-color);
    border-radius: 20px;
    background: var(--bp-surface);
    text-align: center;
}
.kn-over-trophy{
    font-size: 40px;
    line-height: 1.1;
}
.kn-over-winner{
    font-size: 26px;
    font-weight: 800;
    color: var(--main-color);
    line-height: 1.2;
}
.kn-over-score{
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-top: 6px;
    font-size: 44px;
    font-weight: 800;
    line-height: 1;
}
.kn-over-colon{
    color: var(--bp-text-faint);
}
.kn-over-teams{
    font-size: 14px;
    font-weight: 600;
    color: var(--bp-text);
}
.kn-over-reason{
    font-size: 13px;
    color: var(--bp-text-muted);
}

.kn-over-share{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 46px;
    margin-top: 4px;
    border: 1.5px solid var(--bp-border);
    border-radius: 12px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
}
.kn-over-section-title{
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin: 20px 4px 10px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: .06em;
    text-transform: uppercase;
    color: var(--bp-text-secondary);
}
.kn-over-section-hint{
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0;
    text-transform: none;
    color: var(--bp-text-subtle);
}

.kn-awards{
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.kn-award-none{
    padding: 14px;
    border-radius: 16px;
    background: var(--bp-fill-soft);
    color: var(--bp-text-muted);
    font-size: 14px;
    text-align: center;
}
.kn-award{
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px;
    border: 1px solid var(--bp-border);
    border-left: 5px solid var(--kn-team-color);
    border-radius: 16px;
    background: var(--bp-surface);
    animation: kn-award-in .4s ease both;
}
.kn-award:nth-child(2){ animation-delay: .1s; }
.kn-award:nth-child(3){ animation-delay: .2s; }
.kn-award:nth-child(4){ animation-delay: .3s; }
.kn-award-icon{
    font-size: 34px;
}
.kn-award-text{
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.kn-award-title{
    font-size: 17px;
    font-weight: 800;
    color: var(--bp-text-strong);
}
.kn-award-player{
    font-size: 13px;
    font-weight: 700;
    color: var(--kn-team-color);
}
.kn-award-detail{
    font-size: 13px;
    color: var(--bp-text-muted);
}
@keyframes kn-award-in{
    from{ opacity: 0; transform: translateY(12px); }
    to{ opacity: 1; transform: none; }
}

.kn-over-times{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
}
.kn-over-time{
    display: flex;
    justify-content: space-between;
    gap: 6px;
    padding: 8px 10px;
    border-left: 3px solid var(--kn-team-color);
    border-radius: 10px;
    background: var(--bp-surface);
    font-size: 13px;
}
.kn-over-time-value{
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    white-space: nowrap;
}
.kn-over-time-value small{
    font-size: 10px;
    color: var(--bp-text-muted);
}
.kn-referee{
    width: 100%;
    height: 48px;
    padding: 0 14px;
    border: 1px solid var(--bp-border-strong);
    border-radius: 12px;
    background: var(--bp-surface);
    color: var(--bp-text-strong);
    font: inherit;
    font-size: 16px;
    outline: none;
}
.kn-referee:focus{
    border-color: var(--main-color);
}
.kn-over-dev{
    margin-top: 16px;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--bp-gold-weak);
    color: var(--bp-gold);
    font-size: 13px;
}

.kn-over-footer{
    display: flex;
    gap: 8px;
    padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--bp-border);
    background: var(--bp-surface);
}
.kn-over-guest{
    flex: 1;
    align-self: center;
    font-size: 14px;
    font-weight: 600;
    text-align: center;
    color: var(--bp-text-muted);
}
.kn-over-button{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 52px;
    border: none;
    border-radius: 14px;
    font: inherit;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
}
.kn-over-button-primary{
    flex: 1;
    background: var(--main-color);
    color: white;
}
.kn-over-button-secondary{
    width: 52px;
    min-width: 52px;
    border: 1px solid var(--bp-border);
    background: var(--bp-surface);
    color: var(--bp-text);
}
.kn-over-button-rematch{
    width: auto;
    padding: 0 14px;
}
.kn-over-button:disabled{
    opacity: .6;
    cursor: default;
}
</style>
