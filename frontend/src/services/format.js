export const GEN_DECIMALS = 18;

export function toWei(value) {
  const text = String(value ?? "").trim().replace(",", ".");
  if (!text) return 0n;
  const [whole, fraction = ""] = text.split(".");
  const padded = (fraction + "0".repeat(GEN_DECIMALS)).slice(0, GEN_DECIMALS);
  return BigInt(whole || "0") * 10n ** BigInt(GEN_DECIMALS) + BigInt(padded || "0");
}

export function fromWei(wei) {
  const value = BigInt(wei ?? 0);
  const base = 10n ** BigInt(GEN_DECIMALS);
  const whole = value / base;
  const fraction = (value % base).toString().padStart(GEN_DECIMALS, "0").slice(0, 4);
  return `${whole.toString()}.${fraction}`;
}

export function fmtGen(wei, digits = 2) {
  const value = BigInt(wei ?? 0);
  const base = 10n ** BigInt(GEN_DECIMALS);
  const whole = value / base;
  const rest = value % base;
  if (value > 0n && whole === 0n && value < base / 10n ** BigInt(digits)) {
    return '0.' + rest.toString().padStart(GEN_DECIMALS, '0').replace(/0+$/, '') + ' GEN';
  }
  const fraction = Number((rest * 10000n) / base) / 10000;
  const number = Number(whole) + fraction;
  return `${number.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  })} GEN`;
}

export function shortAddr(address = "") {
  if (!address) return "—";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function fmtDate(unix) {
  const seconds = Number(unix || 0);
  if (!seconds) return "—";
  return new Date(seconds * 1000).toLocaleString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function countdown(unix, now = Date.now() / 1000) {
  const seconds = Number(unix || 0);
  if (!seconds) return "—";
  const diff = (seconds - now) * 1000;
  if (diff <= 0) return "passed";
  const hours = Math.floor(diff / 3600000);
  if (hours >= 24) return `${Math.floor(hours / 24)} ${Math.floor(hours / 24) === 1 ? "day" : "days"}`;
  if (hours >= 1) return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  const minutes = Math.max(1, Math.floor(diff / 60000));
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

export const STATUS = {
  draft: {
    label: "Draft",
    hint: "Waiting for the buyer to lock the funds.",
    tone: "quiet",
  },
  funded: {
    label: "Funded",
    hint: "The seller ships the goods, then marks them shipped.",
    tone: "active",
  },
  shipped: {
    label: "Shipped",
    hint: "The buyer checks the goods and confirms receipt.",
    tone: "active",
  },
  completed: {
    label: "Received",
    hint: "Deal done. The seller can withdraw the funds.",
    tone: "good",
  },
  claimed: {
    label: "Disputed",
    hint: "Both sides post evidence. The assessor reads the file.",
    tone: "alert",
  },
  resolved: {
    label: "Verdict",
    hint: "The verdict can be appealed for 3 days.",
    tone: "alert",
  },
  appealed: {
    label: "On appeal",
    hint: "The file is re-read against the first verdict.",
    tone: "alert",
  },
  settled: {
    label: "Settled",
    hint: "Funds are split to match the verdict.",
    tone: "good",
  },
};

export const STEPS = ["draft", "funded", "shipped", "completed"];

export const REASONS = [
  { value: "not_delivered", label: "Never delivered" },
  { value: "not_as_described", label: "Not as described" },
  { value: "damaged", label: "Damaged on arrival" },
  { value: "incomplete", label: "Incomplete" },
  { value: "late_delivery", label: "Shipped late" },
  { value: "buyer_remorse", label: "Buyer changed their mind" },
  { value: "insufficient_evidence", label: "Not enough evidence" },
  { value: "outside_scope", label: "Outside the deal" },
  { value: "other", label: "Other" },
];

export function reasonLabel(code) {
  return REASONS.find((item) => item.value === code)?.label || code;
}

export function statusOf(deal) {
  return STATUS[deal?.status] || { label: deal?.status || "—", hint: "", tone: "quiet" };
}
