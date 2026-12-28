<script setup lang="ts">
import type { PlayerProfile } from "@bipo/shared";

// Alle Spiele, die mit dem BiPo Knecht gezaehlt wurden
const props = defineProps<{ throws: NonNullable<PlayerProfile["throws"]> }>();
const accuracy = computed(() => getAccuracy(props.throws));

// Nur was vorkam, haeufigste zuerst
const highlights = computed(() => {
  const {
    bombs,
    bouncers,
    ballsBacks,
    onFires,
    trickshotHits,
    lastCups,
    deathcups,
    airballs,
    offTables,
    ownCups,
  } = props.throws;
  const entries: [KnechtIconName, number, singular: string, plural?: string][] =
    [
      ["bomb", bombs, "Bombe", "Bomben"],
      ["bouncer", bouncers, "Bouncer"],
      ["ballsback", ballsBacks, "Balls Back"],
      ["onfire", onFires, "On Fire"],
      ["trickshot", trickshotHits, "Trickshot", "Trickshots"],
      ["lastCup", lastCups, "letzter Becher", "letzte Becher"],
      ["deathcup", deathcups, "Deathcup", "Deathcups"],
      ["airball", airballs, "Airball", "Airballs"],
      ["offTable", offTables, "vom Tisch", "vom Tisch"],
      ["owncup", ownCups, "eigener Becher", "eigene Becher"],
    ];
  return entries
    .filter(([, count]) => count)
    .sort(([, a], [, b]) => b - a)
    .map(([icon, count, singular, plural = singular]) => ({
      icon,
      count,
      label: count === 1 ? singular : plural,
    }));
});
</script>

<template>
  <section>
    <div class="bp-section-head">
      <h2>BiPo Knecht</h2>
      <span class="games"
        >{{ formatCount(throws.games, "Spiel", "Spiele") }} gezählt</span
      >
    </div>
    <div class="card bp-card">
      <div class="tiles">
        <div>
          <b>{{ accuracy }} %</b><span>Trefferquote</span>
        </div>
        <div>
          <b>{{ formatDecimal(throws.points / throws.games) }}</b><span
            >Becher pro Spiel</span
          >
        </div>
        <div>
          <b>{{ throws.bestStreak }}</b><span>Treffer in Folge</span>
        </div>
      </div>
      <div class="accuracy">
        <div class="bar"><span :style="{ width: `${accuracy}%` }" /></div>
        <span
          >{{ formatCount(throws.hits, "Treffer", "Treffer") }} ·
          {{ formatCount(throws.throws, "Wurf", "Würfe") }} ·
          {{ throws.wins }} von {{ throws.games }} gewonnen</span
        >
      </div>

      <div v-if="highlights.length" class="highlights">
        <span v-for="{ icon, count, label } in highlights" :key="icon"
          ><KnechtIcon :name="icon" /><b>{{ count }}</b> {{ label }}</span
        >
      </div>
    </div>
  </section>
</template>

<style scoped>
.games {
  color: var(--bp-text-muted);
  font-size: 13px;
}
.card {
  padding: 14px;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.tiles div {
  min-width: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bp-fill-soft);
}
.tiles b,
.tiles span {
  display: block;
}
.tiles b {
  font-size: 17px;
  font-weight: 800;
  line-height: 1.2;
}
.tiles span {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.accuracy {
  margin-top: 14px;
  color: var(--bp-text-muted);
  font-size: 12px;
}
.bar {
  height: 6px;
  margin-bottom: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--bp-primary-weak);
}
.bar span {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--main-color);
}
.highlights {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;
}
.highlights > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border: 1px solid var(--bp-border);
  border-radius: 999px;
  color: var(--bp-text-secondary);
  font-size: 12px;
}
.highlights b {
  color: var(--bp-text-strong);
}
.highlights .KnechtIcon {
  width: 14px;
  height: 14px;
  color: var(--bp-text-muted);
}
@media (width <= 350px) {
  .tiles div {
    padding: 9px 8px;
  }
}
</style>
