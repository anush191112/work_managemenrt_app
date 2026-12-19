/** Format an ISO calendar date for display without changing the stored value. */
export function formatDisplayDate(value: string | null | undefined): string {
  if (!value) return "-";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}-${match[2]}-${match[1].slice(-2)}` : value;
}
