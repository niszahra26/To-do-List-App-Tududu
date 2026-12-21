/**
 * Parses a YYYY-MM-DD (or ISO) string into a UTC midnight Date for `@db.Date` columns,
 * preventing local-timezone off-by-one-day shifts.
 */
export function parseDateOnly(dateInput: string): Date {
  const datePart = dateInput.slice(0, 10);
  return new Date(`${datePart}T00:00:00.000Z`);
}
