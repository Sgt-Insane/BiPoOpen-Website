<script setup lang="ts">
import {
  MISS_QUADRANTS,
  QUADRANT_LABELS,
  type PlayerProfile,
} from "@bipo/shared";

// Alle Spiele, die mit dem BiPo Knecht gezaehlt wurden
const props = defineProps<{ throws: NonNullable<PlayerProfile["throws"]> }>();
const accuracy = computed(() => getAccuracy(props.throws));

// ─── Wo man trifft, aus Sicht des Werfers ───
const CUP_ROWS = [[7, 8, 9, 10], [4, 5, 6], [2, 3], [1]];
const MODES = [
  { value: "hits", label: "Treffer" },
  { value: "edges", label: "Kanten" },
] as const;
const mode = ref<"hits" | "edges">("hits");
const hasEdges = computed(() => props.throws.cupEdges.some(Boolean));
const cups = computed(() =>
  mode.value === "hits" ? props.throws.cupHits : props.throws.cupEdges,
);
const maxCount = computed(() => Math.max(...cups.value));
// Farbe von blass (selten) bis kraeftig (am haeufigsten)
const getCupStyle = (cup: number) => {
  const share = cups.value[cup - 1]! / (maxCount.value || 1);
  return {
    "--heat": `${Math.round(12 + share * 88)}%`,
    color: share > 0.55 ? "white" : "var(--bp-text-strong)",
  };
};
const topCups = computed(() =>
  cups.value
    .flatMap((count, index) => (count === maxCount.value ? index + 1 : []))
    .join(", "),
);
// ─── Wohin Fehlwuerfe gehen: kurz/lang und links/rechts um die Mitte der Becher, die gerade standen ───
const missTotal = computed(() =>
  Object.values(props.throws.missFields).reduce((sum, count) => sum + count, 0),
);
const missFields = computed(() => {
  const max = Math.max(1, ...Object.values(props.throws.missFields));
  return MISS_QUADRANTS.map((quadrant) => {
    const count = props.throws.missFields[quadrant];
    return {
      quadrant,
      label: QUADRANT_LABELS[quadrant],
      title: `${QUADRANT_LABELS[quadrant]}: ${count} von ${missTotal.value} Nullwürfen`,
      share: Math.round((count / (missTotal.value || 1)) * 100),
      style: {
        "--heat": `${Math.round(12 + (count / max) * 88)}%`,
        color: count / max > 0.55 ? "white" : "var(--bp-text-strong)",
      },
    };
  });
});
const airballSides = computed(() => {
  const { links, rechts } = props.throws.airballSides;
  return links || rechts ? `${links} / ${rechts}` : null;
});
const frontShare = computed(() => {
  const getSum = (counts: number[]) =>
    counts.reduce((sum, count) => sum + count, 0);
  return Math.round(
    (getSum(cups.value.slice(0, 3)) / (getSum(cups.value) || 1)) * 100,
  );
});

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

      <div v-if="throws.cupHits.some(Boolean)" class="heat">
        <div class="heat-head">
          <h3>Wo du triffst</h3>
          <div
            v-if="hasEdges"
            class="modes"
            role="radiogroup"
            aria-label="Anzeige"
          >
            <button
              v-for="{ value, label } in MODES"
              :key="value"
              type="button"
              role="radio"
              :aria-checked="mode === value"
              @click="mode = value"
            >
              {{ label }}
            </button>
          </div>
        </div>
        <div class="heat-body">
          <div class="rack">
            <div v-for="row in CUP_ROWS" :key="row.length" class="cups">
              <div
                v-for="cup in row"
                :key="cup"
                class="cup"
                :style="getCupStyle(cup)"
                :aria-label="`Becher ${cup}: ${cups[cup - 1]}`"
              >
                <small>{{ cup }}</small><b>{{ cups[cup - 1] }}</b>
              </div>
            </div>
            <span class="thrower">▲ du wirfst von hier</span>
          </div>
          <div class="facts">
            <div>
              <b>Becher {{ topCups }}</b
              ><span>{{
                mode === "hits" ? "Lieblingsbecher" : "meiste Kanten"
              }}</span>
            </div>
            <div>
              <b>{{ frontShare }} %</b
              ><span
                >{{ mode === "hits" ? "Treffer" : "Kanten" }} in den vorderen
                3</span
              >
            </div>
          </div>
        </div>
      </div>

      <div v-if="missTotal || airballSides" class="heat">
        <div class="heat-head"><h3>Wohin du verfehlst</h3></div>
        <div class="heat-body">
          <div v-if="missTotal" class="rack">
            <div class="fields">
              <div
                v-for="{ quadrant, label, title, share, style } in missFields"
                :key="quadrant"
                :style="style"
                :title="title"
              >
                <b>{{ share }} %</b><span>{{ label }}</span>
              </div>
            </div>
            <span class="thrower">▲ du wirfst von hier</span>
          </div>
          <div class="facts">
            <div v-if="missTotal">
              <b>{{ missTotal }}</b><span
                >{{ missTotal === 1 ? "Nullwurf" : "Nullwürfe" }} mit
                Stelle</span
              >
            </div>
            <div v-if="airballSides">
              <b>{{ airballSides }}</b><span>Airballs links / rechts</span>
            </div>
          </div>
        </div>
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
.heat {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--bp-border);
}
.heat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
h3 {
  margin: 0;
  color: var(--bp-text-strong);
  font-size: 14px;
  font-weight: 700;
}
.modes {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--bp-fill);
}
.modes button {
  padding: 4px 10px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--bp-text-muted);
  font-size: 12px;
  font-weight: 700;
}
.modes [aria-checked="true"] {
  background: var(--bp-surface);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
  color: var(--bp-text-strong);
}
.heat-body {
  display: flex;
  align-items: center;
  gap: 16px;
}
.rack {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.cups {
  display: flex;
  gap: 4px;
}
.cup {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1.5px solid color-mix(in srgb, var(--main-color) 35%, transparent);
  border-radius: 50%;
  background: color-mix(
    in srgb,
    var(--main-color) var(--heat),
    var(--bp-surface)
  );
  line-height: 1;
}
.cup small {
  font-size: 9px;
  opacity: 0.7;
}
.cup b {
  font-size: 13px;
  font-weight: 800;
}
.fields {
  display: grid;
  grid-template-columns: 84px 84px;
  gap: 4px;
}
.fields div {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 56px;
  border: 1.5px solid color-mix(in srgb, var(--main-color) 35%, transparent);
  border-radius: 10px;
  background: color-mix(
    in srgb,
    var(--main-color) var(--heat),
    var(--bp-surface)
  );
  line-height: 1.2;
}
.fields b {
  font-size: 15px;
}
.fields span {
  font-size: 11px;
}
.thrower {
  margin-top: 2px;
  color: var(--bp-text-muted);
  font-size: 10px;
}
.facts {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.facts b,
.facts span {
  display: block;
}
.facts b {
  color: var(--bp-text-strong);
  font-size: 16px;
}
.facts span {
  color: var(--bp-text-muted);
  font-size: 12px;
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
  .cup {
    width: 34px;
    height: 34px;
  }
}
</style>
