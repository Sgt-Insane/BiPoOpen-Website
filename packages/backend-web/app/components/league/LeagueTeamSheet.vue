<script setup lang="ts">
import { getMediaUrl, type Game } from '@bipo/shared';

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{ data: CompetitionData; teamId?: string }>();
const emit = defineEmits<{ changed: [] }>();

const team = computed(() => props.data.detail.teams.find(({ id }) => id === props.teamId));
const seasonGames = computed(() => getSeasonGames(props.data.games));
const table = computed(() => getLeagueTable(props.data.detail, seasonGames.value).filter(({ withdrawn }) => !withdrawn));
// "1. Liga · Platz 6 von 12", Platz erst ab dem ersten Spiel
const subtitle = computed(() => {
    const row = table.value.find(({ teamId }) => teamId === props.teamId);
    return [`${props.data.detail.competition.division}. Liga`, row?.games ? `Platz ${row.place} von ${table.value.length}` : ''].filter(Boolean).join(' · ');
});

type Leg = { game: Game; own: number; enemy: number };
const LEG_LABELS = ['Hinrunde', 'Rückrunde'];
const opponents = computed(() => table.value.filter(({ teamId }) => teamId !== props.teamId).map(({ teamId, place }) => {
    const legs = seasonGames.value.flatMap((game): Leg[] => {
        const own = game.sides.find(side => side.team?.id === props.teamId);
        const enemy = game.sides.find(side => side.team?.id === teamId);
        return own && enemy ? [{ game, own: own.score, enemy: enemy.score }] : [];
    });
    return { place, team: props.data.detail.teams.find(({ id }) => id === teamId)!, legs: [legs[0], legs[1]] };
}));
const playedPerLeg = computed(() => [0, 1].map(leg => opponents.value.filter(({ legs }) => legs[leg]).length));

const openId = ref<string>();
const isLogoOpen = ref(false);
watch(() => props.teamId, () => { openId.value = undefined; });
watch(visible, () => { isLogoOpen.value = false; });
// Escape schliesst erst nur das grosse Logo
const onKeydown = (event: KeyboardEvent) => {
    if (!isLogoOpen.value || event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    isLogoOpen.value = false;
};
onMounted(() => document.addEventListener('keydown', onKeydown, true));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown, true));
</script>

<template>
    <BottomSheet v-model:visible="visible">
        <template #header>
            <div v-if="team" class="head">
                <!-- pointerdown.stop: sonst startet der Kopf das Ziehen des Fensters -->
                <component :is="team.logoId ? 'button' : 'span'" :type="team.logoId ? 'button' : undefined" class="logo" :aria-label="team.logoId ? `Logo von ${team.name} groß anzeigen` : undefined" @pointerdown.stop @click="isLogoOpen = !!team.logoId">
                    <PlayerAvatar isTeam :name="team.name" :imageId="team.logoId" />
                </component>
                <div>
                    <h2 class="title">{{ team.name }}</h2>
                    <p class="bp-subtitle">{{ subtitle }}</p>
                </div>
            </div>
        </template>

        <template v-if="team">
            <div class="progress-text">
                <span><b>{{ playedPerLeg[0]! + playedPerLeg[1]! }} von {{ opponents.length * 2 }}</b> Spielen gespielt</span>
                <span>Hin {{ playedPerLeg[0] }}/{{ opponents.length }} · Rück {{ playedPerLeg[1] }}/{{ opponents.length }}</span>
            </div>
            <div class="progress">
                <span v-for="(played, leg) in playedPerLeg" :key="leg"><span :style="{ width: `${played / (opponents.length || 1) * 100}%` }" /></span>
            </div>

            <div class="row row--head"><span class="opponent">Gegner</span><span v-for="label in LEG_LABELS" :key="label" class="leg">{{ label }}</span></div>
            <template v-for="{ team: opponent, place, legs } in opponents" :key="opponent.id">
                <button type="button" class="row" :aria-expanded="openId === opponent.id" @click="openId = openId === opponent.id ? undefined : opponent.id">
                    <span class="opponent">
                        <span class="place">{{ place }}</span>
                        <PlayerAvatar isTeam :name="opponent.name" :imageId="opponent.logoId" />
                        <span v-fit-text class="name">{{ opponent.name }}</span>
                    </span>
                    <span v-for="(leg, index) in legs" :key="index" class="leg result" :class="leg ? (leg.own > leg.enemy ? 'is-win' : 'is-loss') : 'is-open'">{{ leg ? `${formatScore(leg.own)}:${formatScore(leg.enemy)}` : 'offen' }}</span>
                </button>
                <div v-if="openId === opponent.id" class="games">
                    <div v-for="(leg, index) in legs" :key="index">
                        <p class="bp-help">{{ LEG_LABELS[index] }}{{ leg ? '' : ' · noch offen' }}</p>
                        <GameCard v-if="leg" :game="leg.game" @changed="emit('changed')" />
                    </div>
                </div>
            </template>
        </template>
    </BottomSheet>

    <!-- Logo gross ueber dem Fenster, Antippen schliesst -->
    <Teleport to="body">
        <Transition name="zoom">
            <div v-if="isLogoOpen && team?.logoId" class="logo-overlay" role="dialog" aria-modal="true" :aria-label="`Logo von ${team.name}`" @click="isLogoOpen = false">
                <img :src="getMediaUrl(team.logoId)" alt="">
                <b>{{ team.name }}</b>
            </div>
        </Transition>
    </Teleport>
