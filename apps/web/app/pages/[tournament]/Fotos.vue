<script setup lang="ts">
const props = defineProps<{ data: CompetitionData }>();
const { slug, name } = props.data.detail.competition;
if (!hasPhotos(slug)) throw createError({ statusCode: 404, fatal: true });
usePageMeta(`${name}, Fotos`, `Die Fotos vom ${name}`, {
  icon: "photos",
  kicker: "Fotos",
  title: name,
});
</script>

<template>
  <TournamentPhotos :slug="slug" :name="name" />
</template>
