<script setup lang="ts">
import Select from 'primevue/select';

const teamId = defineModel<string | null>({ required: true });
const props = defineProps<{ teams: Team[]; excludedIds?: (string | null)[]; label?: string; placeholder?: string; showClear?: boolean }>();
const options = computed(() => props.teams.filter(({ id }) => id === teamId.value || !props.excludedIds?.includes(id)));
const selected = computed(() => props.teams.find(({ id }) => id === teamId.value));
</script>

<template>
    <Select
        v-model="teamId"
        :options="options"
        optionLabel="name"
        optionValue="id"
        :filter="teams.length > 8"
        filterPlaceholder="Team suchen"
        :aria-label="label ?? 'Team'"
        :showClear="showClear"
        fluid
    >
        <template #value>
            <span v-if="selected" class="ts-team"><PlayerAvatar isTeam :name="selected.name" :imageId="selected.logoId" />{{ selected.name }}</span>
            <span v-else class="ts-placeholder">{{ placeholder ?? 'Team wählen' }}</span>
        </template>
        <template #option="{ option }">
            <span class="ts-team"><PlayerAvatar isTeam :name="option.name" :imageId="option.logoId" />{{ option.name }}</span>
        </template>
    </Select>
</template>

<style scoped>
.ts-team{
    --avatar-size: 28px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 600;
    white-space: normal;
}
.ts-placeholder{
    line-height: 28px;
    color: var(--bp-text-subtle);
}
</style>
