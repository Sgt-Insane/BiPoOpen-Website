<script
  setup
  lang="ts"
  generic="T extends { id: string; gameId: string | null }"
>
// Schulden mit ihrem Spiel: Zeilen zum selben Spiel stehen zusammen ueber dem Spiel. name: eindeutig je Liste, editable: siehe GameCard
const props = defineProps<{
  name: string;
  entries: T[];
  editable?: boolean;
}>();
const emit = defineEmits<{ changed: [] }>();
defineSlots<{ default: (props: { entry: T }) => unknown }>();

const { request, games } = useGamesByIds(`debt-games-${props.name}`, () =>
  props.entries.map(({ gameId }) => gameId),
);
await request;
const groups = computed(() =>
  [...Map.groupBy(props.entries, ({ id, gameId }) => gameId ?? id)].map(
    ([key, entries]) => ({ key, entries, game: games.value.get(key) }),
  ),
);
</script>

<template>
  <div class="DebtGames">
    <div
      v-for="{ key, entries: rows, game } in groups"
      :key="key"
      class="group"
    >
      <slot v-for="entry in rows" :key="entry.id" :entry="entry" />
      <GameCard
        v-if="game"
        :game="game"
        show-chip
        :editable="editable"
        @changed="emit('changed')"
      />
    </div>
  </div>
</template>
