const modeKey = "bb.theme";

export function syncBbMode(mode: "light" | "dark") {
  // BB 0.49 stores the mode in each client. Notify this window as well as
  // the other windows that receive the browser's native storage event.
  const storage = window.localStorage;
  const oldValue = storage.getItem(modeKey);
  if (oldValue === mode) return;
  storage.setItem(modeKey, mode);
  window.dispatchEvent(
    new StorageEvent("storage", {
      key: modeKey,
      oldValue,
      newValue: mode,
      storageArea: storage,
    }),
  );
}
