import { reactive } from "vue";

export const toasts = reactive([]);

let nextId = 1;

export function notify(title, detail = "", kind = "info", ttl = 6000) {
  const id = nextId++;
  toasts.push({ id, title, detail, kind });
  if (toasts.length > 4) toasts.shift();
  window.setTimeout(() => dismiss(id), ttl);
}

export function notifyError(error, title = "Transaction failed") {
  notify(title, error?.message || String(error), "error", 9000);
}

export function dismiss(id) {
  const index = toasts.findIndex((toast) => toast.id === id);
  if (index >= 0) toasts.splice(index, 1);
}
