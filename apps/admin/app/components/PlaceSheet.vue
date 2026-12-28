<script setup lang="ts">
import {
  SAME_PLACE_METERS,
  type LocationInput,
  type Place,
  type PlaceInput,
} from "@bipo/shared";

// Ohne place: neuer Ort
const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ place?: Place; places: Place[] }>();
const emit = defineEmits<{ changed: [] }>();

const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const name = ref("");
const address = ref("");
const position = ref("");
const radius = ref(SAME_PLACE_METERS);
const isFixed = ref(true);
const query = ref("");
const found = shallowRef<LocationInput[]>();
const intoId = ref("");
watch(
  visible,
  (isVisible) => {
    if (!isVisible) return;
    const { place } = props;
    name.value = place?.name ?? "";
    address.value = place?.address ?? "";
    position.value = place ? `${place.lat}, ${place.lng}` : "";
    radius.value = place?.radius ?? SAME_PLACE_METERS;
    isFixed.value = place?.isFixed ?? true;
    query.value = "";
    found.value = undefined;
    intoId.value = "";
  },
  { immediate: true },
);

// "51.84123, 8.30012", wie Kartendienste es kopieren
const point = computed(() => {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(
    position.value,
  );
  const [lat, lng] = [Number(match?.[1]), Number(match?.[2])];
  return match && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
});
const mapLink = computed(
  () =>
    point.value &&
    `https://www.openstreetmap.org/?mlat=${point.value.lat}&mlon=${point.value.lng}#map=18/${point.value.lat}/${point.value.lng}`,
);

const search = () =>
  run(async () => {
    found.value = await searchLocations(query.value.trim()).catch(() => {
      throw new Error("Die Suche ist gerade nicht erreichbar");
    });
  });
const choose = (location: LocationInput) => {
  name.value ||= location.name;
  address.value = [
    location.name !== name.value && location.name,
    location.address,
  ]
    .filter(Boolean)
    .join(", ");
  position.value = `${location.lat}, ${location.lng}`;
  found.value = undefined;
};

