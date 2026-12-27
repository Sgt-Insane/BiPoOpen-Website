<script setup lang="ts">
import { PUSH_SETTINGS_PATH } from '@bipo/shared';

// Hinweis dort, wo der Wunsch entsteht. Der Browser fragt erst auf der Einstellungsseite nach der Erlaubnis
const props = defineProps<{ title: string; text: string; query?: Record<string, string>; storageKey: string }>();
const { status } = usePush();

const isDismissed = ref(true);
onMounted(() => { try { isDismissed.value = !!localStorage.getItem(props.storageKey); } catch { /* z.B. privater Modus */ } });
const dismiss = () => {
    isDismissed.value = true;
    try { localStorage.setItem(props.storageKey, '1'); } catch { /* z.B. privater Modus */ }
};
</script>

<template>
    <div v-if="!isDismissed && (status === 'inactive' || status === 'needsInstall')" class="PushPrompt bp-card">
        <NuxtLink :to="{ path: PUSH_SETTINGS_PATH, query }">
            <span class="icon"><BellIcon /></span>
            <span class="text"><b>{{ title }}</b>{{ text }}</span>
            <i class="pi pi-angle-right" />
        </NuxtLink>
        <button type="button" aria-label="Ausblenden" @click="dismiss"><i class="pi pi-times" /></button>
    </div>
</template>

<style scoped>
.PushPrompt{
    display: flex;
    align-items: center;
    padding: 0;
}
a{
    display: flex;
    flex: 1;
    align-items: center;
    gap: 12px;
    min-width: 0;
    padding: 12px 0 12px 14px;
    color: var(--bp-text-muted);
    font-size: 13px;
    text-decoration: none;
}
.icon{
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: var(--bp-primary-weak);
    color: var(--main-color);
    font-size: 17px;
}
.text{
    flex: 1;
    min-width: 0;
}
b{
    display: block;
    color: var(--bp-text-strong);
    font-size: 15px;
    line-height: 1.25;
}
a .pi{
    color: var(--main-color);
}
button{
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    border: 0;
    background: none;
    color: var(--bp-text-subtle);
}
button .pi{
    font-size: 12px;
}
</style>
