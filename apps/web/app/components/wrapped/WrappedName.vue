<script setup lang="ts">
const { year, slides, player, choose, next } = useWrapped();
const { isBusy, run } = useAction();

const query = ref('');
const isOpen = ref(false);
const input = useTemplateRef('input');
type YearPlayer = (typeof slides.value)['players'][number];
const selected = ref(slides.value.players.find(({ id }) => id === player.value?.player.id));
const results = computed(() => (query.value.trim() ? rankPlayers(slides.value.players, query.value) : slides.value.players).slice(0, 5));
const getSubline = ({ gameCount, teamName }: YearPlayer) => `${gameCount} ${gameCount === 1 ? 'Spiel' : 'Spiele'} ${year.value}${teamName ? ` · ${teamName}` : ''}`;

const pick = (picked?: YearPlayer) => {
    if (!picked) return;
    selected.value = picked;
    query.value = '';
    isOpen.value = false;
};
const change = async () => {
    selected.value = undefined;
    await nextTick();
    input.value?.focus();
};
const start = async () => { if (await run(() => choose(selected.value!.slug))) next(); };
</script>

<template>
    <span class="wr-kick wr-a1 sn-kick">JETZT GEHT'S UM DICH</span>
    <h2 class="wr-big wr-a1 sn-title">Wer bist<br>du am Tisch?</h2>
    <p class="wr-a2 sn-text">Such dich, so wie du bei den Spielen stehst.</p>

    <!-- Ausgewaehlt: klar als Karte mit Haken -->
    <div v-if="selected" class="sn-selected wr-a2">
        <WrappedAvatar :name="selected.name" :image-id="selected.imageId" :size="48" />
        <span class="sn-player-text">
            <b v-fit-text class="sn-player-name">{{ selected.name }}</b>
            <span class="sn-player-sub">{{ getSubline(selected) }}</span>
        </span>
        <span class="sn-check" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <button type="button" class="sn-change" @click="change">Ändern</button>
    </div>

    <!-- Suche: Antippen oeffnet die Liste, Tippen filtert -->
    <div v-else class="sn-search wr-a2">
        <label class="sn-field" :class="{ 'sn-field--open': isOpen }">
            <span class="sr-only">Spieler suchen</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9AA0A8" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input
                ref="input"
                v-model="query"
                type="text"
                autocomplete="off"
                enterkeyhint="search"
                placeholder="Spieler suchen"
                role="combobox"
                :aria-expanded="isOpen"
                aria-controls="sn-results"
                @focus="isOpen = true"
                @input="isOpen = true"
                @blur="isOpen = false"
                @keydown.enter.prevent="pick(results[0])"
            >
        </label>
        <ul v-if="isOpen" id="sn-results" class="sn-results" role="listbox">
            <li v-for="result in results" :key="result.id" role="option" :aria-selected="false">
                <button type="button" class="sn-result" @pointerdown.prevent @click="pick(result)">
                    <WrappedAvatar :name="result.name" :image-id="result.imageId" :size="36" />
                    <span class="sn-player-text">
                        <span class="sn-result-name">{{ result.name }}</span>
                        <span class="sn-player-sub">{{ getSubline(result) }}</span>
                    </span>
                </button>
            </li>
            <li v-if="!results.length" class="sn-empty">Kein Spieler mit Spielen {{ year }} gefunden.</li>
        </ul>
    </div>

    <div style="flex: 1"></div>
    <button type="button" class="wr-btn wr-a4 sn-start" :disabled="!selected || isBusy" @click="start">Mein Wrapped starten</button>
</template>

<style scoped>
.sn-kick{
    margin-top: 18px;
    color: #C93848;
}
.sn-title{
    margin: 10px 0 8px;
    color: #1F2328;
    font-size: 40px;
}
.sn-text{
    margin: 0 0 20px;
    color: #5F6670;
    font-size: 15px;
}
.sn-search{
    position: relative;
    z-index: 6;
}
.sn-field{
    display: flex;
    align-items: center;
    gap: 10px;
    height: 56px;
    padding: 0 16px;
    border: 2px solid #DCDFE4;
    border-radius: 16px;
    background: #FFFFFF;
    transition: border-color .15s ease;

    input{
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        color: #1F2328;
        font: inherit;
        font-size: 18px;
        font-weight: 700;
        user-select: text;
        -webkit-user-select: text;
    }
    input::placeholder{
        color: #9AA0A8;
        font-weight: 500;
    }
}
.sn-field--open, .sn-field:focus-within{
    border-color: #EA5160;
}
.sr-only{
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
}
.sn-results{
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    left: 0;
    margin: 0;
    padding: 6px;
    overflow: hidden;
    border-radius: 16px;
    background: #FFFFFF;
    box-shadow: 0 12px 32px rgba(16, 24, 40, .16);
    list-style: none;
}
.sn-result{
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 8px 10px;
    border: none;
    border-radius: 12px;
    background: transparent;
    color: #1F2328;
    font: inherit;
    text-align: left;
    cursor: pointer;
}
.sn-result:hover, .sn-result:focus-visible{
    outline: none;
    background: #F4F5F7;
}
.sn-result-name{
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
    font-weight: 700;
}
.sn-player-text{
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
}
.sn-player-sub{
    color: #5F6670;
    font-size: 12.5px;
}
.sn-empty{
    padding: 12px 10px;
    color: #5F6670;
    font-size: 14px;
}
.sn-selected{
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 12px 12px 14px;
    border: 2px solid #EA5160;
    border-radius: 16px;
    background: #FFF6F7;
    color: #1F2328;
}
.sn-player-name{
    font-size: 18px;
    white-space: nowrap;
}
.sn-check{
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 13px;
    background: #EA5160;
    color: #FFFFFF;
}
.sn-change{
    flex-shrink: 0;
    min-height: 44px;
    padding: 0 6px;
    border: none;
    background: transparent;
    color: #B42236;
    font: inherit;
    font-size: 14px;
    font-weight: 800;
    cursor: pointer;
}
.sn-start{
    background: #EA5160;
    color: #FFFFFF;
}
</style>
