<script setup lang="ts">
// VORUEBERGEHEND, siehe apps/api/src/videos/upload.ts: fertige Highlight-Videos von Hand hochladen. Zu welchem Spiel eine
// Datei gehoert, steht als Kennung in ihrem Namen. Zu jedem Video (.mp4) gehoert ein Bild (.jpg)
const emit = defineEmits<{ uploaded: [] }>();
const api = useApi();
const { isBusy, run } = useAction();
const progress = ref("");

const getGameId = ({ name }: File) =>
  /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(name)?.[0].toLowerCase();
const getSeconds = (file: File) =>
  new Promise<number>((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(video.src);
      resolve(video.duration);
    };
    video.onerror = () =>
      reject(new Error(`${file.name} lässt sich nicht abspielen`));
    video.src = URL.createObjectURL(file);
  });

const upload = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  input.value = "";
  await run(async () => {
    const videos = files.filter(({ name }) => /\.mp4$/i.test(name));
    if (!videos.length) throw new Error("Kein Video (.mp4) ausgewählt");
    // Erst alles pruefen, dann hochladen
    const entries = videos.map((video) => {
      const id = getGameId(video);
      if (!id) throw new Error(`Im Namen fehlt das Spiel: ${video.name}`);
      const poster = files.find(
        (file) => /\.jpe?g$/i.test(file.name) && getGameId(file) === id,
      );
      if (!poster) throw new Error(`Das Bild (.jpg) fehlt zu ${video.name}`);
      return { id, video, poster };
    });
    try {
      for (const [index, { id, video, poster }] of entries.entries()) {
        progress.value = `Video ${index + 1} von ${entries.length} …`;
        const seconds = await getSeconds(video);
        await unwrap(
          api.manage.videos({ id }).upload.post({ video, poster, seconds }),
        );
      }
    } finally {
      progress.value = "";
      emit("uploaded");
    }
  }, "Videos hochgeladen");
};
</script>

<template>
  <label class="bp-btn upload" :class="{ 'is-busy': isBusy }">
    <i class="pi" :class="isBusy ? 'pi-spin pi-spinner' : 'pi-upload'" />
    {{ progress || "Videos hochladen (.mp4 und .jpg)" }}
    <input
      type="file"
      multiple
      accept="video/mp4,image/jpeg"
      :disabled="isBusy"
      @change="upload"
    />
  </label>
</template>

<style scoped>
.upload {
  position: relative;
  margin-bottom: 12px;
  cursor: pointer;
}
.is-busy {
  opacity: 0.6;
}
input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
</style>
