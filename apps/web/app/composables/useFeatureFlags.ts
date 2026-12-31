const STORAGE_KEY = "bipo_feature_flags";

// Eingeschaltete unfertige Funktionen, gelten nur auf diesem Geraet und nur fuer Entwickler
export const useFeatureFlags = () => {
  const active = useState<string[]>("feature-flags", () => []);
  const { can } = useViewer();
  onMounted(() => {
    active.value = (readSetting(STORAGE_KEY) ?? "").split(",").filter(Boolean);
  });
  const isFeatureOn = (key: string) =>
    can("developer.use") && active.value.includes(key);
  return {
    isFeatureOn,
    setFeature: (key: string, isOn: boolean) => {
      active.value = active.value.filter((other) => other !== key);
      if (isOn) active.value.push(key);
      writeSetting(STORAGE_KEY, active.value.join() || null);
    },
  };
};
