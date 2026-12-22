// Access includes the final day of May in Athens (UTC+3 in May).
// Keep the cutoff tied to the checkout timestamp, including on Stripe retries.
export function examExpiry(anchorMs: number): string {
  const year = new Date(anchorMs).getUTCFullYear();
  const end = (y: number) => Date.parse(`${y}-05-31T23:59:59.999+03:00`);
  return new Date(anchorMs <= end(year) ? end(year) : end(year + 1)).toISOString();
}