const change = async (action: () => Promise<unknown>, message: string) => {
  if (!(await run(action, message))) return;
  visible.value = false;
  emit("changed");
};
const save = () => {
  if (!point.value) return;
  const input: PlaceInput = {
    name: name.value,
    address: address.value || null,
    ...point.value,
    isFixed: isFixed.value,
    radius: isFixed.value ? radius.value : null,
  };
  const { place } = props;
  return change(
    () =>
      unwrap(
        place
          ? api.manage.places({ id: place.id }).put(input)
          : api.manage.places.post(input),
      ),
    "Ort gespeichert",
  );
};
const others = computed(() =>
  props.places.filter(({ id }) => id !== props.place?.id),
);
const merge = async () => {
  const { place } = props;
  const into = others.value.find(({ id }) => id === intoId.value);
  if (!place || !into) return;
  if (
    !(await ask(
      "Orte zusammenführen?",
      `Alle Spiele von „${place.name}“ gehören danach zu „${into.name}“. Das lässt sich nicht rückgängig machen.`,
      "Zusammenführen",
    ))
  )
    return;
  await change(
    () =>
      unwrap(
        api.manage
          .places({ id: place.id })
          .merge.post({ intoPlaceId: into.id }),
      ),
    `Zusammengeführt: ${into.name}`,
  );
};
const remove = async () => {
  const { place } = props;
  if (
    !place ||
    !(await ask("Ort löschen?", `„${place.name}“ wird gelöscht.`, "Löschen"))
  )
    return;
  await change(
    () => unwrap(api.manage.places({ id: place.id }).delete()),
    "Ort gelöscht",
  );
};
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header>
      <div>
        <h2 class="sheet-title">{{ place?.name ?? "Neuer Ort" }}</h2>
        <p v-if="place" class="bp-subtitle">
          {{ place.games === 1 ? "1 Spiel" : `${place.games} Spiele` }}
        </p>
      </div>
    </template>
    <div class="PlaceSheet">
      <form v-if="!place?.approx" class="bp-field" @submit.prevent="search">
        <label class="bp-label" for="place-search">Adresse suchen</label>
        <div class="line">
          <input
            id="place-search"
            v-model="query"
            class="bp-input"
            placeholder="Kneipe oder Adresse"
            autocomplete="off"
          />
          <button class="bp-btn" :disabled="isBusy || query.trim().length < 3">
            Suchen
          </button>
        </div>
        <div v-if="found" class="bp-card">
          <button
            v-for="result in found"
            :key="`${result.lat} ${result.lng}`"
            type="button"
            class="bp-row"
            @click="choose(result)"
          >
            <i class="pi pi-map-marker" />
            <span class="bp-row-main"
              ><span class="bp-row-title">{{ result.name }}</span
              ><span class="bp-row-text">{{ result.address }}</span></span
            >
          </button>
          <p v-if="!found.length" class="bp-empty">Nichts gefunden</p>
        </div>
      </form>
      <form class="fields" @submit.prevent="save">
        <label class="bp-field"
          ><span class="bp-label">Name</span
          ><input
            v-model="name"
            class="bp-input"
            required
            maxlength="80"
            autocomplete="off"
        /></label>
        <label class="bp-field"
          ><span class="bp-label">Adresse</span
          ><input
            v-model="address"
            class="bp-input"
            maxlength="160"
            autocomplete="off"
        /></label>
        <template v-if="!place?.approx">
          <div class="bp-field">
            <label class="bp-label" for="place-position">Koordinaten</label>
            <input
              id="place-position"
              v-model="position"
              class="bp-input"
              required
              placeholder="51.84123, 8.30012"
              autocomplete="off"
            />
            <p class="bp-help">
              <a v-if="mapLink" :href="mapLink" target="_blank" rel="noopener"
                >Auf der Karte prüfen</a
              >
              <template v-else>Breite und Länge, mit Komma getrennt</template>
            </p>
          </div>
          <label class="check"
            ><input v-model="isFixed" type="checkbox" /> Bekannter Ort</label
          >
          <div v-if="isFixed" class="bp-field">
            <label class="bp-label" for="place-radius">Umkreis in Metern</label>
            <input
              id="place-radius"
              v-model.number="radius"
              type="number"
              min="10"
              max="1000"
              required
              class="bp-input"
            />
            <p class="bp-help">
              Spiele in diesem Umkreis zählen zu diesem Ort, auch schon
              eingetragene. Das lässt sich nicht rückgängig machen.
            </p>
          </div>
        </template>
        <button
          class="bp-btn bp-btn--primary bp-btn--wide"
          :disabled="isBusy || !name.trim() || !point"
        >
          Speichern
        </button>
      </form>
      <template v-if="place">
        <form class="bp-field" @submit.prevent="merge">
          <label class="bp-label" for="place-merge"
            >Doppelt? Zusammenführen mit</label
          >
          <div class="line">
            <select id="place-merge" v-model="intoId" class="bp-input">
              <option value="">Ort wählen</option>
              <option v-for="other in others" :key="other.id" :value="other.id">
                {{ other.name }}{{ other.address ? `, ${other.address}` : "" }}
              </option>
            </select>
            <button class="bp-btn bp-btn--danger" :disabled="isBusy || !intoId">
              Zusammenführen
            </button>
          </div>
          <p class="bp-help">
            Der gewählte Ort bleibt, „{{ place.name }}“ verschwindet.
          </p>
        </form>
        <button
          v-if="!place.games"
          type="button"
          class="bp-btn bp-btn--danger bp-btn--wide"
          :disabled="isBusy"
          @click="remove"
        >
          Ort löschen
        </button>
      </template>
    </div>
  </BottomSheet>
</template>

<style scoped>
.PlaceSheet {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.fields {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.bp-help a {
  color: var(--main-color);
  font-weight: 700;
}
.line {
  display: flex;
  gap: 8px;
}
.line .bp-input {
  flex: 1;
  min-width: 0;
}
@media (width <= 480px) {
  .line {
    flex-direction: column;
  }
  .line .bp-input {
    flex: none;
  }
}
</style>
