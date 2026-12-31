// Neue Konten, die ein Super-Admin noch bestaetigen muss. Die Zahl steht auch in der Navigation
export const usePlayerRequests = () => {
  const api = useApi();
  const { can } = useViewer();
  return useAsyncData(
    "player-requests",
    async () =>
      can("account.manage") ? unwrap(api.manage["player-requests"].get()) : [],
    { default: () => [] },
  );
};
