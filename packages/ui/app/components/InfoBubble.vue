<script setup lang="ts">
const { bubble, close } = useInfoBubble();
const element = useTemplateRef("element");
const position = ref<{
  left: string;
  top: string;
  arrow: string;
  isBelow: boolean;
}>();

const MARGIN = 10;
const GAP = 8;
// Ueber dem Wort, wenn dort unter der Kopfzeile genug Platz ist, sonst darunter. Der Pfeil zeigt aufs Wort
watch(bubble, async () => {
  position.value = undefined;
  await nextTick();
  if (!bubble.value || !element.value) return;
  const anchor = bubble.value.anchor.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = element.value;
  const center = anchor.left + anchor.width / 2;
  const left = Math.min(
    Math.max(MARGIN, center - width / 2),
    document.documentElement.clientWidth - width - MARGIN,
  );
  const isBelow = anchor.top - height - GAP < 64;
  position.value = {
    left: `${left}px`,
    top: `${isBelow ? anchor.bottom + GAP : anchor.top - height - GAP}px`,
    arrow: `${Math.min(Math.max(14, center - left), width - 14)}px`,
    isBelow,
  };
});

const onPointerDown = ({ target }: PointerEvent) => {
  if (
    bubble.value &&
    target instanceof Node &&
    !element.value?.contains(target) &&
    !bubble.value.anchor.contains(target)
  )
    close();
};
const onKeydown = ({ key }: KeyboardEvent) => {
  if (key === "Escape") close();
};
onMounted(() => {
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("keydown", onKeydown);
  window.addEventListener("scroll", close, { passive: true, capture: true });
  window.addEventListener("resize", close);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.removeEventListener("keydown", onKeydown);
  window.removeEventListener("scroll", close, { capture: true });
  window.removeEventListener("resize", close);
});
const route = useRoute();
watch(() => route.fullPath, close);
</script>

<template>
  <div
    v-if="bubble"
    ref="element"
    class="InfoBubble"
    :class="{ 'is-below': position?.isBelow, 'is-hidden': !position }"
    role="tooltip"
    :style="{
      left: position?.left,
      top: position?.top,
      '--arrow': position?.arrow,
    }"
  >
    <b v-if="bubble.title">{{ bubble.title }}</b>
    <span :class="{ 'is-short': !bubble.title }">{{ bubble.text }}</span>
  </div>
</template>

<style scoped>
.InfoBubble {
  position: fixed;
  z-index: 3000;
  top: 0;
  left: 0;
  width: max-content;
  max-width: min(260px, calc(100vw - 20px));
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bp-inverse-bg);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  color: var(--bp-inverse-text);
  font-size: 13px;
  line-height: 1.4;
}
.InfoBubble::after {
  content: "";
  position: absolute;
  bottom: -6px;
  left: var(--arrow);
  width: 12px;
  height: 12px;
  margin-left: -6px;
  border-radius: 2px;
  background: inherit;
  transform: rotate(45deg);
}
.is-below::after {
  top: -6px;
  bottom: auto;
}
.is-hidden {
  visibility: hidden;
}
b {
  display: block;
  font-weight: 800;
}
.is-short {
  font-weight: 700;
}
</style>
