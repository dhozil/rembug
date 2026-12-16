import { computed, onMounted, ref } from "vue";
import { CONTRACT_ADDRESS, read } from "./genlayer";
import { claimWindowLabel, configuredClaimWindow } from "./claim-window";

const seconds = ref(null);
const error = ref("");
const loading = ref(false);
let pending;

export function refreshClaimWindow() {
  if (pending) return pending;
  loading.value = true;
  error.value = "";
  pending = (async () => {
    try {
      const stats = await read("get_stats");
      const configured = configuredClaimWindow(stats, CONTRACT_ADDRESS);
      if (configured === null) throw new Error("Missing claim window");
      seconds.value = configured;
    } catch {
      seconds.value = null;
      error.value = "Could not read this contract’s claim window. Retry before confirming release eligibility.";
    } finally {
      loading.value = false;
      pending = null;
    }
  })();
  return pending;
}

export function useClaimWindow() {
  onMounted(() => { if (seconds.value === null) refreshClaimWindow(); });
  return {
    claimWindowSeconds: computed(() => seconds.value),
    claimWindowLabel: computed(() => loading.value && seconds.value === null ? "Loading…" : claimWindowLabel(seconds.value)),
    claimSettingsError: computed(() => error.value),
    claimSettingsLoading: computed(() => loading.value),
    refreshClaimWindow,
  };
}
