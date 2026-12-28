<template>
  <!-- Live-Ticker und mehrere Handys: Code zum Beitreten, wer mit welchem Handy eintraegt, Links teilen -->
  <div class="KnechtLivePanel">
    <template v-if="live.status === 'off'">
      <p class="kl-text">
        <b>Live-Ticker:</b> Zuschauer sehen das Spiel live auf der Webseite.<br />
        <b>Mehrere Handys:</b> Jeder Spieler oder jedes Tischende trägt auf dem
        eigenen Handy ein, alle im selben Spiel.
      </p>
      <button
        type="button"
        class="kl-button kl-button--primary"
        @click="emit('action', { type: 'start' })"
      >
        <span class="kl-dot"></span> Live starten
      </button>
    </template>

    <template v-else>
      <div class="kl-status" :class="`kl-status--${live.status}`">
        <span class="kl-dot"></span>
        <span>{{ statusLabel }}</span>
      </div>

      <!-- Weitere Handys: beitreten auch waehrend des Spiels -->
      <template v-if="live.binding">
        <div class="kl-label">PIN für weitere Handys</div>
        <div class="kl-code">{{ live.binding.code }}</div>
        <div class="kl-hint">
          Auf dem anderen Handy: „+ Spiel“, dann „Mit anderen spielen“ und die
          PIN eingeben, oder den Link öffnen. Dort wählt man, für wen das Handy
          einträgt.
        </div>
        <div v-if="referee" class="kl-hint">
          Mit mehreren Handys geht der Schiri-Modus nur, wenn dieses Handy für
          alle einträgt.
        </div>
        <button
          type="button"
          class="kl-button kl-button--primary"
          @click="
            share(
              getKnechtJoinPath({ code: live.binding.code }),
              'Mit dem BiPo Knecht mittracken',
            )
          "
        >
          <i class="pi pi-share-alt"></i>
          {{
            copied === "join"
              ? "Link kopiert ✓"
              : "Link für weitere Handys teilen"
          }}
        </button>
      </template>

      <!-- Handys im Spiel -->
      <template v-if="live.devices.length > 1">
        <div class="kl-label">Handys im Spiel</div>
        <ul class="kl-devices">
          <li
            v-for="device in live.devices"
            :key="device.id"
            class="kl-device"
            :class="{ 'kl-device--me': device.id === live.binding?.deviceId }"
          >
            <span
              class="kl-device-dot"
              :style="{
                background:
                  device.side === null
                    ? 'var(--bp-text-faint)'
                    : getTeamColor(match, device.side),
              }"
            ></span>
            <span class="kl-device-text">
              <b>{{
                device.id === live.binding?.deviceId
                  ? "Dieses Handy"
                  : getDeviceName(device)
              }}</b>
              <small>{{ bindingLabel(device) }}</small>
            </span>
            <button
              v-if="device.id !== live.binding?.deviceId"
              type="button"
              class="kl-device-remove"
              :aria-label="`${getDeviceName(device)} trennen`"
              @click="emit('action', { type: 'remove', deviceId: device.id })"
            >
              <i class="pi pi-times"></i>
            </button>
          </li>
        </ul>

        <div class="kl-label">Dieses Handy trägt ein für</div>
        <select
          class="kl-select"
          :value="ownKey"
          @change="onBind(($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="option in bindingOptions"
            :key="option.key"
            :value="option.key"
            :disabled="option.taken"
          >
            {{ option.label }}{{ option.taken ? " (anderes Handy)" : "" }}
          </option>
        </select>
        <div class="kl-hint">
          Spieler ohne eigenes Handy trägt ein Handy ihres Teams mit ein.
        </div>
      </template>

      <button
        v-if="live.binding"
        type="button"
        class="kl-button"
        @click="
          share(getLivePath(live.binding.id), 'BiPo Knecht live', 'watch')
        "
      >
        <i class="pi pi-eye"></i>
        {{ copied === "watch" ? "Link kopiert ✓" : "Zuschauer-Link teilen" }}
      </button>

      <button
        v-if="live.devices.length > 1"
        type="button"
        class="kl-button kl-button--quiet"
        @click="emit('action', { type: 'leave' })"
      >
        Dieses Handy abmelden (Spiel läuft auf den anderen weiter)
      </button>
      <button
        v-else
        type="button"
        class="kl-button kl-button--quiet"
        @click="emit('action', { type: 'stop' })"
      >
        Live beenden (Spiel läuft hier weiter)
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  getKnechtJoinPath,
  getLivePath,
  isBindingTaken,
  type LiveDeviceBinding,
} from "@bipo/shared";

const props = defineProps<{
  live: LiveInfo;
  match: KnechtMatch;
  referee?: boolean;
}>();
const emit = defineEmits<{ action: [action: LiveAction] }>();

