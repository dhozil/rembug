export function claimWindowSeconds(value) {
  if (value === null || value === undefined || value === "") return null;
  const seconds = Number(value);
  return Number.isSafeInteger(seconds) && seconds >= 300 && seconds <= 1209600 ? seconds : null;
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
