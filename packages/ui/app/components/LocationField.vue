<script setup lang="ts">
import { findPlace, type LocationInput, type Place } from "@bipo/shared";

// Ort des Spiels: wird ermittelt und steht als Zeile da, "Ändern" klappt die Auswahl auf.
// detect: beim Oeffnen gleich den Standort ermitteln (neue Spiele)
const props = defineProps<{ detect?: boolean }>();
const location = defineModel<LocationInput | null>({ required: true });

const MIN_QUERY = 3;
const SEARCH_DELAY_MS = 400;
const SETTLE_MS = 3000;
// Im Haus ist GPS ungenau: so viele Meter darf ein bekannter Ort hoechstens zusaetzlich entfernt sein
const MAX_TOLERANCE = 100;

const api = useApi();
const places = shallowRef<Place[]>([]);
const placesRequest = import.meta.client
  ? unwrap(api.places.get())
      .then((all) => {
        places.value = all.filter(({ isFixed }) => isFixed);
      })
      .catch(() => {})
  : undefined;
const toLocation = ({ name, address, lat, lng }: Place): LocationInput => ({
  name,
  address,
  lat,
  lng,
  approx: false,
});
// Der Server ordnet Spiele im Umkreis dem bekannten Ort zu, hier steht deshalb schon dessen Name
const known = computed(() =>
  location.value && !location.value.approx
    ? findPlace(location.value, places.value)
    : undefined,
);

const isOpen = ref(false);
const query = ref("");
const toggle = () => {
  isOpen.value = !isOpen.value;
  query.value = "";
};

// ─── Standort ermitteln ───
const isDetecting = ref(false);
const problem = ref("");
const position = shallowRef<Position>();
let pending = Promise.resolve();
// Zaehlt jede Wahl: Eine spaete Antwort ueberschreibt nichts, was inzwischen von Hand gewaehlt wurde
let choice = 0;
const find = (getLocation: () => Promise<LocationInput | null>) => {
  const current = ++choice;
  isOpen.value = false;
  isDetecting.value = true;
  problem.value = "";
  pending = getLocation()
    .catch((error: unknown) => {
      if (current === choice)
        problem.value =
          error instanceof Error && error.message.startsWith("Standort")
            ? error.message
            : "Standort nicht gefunden";
      return undefined;
    })
    .then((found) => {
      if (current !== choice) return;
      isDetecting.value = false;
      if (found) location.value = found;
      else problem.value ||= "Standort nicht gefunden";
    });
};
// Bekannter Ort in der Naehe, sonst nur der Ortsteil
const detectNow = () =>
  find(async () => {
    const [found] = await Promise.all([getCurrentPosition(), placesRequest]);
    position.value = found;
    const place = findPlace(
      found,
      places.value,
      Math.min(found.accuracy, MAX_TOLERANCE),
    );
    return place ? toLocation(place) : getApproxLocation(found.lat, found.lng);
  });
const useExact = () =>
  find(() => getExactLocation(position.value!.lat, position.value!.lng));
onMounted(() => {
  if (props.detect && !location.value) detectNow();
});
// Vor dem Speichern: Laeuft die Ermittlung noch, kurz darauf warten
defineExpose({
  settle: () =>
    Promise.race([
      pending,
      new Promise<void>((resolve) => setTimeout(resolve, SETTLE_MS)),
    ]),
});

const title = computed(
  () =>
    known.value?.name ??
    location.value?.name ??
    (isDetecting.value ? "Standort wird ermittelt …" : "Kein Ort"),
);
const subtitle = computed(() => {
  if (!location.value)
    return isDetecting.value ? "" : problem.value || "Wo wurde gespielt?";
  if (location.value.approx)
    return [location.value.address, "nur ungefähr"].filter(Boolean).join(" · ");
  return (known.value ?? location.value).address ?? "";
});

// ─── Auswahl ───
const choose = (value: LocationInput | null) => {
  choice++;
  isDetecting.value = false;
  isOpen.value = false;
  problem.value = "";
  location.value = value;
};
const rename = (name: string) => {
  if (location.value && name.trim())
    location.value = { ...location.value, name: name.trim() };
};

// ─── Suche ───
const isSearching = ref(false);
const hasSearchFailed = ref(false);
const found = shallowRef<LocationInput[]>([]);
const needle = computed(() => query.value.trim());
const isQuery = computed(() => needle.value.length >= MIN_QUERY);
// Bekannte Orte findet man auch ueber ihren Namen
const results = computed(() => [
  ...places.value
    .filter(({ name }) =>
      name.toLowerCase().includes(needle.value.toLowerCase()),
    )
    .map(toLocation),
  ...found.value,
]);
watch(needle, (text, _, onCleanup) => {
  found.value = [];
  hasSearchFailed.value = false;
  isSearching.value = isQuery.value;
  if (!isQuery.value) return;
  const controller = new AbortController();
  const timer = setTimeout(async () => {
    const answer = await searchLocations(text, controller.signal).catch(
      () => null,
    );
    if (controller.signal.aborted) return;
    isSearching.value = false;
    hasSearchFailed.value = !answer;
    found.value = answer ?? [];
  }, SEARCH_DELAY_MS);
  onCleanup(() => {
    clearTimeout(timer);
    controller.abort();
  });
});
onBeforeUnmount(() => {
  choice++;
});
</script>

