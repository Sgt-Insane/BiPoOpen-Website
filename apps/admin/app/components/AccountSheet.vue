<script setup lang="ts">
import {
  ONE_TIME_PASSWORD_DAYS,
  ROLES,
  roleSchema,
  type Account,
  type Role,
} from "@bipo/shared";

const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ account: Account }>();
const emit = defineEmits<{ changed: [] }>();
const api = useApi();
const ask = useAsk();
const { isBusy, run } = useAction();
const { user, loadViewer } = useViewer();
const oneTimePassword = ref("");
watch([visible, () => props.account.id], () => {
  oneTimePassword.value = "";
});
const title = computed(
  () => props.account.name ?? props.account.email ?? "Konto",
);
const isSelf = computed(() => props.account.id === user.value?.id);

const change = async (action: () => Promise<unknown>, message: string) => {
  const isDone = await run(action, message);
  if (isDone && isSelf.value) await loadViewer();
  emit("changed");
  return isDone;
};
const update = (
  input: { roles?: Role[]; isActive?: boolean; playerId?: null },
  message: string,
) =>
  change(
    () => unwrap(api.manage.accounts({ id: props.account.id }).patch(input)),
    message,
  );
const toggleRole = (role: Role) => {
  const { roles } = props.account;
  const has = roles.includes(role);
  return update(
    { roles: has ? roles.filter((other) => other !== role) : [...roles, role] },
    `${ROLES[role].label} ${has ? "entzogen" : "vergeben"}`,
  );
};
const unlink = async () => {
  if (
    await ask(
      "Verknüpfung lösen?",
      `Das Konto gehört dann nicht mehr zu „${props.account.player!.name}“ und kann einen anderen Spieler wählen.`,
      "Lösen",
    )
  )
    await update({ playerId: null }, "Verknüpfung gelöst");
};
const onPlayerSaved = async () => {
  if (isSelf.value) await loadViewer();
  emit("changed");
};
const resetPassword = async () => {
  if (
    !(await ask(
      "Passwort zurücksetzen?",
      `„${title.value}“ wird überall abgemeldet. Du bekommst ein Einmal-Passwort, das du selbst weitergibst.`,
      "Zurücksetzen",
    ))
  )
    return;
  await run(async () => {
    const { password } = await unwrap(
      api.manage.accounts({ id: props.account.id })["reset-password"].post(),
    );
    oneTimePassword.value = password;
  });
};
const copy = () =>
  run(() => navigator.clipboard.writeText(oneTimePassword.value), "Kopiert");
const remove = async () => {
  if (
    !(await ask(
      "Konto löschen?",
      `Das Konto „${title.value}“ ist dann weg. Spieler und Spiele bleiben.`,
      "Endgültig löschen",
    ))
  )
    return;
  if (
    await change(
      () => unwrap(api.manage.accounts({ id: props.account.id }).delete()),
      "Konto gelöscht",
    )
  )
    visible.value = false;
};
</script>

<template>
  <BottomSheet v-model:visible="visible">
    <template #header>
      <div>
        <h2 class="sheet-title">{{ title }}</h2>
        <p v-if="account.name && account.email" class="bp-subtitle">
          {{ account.email }}
        </p>
      </div>
    </template>
    <div class="AccountSheet">
      <section>
        <h3 class="bp-section-title">Rollen</h3>
        <label v-for="role in roleSchema.options" :key="role" class="role">
          <input
            type="checkbox"
            :checked="account.roles.includes(role)"
            :disabled="isBusy"
            @click.prevent="toggleRole(role)"
          />
          <span
            ><b>{{ ROLES[role].label }}</b
            >{{ ROLES[role].text }}</span
          >
        </label>
      </section>
      <section>
        <h3 class="bp-section-title">Spieler</h3>
        <p class="player">
          {{
            account.isPending
              ? `Möchte „${account.name}“ sein, noch nicht bestätigt`
              : (account.player?.name ?? "Noch keiner")
          }}
        </p>
        <AccountPlayerForm :user-id="account.id" @saved="onPlayerSaved" />
      </section>
      <section v-if="oneTimePassword" class="bp-notice password">
        <p>
          <b>Einmal-Passwort</b> Schick es {{ title }} z.B. per WhatsApp. Es
          gilt {{ ONE_TIME_PASSWORD_DAYS }} Tage und steht nur jetzt hier.
        </p>
        <code>{{ oneTimePassword }}</code>
        <button type="button" class="bp-btn bp-btn--small" @click="copy">
          <i class="pi pi-copy" />Kopieren
        </button>
      </section>
      <section class="actions">
        <button
          v-if="account.player && !account.isPending"
          type="button"
          class="bp-btn"
          :disabled="isBusy"
          @click="unlink"
        >
          Von „{{ account.player.name }}“ lösen
        </button>
        <template v-if="!isSelf">
          <button
            type="button"
            class="bp-btn"
            :disabled="isBusy"
            @click="resetPassword"
          >
            Passwort zurücksetzen
          </button>
          <button
            type="button"
            class="bp-btn"
            :disabled="isBusy"
            @click="
              update(
                { isActive: !account.isActive },
                account.isActive ? 'Konto gesperrt' : 'Konto entsperrt',
              )
            "
          >
            {{ account.isActive ? "Konto sperren" : "Konto entsperren" }}
          </button>
          <button
            type="button"
            class="bp-btn bp-btn--danger"
            :disabled="isBusy"
            @click="remove"
          >
            Konto löschen
          </button>
        </template>
      </section>
    </div>
  </BottomSheet>
</template>

<style scoped>
.AccountSheet {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.role {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 8px 0;
  color: var(--bp-text-muted);
  font-size: 13px;
  line-height: 1.4;
}
.role input {
  flex: none;
  width: 20px;
  height: 20px;
  margin: 2px 0 0;
  accent-color: var(--main-color);
}
.role b {
  display: block;
  color: var(--bp-text-strong);
  font-size: 15px;
}
.player {
  margin-bottom: 8px;
  color: var(--bp-text-strong);
}
.password {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}
.password b {
  display: block;
}
.password code {
  color: var(--bp-text-strong);
  font-size: 22px;
  font-weight: 700;
  user-select: all;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
