<script setup lang="ts">
defineProps<{ slide: HomeSlide }>();
</script>

<template>
  <div class="HomeHeroSlide">
    <div>
      <p class="kicker">{{ slide.kicker }}</p>
      <h2 class="title">{{ slide.title }}</h2>
      <p v-if="slide.subtitle" class="subtitle">{{ slide.subtitle }}</p>
    </div>

    <HomeCountdown
      v-if="slide.kind === 'countdown'"
      :starts-at="slide.startsAt"
      class="body"
    />
    <ol v-else-if="slide.kind === 'league'" class="body box table">
      <li v-for="team in slide.teams" :key="team.name">
        <b class="place">{{ team.place }}</b>
        <PlayerAvatar is-team :name="team.name" :image-id="team.logoId" />
        <span v-fit-text class="team">{{ team.name }}</span>
        <span class="record"
          >{{ team.wins }}–{{ team.losses }} ·
          {{ formatDelta(team.difference) }}</span
        >
      </li>
    </ol>
    <div v-else-if="slide.kind === 'cup'" class="body">
      <div v-if="!slide.cup.winnerName" class="progress">
        <div
          :style="{ width: `${(slide.cup.decided / slide.cup.total) * 100}%` }"
        />
      </div>
      <div v-if="slide.cup.lastGame" class="box last-game">
        <p class="label">Zuletzt</p>
        <span
          v-for="(name, index) in slide.cup.lastGame.names"
          :key="index"
          :class="{
            'is-winner':
              slide.cup.lastGame.scores[index]! >
              slide.cup.lastGame.scores[1 - index]!,
          }"
          :style="{ order: index * 2 }"
          >{{ name }}</span
        >
        <span class="score">{{
          slide.cup.lastGame.scores.map(formatScore).join(" : ")
        }}</span>
      </div>
    </div>
    <div
      v-else-if="slide.kind === 'month' && slide.players.length"
      class="body"
    >
      <p class="label">Beste Siegquote · ab 4 Spielen</p>
      <div class="players">
        <NuxtLink
          v-for="{ player, games, wins } in slide.players"
          :key="player.id"
          :to="getPlayerPath(player)"
          class="box player"
          draggable="false"
        >
          <b>{{ Math.round((wins / games) * 100) }} %</b
          ><span v-fit-text class="name">{{ player.name }}</span
          ><span class="games">{{ games }} Spiele</span>
        </NuxtLink>
      </div>
    </div>
    <div v-else-if="slide.kind === 'miles'" class="body">
      <div class="progress miles-progress">
        <div
          :style="{
            width: `${(slide.miles.done / (slide.miles.done + slide.miles.open)) * 100}%`,
          }"
        />
      </div>
      <p class="subtitle miles-text">
        {{ slide.miles.done }} von
        {{ slide.miles.done + slide.miles.open }} gelaufen
      </p>
      <div class="miles">
        <NuxtLink
          v-if="slide.miles.top"
          :to="getPlayerPath(slide.miles.top.player)"
          class="box mile"
          draggable="false"
        >
          <span class="label">Größte Schuld</span
          ><b v-fit-text>{{ slide.miles.top.player.name }}</b
          ><span
            >{{
              formatCount(slide.miles.top.count, "Meile", "Meilen")
            }}
            offen</span
          >
        </NuxtLink>
        <NuxtLink
          v-if="slide.miles.lastRun"
          :to="getPlayerPath(slide.miles.lastRun.player)"
          class="box mile"
          draggable="false"
        >
          <span class="label">Zuletzt gelaufen</span
          ><b v-fit-text>{{ slide.miles.lastRun.player.name }}</b
          ><span
            >am {{ formatShortDate(slide.miles.lastRun.completedAt) }}</span
          >
        </NuxtLink>
      </div>
    </div>
    <div
      v-else-if="slide.kind === 'tournament' && slide.others.length"
      class="others"
    >
      <span v-for="(name, index) in slide.others" :key="name" class="box"
        ><b>{{ index + 2 }}.</b> {{ name }}</span
      >
    </div>

    <NuxtLink :to="slide.link.to" class="link" draggable="false"
      >{{ slide.link.label }}<i class="pi pi-angle-right"
    /></NuxtLink>
  </div>
</template>

<style scoped>
.HomeHeroSlide {
  --glass: rgba(20, 22, 26, 0.45);
  --glass-border: rgba(255, 255, 255, 0.14);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  color: white;
}
.kicker {
  margin-bottom: 4px;
  color: #ffc2c8;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.title {
  overflow-wrap: anywhere;
  font-size: 32px;
  font-weight: 800;
  line-height: 1.1;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.25);
}
.subtitle {
  margin-top: 6px;
  color: rgba(255, 255, 255, 0.85);
  font-size: 15px;
}
.body {
  width: 100%;
  max-width: 480px;
}
.box {
  border: 1px solid var(--glass-border);
  border-radius: 12px;
  background: var(--glass);
}
.label {
  margin-bottom: 4px;
  color: rgba(255, 255, 255, 0.75);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.table {
  margin: 0;
  padding: 0;
  list-style: none;
}
.table li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  font-size: 14px;
  --avatar-size: 22px;
}
.table li + li {
  border-top: 1px solid var(--glass-border);
}
.place {
  width: 14px;
}
.team {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}
.record {
  color: rgba(255, 255, 255, 0.85);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.progress {
  height: 6px;
  margin-bottom: 12px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.25);
}
.progress div {
  height: 100%;
  border-radius: 999px;
  background: white;
}
.last-game {
  display: flex;
  flex-wrap: wrap;
  column-gap: 6px;
  padding: 10px 12px;
  font-size: 14px;
  line-height: 1.35;
}
.last-game .label {
  order: -1;
  width: 100%;
  margin-bottom: 2px;
}
.score {
  order: 1;
}
.is-winner {
  font-weight: 800;
}
.players {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.player {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
  padding: 10px 6px;
  color: white;
  text-decoration: none;
  transition: background 0.2s;
}
.player:hover {
  background: rgba(255, 255, 255, 0.22);
}
.player b {
  font-size: 20px;
  line-height: 1.2;
}
.name {
  max-width: 100%;
  overflow: hidden;
  font-size: 12px;
  white-space: nowrap;
}
.games {
  color: rgba(255, 255, 255, 0.75);
  font-size: 11px;
}
.miles-progress {
  margin-bottom: 0;
}
.miles-text {
  margin-bottom: 12px;
  font-size: 13px;
}
.miles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.mile {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 10px 12px;
  color: white;
  font-size: 13px;
  line-height: 1.35;
  text-decoration: none;
  transition: background 0.2s;
}
.mile:hover {
  background: rgba(255, 255, 255, 0.22);
}
.mile b {
  overflow: hidden;
  font-size: 15px;
  white-space: nowrap;
}
.others {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
}
.others .box {
  padding: 6px 12px;
  border-radius: 18px;
}
.link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 9px 14px 9px 16px;
  border-radius: 999px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 800;
  text-decoration: none;
  transition: opacity 0.2s;
}
.link:hover {
  opacity: 0.9;
}
.link .pi {
  font-size: 13px;
}
@media (width <= 900px) {
  .HomeHeroSlide {
    gap: 12px;
  }
  .title {
    font-size: 26px;
  }
  .subtitle {
    font-size: 14px;
  }
}
</style>
