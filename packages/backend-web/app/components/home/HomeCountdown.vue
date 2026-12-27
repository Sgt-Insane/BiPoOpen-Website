<script setup lang="ts">
const props = defineProps<{ startsAt: number }>();

// Server und Browser zeigen zuerst dieselbe Zeit, danach laeuft die Uhr
const now = useState('home-now', Date.now);
let timer: ReturnType<typeof setInterval>;
onMounted(() => {
    now.value = Date.now();
    timer = setInterval(() => { now.value = Date.now(); }, 1000);
});
onBeforeUnmount(() => clearInterval(timer));
const units = computed(() => getCountdown(props.startsAt - now.value));
</script>

<template>
    <div class="HomeCountdown">
        <div v-for="{ value, label } in units" :key="label" class="unit"><b>{{ value }}</b><span>{{ label }}</span></div>
    </div>
</template>

<style scoped>
.HomeCountdown{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    max-width: 360px;
}
.unit{
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 10px 4px 8px;
    border: 1px solid var(--glass-border);
    border-radius: 12px;
    background: var(--glass);
}
b{
    font-size: 24px;
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
}
span{
    color: rgba(255, 255, 255, .8);
    font-size: 11px;
    letter-spacing: .05em;
    text-transform: uppercase;
}
</style>
