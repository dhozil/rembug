export function claimWindowSeconds(value) {
  if (value === null || value === undefined || value === "") return null;
  const seconds = Number(value);
  return Number.isSafeInteger(seconds) && seconds >= 300 && seconds <= 1209600 ? seconds : null;
}

// This immutable legacy deployment predates get_stats.claim_window_seconds.
// Its deployed release/claim guards use CLAIM_WINDOW_SECONDS = 14 * 24 * 3600.
const LEGACY_FIXED_WINDOW_ADDRESS = "0x59f76546569a9e8f8e9390222837c329c3210716";
export function configuredClaimWindow(stats, address) {
  if (stats?.claim_window_seconds !== undefined) return claimWindowSeconds(stats.claim_window_seconds);
  return stats && address?.toLowerCase() === LEGACY_FIXED_WINDOW_ADDRESS ? 1209600 : null;
}

export function claimDeadline(deal, windowSeconds) {
  const seconds = claimWindowSeconds(windowSeconds);
  const shippedAt = Number(deal?.shipped_at);
  return seconds !== null && Number.isSafeInteger(shippedAt) && shippedAt > 0
    ? shippedAt + seconds : null;
}

export function canReleaseEscrow(deal, windowSeconds, now) {
  const deadline = claimDeadline(deal, windowSeconds);
  return deal?.status === "shipped" && !Number(deal.claimed_at || 0)
    && deadline !== null && now > deadline;
}

export function claimWindowLabel(seconds) {
  if (claimWindowSeconds(seconds) === null) return "Unavailable";
  for (const [unit, size] of [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]]) {
    if (seconds % size === 0) {
      const count = seconds / size;
      return `${count} ${unit}${count === 1 ? "" : "s"}`;
    }
  }
}
