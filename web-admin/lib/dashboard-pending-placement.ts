type PendingPlacement = {
  lifecycle_stage: string | null;
  date_removed: string | null;
  active_start?: string | null;
  active_end?: string | null;
};

type PendingFlock = {
  date_placed: string | null;
  max_date: string | null;
  is_complete: boolean | null;
};

// Keep a missed arrival visible during its placement window. Legacy scheduled
// rows whose entire window has expired must not take over an empty barn tile.
export function isPendingDashboardPlacement(
  placement: PendingPlacement,
  flock: PendingFlock | undefined,
  today: string,
) {
  if (
    !["scheduled", "awaiting_arrival"].includes(placement.lifecycle_stage ?? "") ||
    placement.date_removed ||
    flock?.is_complete
  ) return false;

  const start = placement.active_start ?? flock?.date_placed;
  if (!start) return false;
  const end = placement.active_end ?? flock?.max_date;
  return start >= today || Boolean(end && end >= today);
}