</template>

<style scoped>
.head{
    display: flex;
    align-items: center;
    gap: 14px;
}
.logo{
    flex-shrink: 0;
    padding: 0;
    border: 0;
    background: none;
    line-height: 0;
    --avatar-size: 100px;
}
button.logo{
    cursor: zoom-in;
}
.title{
    color: var(--bp-text-strong);
    font-size: 22px;
    font-weight: 800;
    line-height: 1.2;
    overflow-wrap: anywhere;
}

.progress-text{
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 8px;
    font-size: 13px;
}
.progress-text b{
    color: var(--bp-text-strong);
}
.progress{
    display: flex;
    gap: 6px;
    margin-bottom: 18px;
}
.progress > span{
    flex: 1;
    height: 6px;
    overflow: hidden;
    border-radius: 3px;
    background: var(--bp-fill);
}
.progress > span > span{
    display: block;
    height: 100%;
    border-radius: 3px;
    background: #2AA3B8;
}

.row{
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 46px;
    padding: 6px 0;
    border: 0;
    border-bottom: 1px solid var(--bp-border);
    background: none;
    color: inherit;
    text-align: left;
}
.row--head{
    min-height: 0;
    padding: 0 0 8px;
    color: var(--bp-text-muted);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: .04em;
    text-transform: uppercase;
}
.opponent{
    display: flex;
    flex: 1;
    align-items: center;
    gap: 10px;
    min-width: 0;
    --avatar-size: 28px;
}
.place{
    flex: 0 0 18px;
    color: var(--bp-text-faint);
    font-size: 12px;
    text-align: right;
}
.name{
    overflow: hidden;
    color: var(--bp-text-strong);
    font-size: 14px;
    font-weight: 700;
    white-space: nowrap;
}
.leg{
    flex: 0 0 76px;
    text-align: center;
}
.result{
    height: 32px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 700;
    line-height: 32px;
}
.is-win{
    background: var(--bp-success-weak);
    color: var(--bp-success-strong);
}
.is-loss{
    background: var(--bp-danger-weak);
    color: var(--bp-danger-strong);
}
.is-open{
    border: 1px dashed var(--bp-border-strong);
    color: var(--bp-text-faint);
    font-weight: 600;
    line-height: 30px;
}
.games{
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 8px 0;
    padding: 12px 10px 6px;
    border-radius: 12px;
    background: var(--bp-fill-soft);
}
.games .bp-help{
    margin-bottom: 4px;
}

.logo-overlay{
    position: fixed;
    z-index: 3000;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    padding: 24px 16px;
    background: rgba(0, 0, 0, .8);
    color: white;
    font-size: 20px;
    text-align: center;
    cursor: zoom-out;
}
.logo-overlay img{
    width: min(80vw, 60vh, 420px);
    height: min(80vw, 60vh, 420px);
    object-fit: contain;
}
.zoom-enter-active, .zoom-leave-active{
    transition: opacity .18s ease;
}
.zoom-enter-from, .zoom-leave-to{
    opacity: 0;
}
.zoom-enter-active img{
    animation: pop .38s cubic-bezier(.34, 1.56, .64, 1);
}
@keyframes pop{
    from{ transform: scale(.25); }
}
@media (prefers-reduced-motion: reduce){
    .zoom-enter-active img{
        animation: none;
    }
}
</style>
