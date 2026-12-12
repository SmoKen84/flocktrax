export function getLastCatchNight(placement: {
  active_end: string | null;
  last_catch_previous_end: string | null;
}) {
  if (!placement.last_catch_previous_end || !placement.active_end) return null;

  const night = new Date(`${placement.active_end}T00:00:00Z`);
  night.setUTCDate(night.getUTCDate() - 1);
  return night.toISOString().slice(0, 10);
}