<template>
  <div class="LocationField">
    <div class="row">
      <span class="icon"
        ><i
          class="pi"
          :class="isDetecting ? 'pi-spin pi-spinner' : 'pi-map-marker'"
      /></span>
      <div class="text" aria-live="polite">
        <div class="name" :class="{ 'is-empty': !location }">{{ title }}</div>
        <div v-if="subtitle" class="subtitle">{{ subtitle }}</div>
      </div>
      <button
        type="button"
        class="change"
        :aria-expanded="isOpen"
        @click="toggle"
      >
        {{ isOpen ? "Fertig" : location ? "Ändern" : "Wählen" }}
      </button>
    </div>

    <div v-if="isOpen" class="panel">
      <SearchField
        v-model="query"
        placeholder="Kneipe oder Adresse suchen …"
        @keydown.enter.prevent
      />
      <template v-if="isQuery">
        <button
          v-for="result in results"
          :key="`${result.name}|${result.address}`"
          type="button"
          class="option"
          @click="choose(result)"
        >
          <i class="pi pi-map-marker" /><span
            ><b>{{ result.name }}</b
            ><small v-if="result.address">{{ result.address }}</small></span
          >
        </button>
        <p v-if="!results.length || hasSearchFailed" class="hint">
          {{
            isSearching
              ? "Suche …"
              : hasSearchFailed
                ? "Suche gerade nicht erreichbar"
                : "Nichts gefunden"
          }}
        </p>
      </template>
      <template v-else>
        <!-- Bekannte Orte behalten ihren Namen -->
        <label v-if="location && !location.approx && !known" class="rename"
          ><span>Name</span
          ><input
            :value="location.name"
            type="text"
            maxlength="60"
            autocomplete="off"
            @change="rename(($event.target as HTMLInputElement).value)"
        /></label>
        <button
          v-if="position && location?.approx"
          type="button"
          class="option"
          @click="useExact"
        >
          <i class="pi pi-home" /><span
            ><b>Genaue Adresse verwenden</b
            ><small>Für alle auf der Karte sichtbar</small></span
          >
        </button>
        <button
          type="button"
          class="option"
          :disabled="isDetecting"
          @click="detectNow"
        >
          <i class="pi pi-compass" /><span
            ><b>Aktueller Standort</b
            ><small
              >Bekannter Ort in der Nähe, sonst nur der Ortsteil</small
            ></span
          >
        </button>
        <button
          v-for="place in places"
          :key="place.id"
          type="button"
          class="option"
          @click="choose(toLocation(place))"
        >
          <i class="pi pi-star" /><span
            ><b>{{ place.name }}</b
            ><small>{{ place.address }}</small></span
          >
        </button>
        <button
          v-if="location"
          type="button"
          class="option"
          @click="choose(null)"
        >
          <i class="pi pi-times" /><span><b>Ohne Ort speichern</b></span>
        </button>
      </template>
      <a
        class="credit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener"
        >Adressen © OpenStreetMap</a
      >
    </div>
  </div>
</template>

<style scoped>
.LocationField {
  padding: 10px 12px;
  border: 1px solid var(--bp-border);
  border-radius: 16px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
}
.row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--bp-primary-weak);
  color: var(--main-color);
}
.text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.name {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.25;
}
.is-empty {
  color: var(--bp-text-muted);
}
.subtitle {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.change {
  flex-shrink: 0;
  min-height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: var(--bp-fill);
  color: var(--bp-text-strong);
  font-size: 13px;
  font-weight: 700;
}
.panel {
  display: flex;
  flex-direction: column;
  margin-top: 10px;
}
.rename {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  padding: 0 4px;
  border-bottom: 1px solid var(--bp-border);
  color: var(--bp-text-muted);
  font-size: 13px;
}
.rename input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: none;
  color: var(--bp-text-strong);
  font-size: 16px; /* iOS zoomt beim Fokus sonst in die Seite */
}
.option {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  padding: 6px 4px;
  border: 0;
  border-bottom: 1px solid var(--bp-border);
  background: none;
  color: inherit;
  text-align: left;
}
.option:hover:not(:disabled) {
  background: var(--bp-fill-soft);
}
.option:disabled {
  opacity: 0.5;
}
.option .pi {
  width: 18px;
  color: var(--bp-text-subtle);
  text-align: center;
}
.option span {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  font-size: 14px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.option small {
  color: var(--bp-text-muted);
  font-size: 12px;
}
.hint {
  padding: 14px 4px;
  color: var(--bp-text-muted);
  font-size: 14px;
}
.credit {
  margin-top: 8px;
  color: var(--bp-text-muted);
  font-size: 11px;
  text-decoration: none;
}
</style>
