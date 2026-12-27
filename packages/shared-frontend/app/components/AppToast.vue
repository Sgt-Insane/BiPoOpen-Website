<script setup lang="ts">
import Toast from 'primevue/toast';
</script>

<template>
    <Toast position="bottom-right">
        <template #container="{ message }">
            <div class="app-toast" :class="`app-toast--${message.severity ?? 'info'}`">
                <span class="app-toast-icon">
                    <i v-if="message.severity === 'success'" class="pi pi-check" />
                    <template v-else>!</template>
                </span>
                <div class="app-toast-text">
                    <div class="app-toast-summary">{{ message.summary }}</div>
                    <div v-if="message.detail" class="app-toast-detail">{{ message.detail }}</div>
                </div>
                <!-- Restlaufzeit, schrumpft ueber die Lebensdauer -->
                <span v-if="message.life" class="app-toast-progress" :style="{ animationDuration: `${message.life}ms` }" />
            </div>
        </template>
    </Toast>
</template>
