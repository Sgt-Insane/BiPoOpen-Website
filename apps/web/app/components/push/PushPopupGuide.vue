<script setup lang="ts">
// Android zeigt Nachrichten von Webseiten oft nur als Symbol. Aendern laesst sich das nur in den Einstellungen des Handys
const isOpen = defineModel<boolean>("visible", { required: true });
const emit = defineEmits<{ test: [] }>();
const { host } = useRequestURL();

// Der Schalter heisst je Hersteller anders, der Weg in Chrome ist gleich. *...* = fett
const CHROME = [
  "In Chrome oben rechts auf *⋮* und dann auf *Einstellungen* tippen",
  "*Website-Einstellungen* → *Benachrichtigungen* öffnen",
  `*${host}* antippen`,
  "Unter *Benachrichtigungskategorien* auf *Allgemein* tippen",
];
const DEVICES = {
  android: {
    label: "Android",
    steps: [...CHROME, "*Pop-up auf dem Bildschirm* einschalten"],
    hint: "Schneller: Eine Nachricht in der Statusleiste lange gedrückt halten und über das Zahnrad direkt zu den Einstellungen springen.",
  },
  samsung: {
    label: "Samsung",
    steps: [
      ...CHROME,
      "Auf *Benachrichtigen* stellen und *Als Pop-up anzeigen* einschalten",
    ],
    hint: "Im Samsung-Browser findest du die Webseite unter *Einstellungen* → *Websites und Downloads* → *Benachrichtigungen*.",
  },
  xiaomi: {
    label: "Xiaomi",
    steps: [...CHROME, "*Schwebende Benachrichtigungen* einschalten"],
    hint: "Gilt auch für Redmi und POCO.",
  },
  iphone: {
    label: "iPhone",
    steps: [
      "Die *Einstellungen* des iPhones öffnen",
      "*Mitteilungen* → *Weck BiPo Open* antippen",
      "*Mitteilungen erlauben* einschalten",
      "Unter *Hinweise* das *Banner* auswählen",
    ],
    hint: "Kommt trotzdem nichts? Prüfe, ob gerade ein *Fokus* (z. B. Nicht stören) aktiv ist.",
  },
};
type Device = keyof typeof DEVICES;
const OPTIONS = Object.entries(DEVICES).map(([value, { label }]) => ({
  value: value as Device,
  label,
}));
const device = ref<Device>("android");
const split = (text: string) =>
  text.split("*").map((part, index) => ({ part, isBold: index % 2 === 1 }));

onMounted(async () => {
  if (isIos()) return void (device.value = "iphone");
  // Das Modell nennt Chrome nur auf Nachfrage
  const { userAgentData } = navigator as Navigator & {
    userAgentData?: {
      getHighEntropyValues: (hints: string[]) => Promise<{ model?: string }>;
    };
  };
  const model = `${(await userAgentData?.getHighEntropyValues(["model"]).catch(() => null))?.model ?? ""} ${navigator.userAgent}`;
  if (/\bsm-|samsung/i.test(model)) device.value = "samsung";
  else if (/xiaomi|redmi|poco|\bmi \d/i.test(model)) device.value = "xiaomi";
});
</script>

<template>
  <BottomSheet v-model:visible="isOpen">
    <template #header
      ><h2 class="sheet-title">Als Pop-up anzeigen</h2></template
    >
    <p>
      Viele Handys zeigen Nachrichten von Webseiten erst nur als Symbol in der
      Statusleiste. So stellst du es um:
    </p>
    <SegmentTabs
      v-model="device"
      :options="OPTIONS"
      label="Handy"
      class="devices"
    />
    <ol>
      <li v-for="step in DEVICES[device].steps" :key="step">
        <span
          ><component
            :is="isBold ? 'b' : 'span'"
            v-for="({ part, isBold }, index) in split(step)"
            :key="index"
            >{{ part }}</component
          ></span
        >
      </li>
    </ol>
    <p class="hint">
      <component
        :is="isBold ? 'b' : 'span'"
        v-for="({ part, isBold }, index) in split(DEVICES[device].hint)"
        :key="index"
        >{{ part }}</component
      >
    </p>
    <button type="button" class="bp-btn bp-btn--wide" @click="emit('test')">
      <i class="pi pi-send" /> Test senden
    </button>
  </BottomSheet>
</template>

<style scoped>
p {
  margin: 0;
  color: var(--bp-text);
  font-size: 14px;
  line-height: 1.4;
}
.devices {
  margin-top: 16px;
}
.devices :deep(button) {
  padding: 0 4px;
  font-size: 13px;
}
ol {
  margin: 18px 0 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}
li {
  display: flex;
  gap: 12px;
  padding: 7px 0;
  color: var(--bp-text-strong);
  font-size: 15px;
  line-height: 1.6;
  counter-increment: step;
}
li::before {
  content: counter(step);
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--bp-primary-weak);
  color: var(--main-color);
  font-size: 12px;
  font-weight: 800;
  line-height: 24px;
  text-align: center;
}
.hint {
  margin: 14px 0 20px;
  padding: 12px;
  border-radius: 12px;
  background: var(--bp-info-weak);
  font-size: 13px;
}
</style>
