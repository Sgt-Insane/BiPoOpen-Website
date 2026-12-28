<script setup lang="ts">
const { slides } = useWrapped();
const league = computed(() => slides.value.league!);
const champion = computed(() => league.value.final.winner);
const FINAL_FOUR = 4;
const tableFit = createFitTextGroup();
</script>

<template>
  <span class="wr-kick wr-a1 sl-kick">BIPO LEAGUE {{ league.season }}</span>
  <h2 class="wr-big wr-a1 sl-title">{{ champion.name }}<br />ist Meister.</h2>

  <div class="sl-table wr-a2">
    <span class="wr-label sl-table-title">TABELLE NACH DER HAUPTRUNDE</span>
    <div class="sl-row sl-row--head">
      <span class="sl-place">#</span><span class="sl-team">TEAM</span
      ><span class="sl-num">SP</span><span class="sl-num">S</span
      ><span class="sl-diff">+/-</span>
    </div>
    <template v-for="(row, rowIndex) in league.table" :key="row.name">
      <div v-if="rowIndex === FINAL_FOUR" class="sl-cut">
        <span></span>FINAL 4<span></span>
      </div>
      <div
        class="sl-row"
        :class="{
          'sl-row--champion': row.name === champion.name,
          'sl-row--seed': rowIndex < FINAL_FOUR,
        }"
      >
        <b class="sl-place">{{ row.place }}</b>
        <WrappedAvatar :name="row.name" :image-id="row.logoId" :size="24" />
        <span v-fit-text="tableFit" class="sl-team">{{ row.name }}</span>
        <span class="sl-num sl-muted">{{ row.games }}</span>
        <span class="sl-num sl-muted">{{ row.wins }}</span>
        <b class="sl-diff">{{
          row.difference > 0 ? `+${row.difference}` : row.difference
        }}</b>
      </div>
    </template>
  </div>

  <div class="sl-final-four wr-a3">
    <span class="wr-label">FINAL 4</span>
    <div class="sl-bracket">
      <div class="sl-column">
        <WrappedSeries
          v-for="(semi, semiIndex) in league.semis"
          :key="semiIndex"
          :series="semi"
        />
      </div>
      <svg
        width="18"
        height="120"
        viewBox="0 0 18 120"
        class="sl-lines"
        aria-hidden="true"
      >
        <path
          d="M0 29 H9 V91 H0 M9 60 H18"
          stroke="rgba(126,214,234,0.7)"
          stroke-width="1.5"
          fill="none"
        />
      </svg>
      <div class="sl-column sl-column--final">
        <span class="sl-final-label">FINALE</span>
        <WrappedSeries :series="league.final" is-final />
      </div>
    </div>
  </div>

  <div class="wr-tile wr-a4 sl-champion">
    <WrappedAvatar
      :name="champion.name"
      :image-id="champion.logoId"
      :size="46"
    />
    <span class="sl-champion-text">
      <span class="wr-kick" style="font-size: 10.5px; opacity: 0.85"
        >MEISTER {{ league.season }}</span
      >
      <b v-fit-text>{{ champion.name }}</b>
      <span
        >Platz {{ league.championPlace }} der Tabelle und {{ champion.wins }}:{{
          league.final.loser.wins
        }}
        im Finale</span
      >
    </span>
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path
        d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M9 20h6"
      />
    </svg>
  </div>
</template>

<style scoped>
.sl-kick {
  margin-top: 18px;
  color: #7ed6ea;
}
.sl-title {
  margin: 10px 0 14px;
  font-size: 38px;
}
.sl-table {
  display: flex;
  flex-direction: column;
  padding: 10px 0 6px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.06);
  -webkit-mask-image: linear-gradient(
    180deg,
    #000 72%,
    rgba(0, 0, 0, 0.25) 100%
  );
  mask-image: linear-gradient(180deg, #000 72%, rgba(0, 0, 0, 0.25) 100%);
}
.sl-table-title {
  padding: 0 10px 6px;
}
.sl-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 10px;
  border-radius: 10px;
  font-size: 13.5px;
}
.sl-row--head {
  height: auto;
  padding-bottom: 4px;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 1px;
  opacity: 0.6;
}
.sl-row--champion {
  background: rgba(126, 214, 234, 0.16);
}
.sl-place {
  width: 16px;
}
.sl-team {
  flex: 1;
  min-width: 0;
  font-weight: 500;
  white-space: nowrap;
}
.sl-row--seed .sl-team {
  font-weight: 800;
}
.sl-row--head .sl-team {
  font-weight: 800;
}
.sl-num {
  width: 22px;
  text-align: right;
}
.sl-diff {
  width: 34px;
  text-align: right;
}
.sl-muted {
  opacity: 0.75;
}
.sl-cut {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 3px 0;
  color: #7ed6ea;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;

  span {
    flex: 1;
    height: 1.5px;
    background: rgba(126, 214, 234, 0.5);
  }
}
.sl-final-four {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 14px;
}
.sl-bracket {
  position: relative;
  display: flex;
  align-items: center;
  gap: 18px;
}
.sl-lines {
  position: absolute;
  top: 0;
  left: 50%;
  margin-left: -9px;
}
.sl-column {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.sl-column--final {
  gap: 4px;
}
.sl-final-label {
  color: #7ed6ea;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
}
.sl-champion {
  flex-direction: row;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  padding: 12px 14px;
  background: linear-gradient(135deg, #7ed6ea, #2ba3b8);
  color: #0c3a47;
}
.sl-champion-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;

  b {
    font-size: 21px;
    white-space: nowrap;
  }
  span:last-child {
    font-size: 12.5px;
    opacity: 0.85;
  }
}
</style>
