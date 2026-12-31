<script setup lang="ts">
import { useToast } from "primevue/usetoast";

// Gefilmte Spiele, die auf diesem Handy liegen. Aufnehmen geht auf der Live-Seite, beides nur fuer Super-Admins
definePageMeta({ isGray: true });
usePageMeta("Aufnahmen", "Gefilmte Spiele auf diesem Handy", {
  icon: "profile",
});
const { user } = useSignedIn("account.manage");
const toast = useToast();
const ask = useAsk();

type Entry = { recording: SavedRecording; title: string; date: string };
const entries = shallowRef<Entry[] | null>(null);

// Wer gespielt hat, steht in den mitgeschriebenen Wuerfen
const getTitle = async ({ data }: SavedRecording) => {
  try {
    const { games } = JSON.parse(await data!.text()) as {
      games: { teams: { name: string }[] }[];
    };
    return games[0]!.teams.map(({ name }) => name).join(" – ");
  } catch {
    return "Aufnahme";
  }
};
const getDate = (name: string) => {
  const [, year, month, day, hour, minute] =
    /(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)/.exec(name) ?? [];
  return year ? `${day}.${month}.${year}, ${hour}:${minute} Uhr` : name;
};
const refresh = async () => {
  entries.value = await Promise.all(
    (await listRecordings()).map(async (recording) => ({
      recording,
      title: await getTitle(recording),
      date: getDate(recording.name),
    })),
  );
};
onMounted(refresh);

const getFiles = ({ video, data }: SavedRecording) =>
  [video, data].filter((file) => file !== null);
const canShare = (recording: SavedRecording) =>
  !!navigator.canShare?.({ files: getFiles(recording) });
const reportError = (summary: string, detail: string) =>
  toast.add({ severity: "error", summary, detail, life: 8000 });
const share = (recording: SavedRecording) =>
  navigator.share({ files: getFiles(recording) }).catch((error: Error) => {
    if (error.name !== "AbortError")
      reportError(
        "Teilen nicht möglich",
        "Bitte Video und Würfe einzeln herunterladen.",
      );
  });
const remove = async ({ recording, date }: Entry) => {
  if (
    !(await ask(
      "Aufnahme löschen?",
      `Video und Würfe vom ${date} verschwinden von diesem Handy.`,
      "Löschen",
    ))
  )
    return;
  await deleteRecording(recording).catch(() =>
    reportError("Löschen fehlgeschlagen", "Bitte nochmal versuchen."),
  );
  await refresh();
};
</script>

<template>
  <div class="recordings">
    <PageHeader
      title="Aufnahmen"
      subtitle="Gefilmte Spiele, nur auf diesem Handy"
    />
    <div v-if="!user || !entries" class="bp-skeleton" style="height: 160px" />
    <p v-else-if="!entries.length" class="bp-empty">
      Noch keine Aufnahmen auf diesem Handy. Öffne ein laufendes Spiel und tippe
      auf „Spiel aufnehmen“.
    </p>
    <template v-else>
      <section
        v-for="entry in entries"
        :key="entry.recording.name"
        class="bp-card"
      >
        <b>{{ entry.title }}</b>
        <span class="date">{{ entry.date }}</span>
        <div class="actions">
          <button
            v-if="entry.recording.video"
            type="button"
            class="bp-btn bp-btn--small bp-btn--primary"
            @click="downloadFile(entry.recording.video)"
          >
            <i class="pi pi-download" />Video ({{
              formatFileSize(entry.recording.video.size)
            }})
          </button>
          <button
            v-if="entry.recording.data"
            type="button"
            class="bp-btn bp-btn--small"
            @click="downloadFile(entry.recording.data)"
          >
            <i class="pi pi-download" />Würfe
          </button>
          <button
            v-if="canShare(entry.recording)"
            type="button"
            class="bp-btn bp-btn--small"
            @click="share(entry.recording)"
          >
            Teilen
          </button>
          <button
            type="button"
            class="bp-btn bp-btn--small bp-btn--danger"
            @click="remove(entry)"
          >
            Löschen
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.recordings {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 480px;
  margin: 0 auto;
}
.bp-card {
  display: flex;
  flex-direction: column;
  padding: 14px;
}
b {
  color: var(--bp-text-strong);
  overflow-wrap: anywhere;
}
.date {
  color: var(--bp-text-muted);
  font-size: 14px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
</style>
