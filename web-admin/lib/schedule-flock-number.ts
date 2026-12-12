export const FLOCK_NUMBER_FORMAT_ERROR =
  "The flock number format is incorrect. Enter only the flock number, without the barn code (for example, 123).";
export const FLOCK_NUMBER_REQUIRED_ERROR = "Enter the integrator flock number before scheduling this placement.";

export function parseScheduleFlockNumber(input: string) {
  const value = input.trim();
  if (!/^\d+$/.test(value)) return null;

  const number = Number(value);
  return number > 0 && number <= 2_147_483_647 ? number : null;
}