const statusLabel = computed(() => {
  const { status, devices } = props.live;
  if (status === "connecting") return "Verbinde …";
  if (status === "offline") return "Keine Verbindung, wird erneut versucht";
  return devices.length > 1
    ? `Live · ${devices.length} Handys verbunden`
    : "Live · nur dieses Handy";
});

const ALL_LABEL = "Für alle (ganzer Tisch)";
const bindingLabel = ({ side, position }: LiveDeviceBinding) => {
  if (side === null) return ALL_LABEL;
  return position === null
    ? `Tischende ${getTeamName(props.match, side)}`
    : getPlayerName(props.match, side, position);
};

// Auswahl: jeder Spieler, bei mehreren Spielern auch das ganze Tischende, dazu "fuer alle" (die anderen schauen dann zu)
const keyOf = ({ side, position }: LiveDeviceBinding) => `${side}-${position}`;
const bindingOptions = computed(() => {
  const bindings: LiveDeviceBinding[] = [
    ...([0, 1] as const).flatMap((side) => {
      const players: LiveDeviceBinding[] = props.match.sides[side].players.map(
        (_, position) => ({ side, position }),
      );
      return players.length > 1
        ? [...players, { side, position: null }]
        : players;
    }),
    { side: null, position: null },
  ];
  return bindings.map((binding) => ({
    key: keyOf(binding),
    binding,
    label: bindingLabel(binding),
    taken: isBindingTaken(
      props.live.devices,
      binding,
      props.live.binding?.deviceId,
    ),
  }));
});
const ownKey = computed(() => {
  const { binding } = props.live;
  if (!binding) return "";
  // Ein Spieler pro Team: Tischende und Spieler sind dasselbe
  const isAlone =
    binding.side !== null &&
    binding.position === null &&
    props.match.sides[binding.side].players.length === 1;
  return keyOf(isAlone ? { side: binding.side, position: 0 } : binding);
});
const onBind = (key: string) => {
  const option = bindingOptions.value.find((entry) => entry.key === key);
  if (option && key !== ownKey.value)
    emit("action", { type: "bind", binding: option.binding });
};

// Teilen-Menue des Handys, sonst in die Zwischenablage
const copied = ref<"join" | "watch" | null>(null);
const share = async (
  path: string,
  title: string,
  kind: "join" | "watch" = "join",
) => {
  const url = `${window.location.origin}${path}`;
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch {
      /* abgebrochen: kopieren */
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    copied.value = kind;
    setTimeout(() => {
      if (copied.value === kind) copied.value = null;
    }, 2000);
  } catch {
    /* nichts zu tun */
  }
};
</script>

<style scoped>
.KnechtLivePanel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.kl-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--bp-text);
}
.kl-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
  color: var(--bp-text-strong);
}
.kl-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #e5484d;
  box-shadow: 0 0 0 0 rgba(229, 72, 77, 0.6);
  animation: kl-pulse 1.6s infinite;
}
.kl-status--offline .kl-dot,
.kl-status--connecting .kl-dot {
  background: var(--bp-text-faint);
  animation: none;
}
@keyframes kl-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(229, 72, 77, 0.6);
  }
  70% {
    box-shadow: 0 0 0 8px rgba(229, 72, 77, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(229, 72, 77, 0);
  }
}
.kl-label {
  margin-top: 4px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--bp-text-secondary);
}
.kl-code {
  font-size: 40px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: var(--bp-text-strong);
  font-variant-numeric: tabular-nums;
}
.kl-hint {
  font-size: 13px;
  color: var(--bp-text-muted);
}
.kl-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 16px;
  border: 1px solid var(--bp-border);
  border-radius: 14px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.kl-button--primary {
  border-color: var(--main-color);
  background: var(--main-color);
  color: white;
}
.kl-button--primary .kl-dot {
  background: white;
  animation: none;
}
.kl-button--quiet {
  border: none;
  background: none;
  color: var(--bp-text-muted);
  font-size: 13px;
  font-weight: 600;
}
.kl-devices {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.kl-device {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 4px 6px 4px 12px;
  border: 1px solid var(--bp-border);
  border-radius: 14px;
  background: var(--bp-surface);
}
.kl-device--me {
  border-color: var(--main-color);
}
.kl-device-dot {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
.kl-device-text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  font-size: 14px;
  color: var(--bp-text-strong);
}
.kl-device-text small {
  font-size: 12px;
  color: var(--bp-text-muted);
}
.kl-device-remove {
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 50%;
  background: none;
  color: var(--bp-text-muted);
  cursor: pointer;
}
.kl-select {
  min-height: 48px;
  padding: 0 12px;
  border: 1px solid var(--bp-border);
  border-radius: 14px;
  background: var(--bp-surface);
  color: var(--bp-text-strong);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
}
</style>
