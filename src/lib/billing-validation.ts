export function validAfm(value: string): boolean {
  if (!/^\d{9}$/.test(value) || value === "000000000") return false;
  const sum = Array.from(value.slice(0, 8)).reduce((acc, digit, i) => acc + Number(digit) * 2 ** (8 - i), 0);
  return (sum % 11) % 10 === Number(value[8]);
}
export function validPostalCode(value: string): boolean { return /^\d{5}$/.test(value); }
export function validPhone(value: string): boolean { return /^\+?[0-9]{10,15}$/.test(value.replace(/[ ()-]/g, "")); }
export function parentBillingComplete(details: { contact_person?: string | null; afm?: string | null; address?: string | null; city?: string | null; postal_code?: string | null; mobile?: string | null } | null): boolean {
  return !!(details?.contact_person?.trim() && details.address?.trim() && details.city?.trim() && validAfm(details.afm?.trim() ?? "") && validPostalCode(details.postal_code?.trim() ?? "") && validPhone(details.mobile?.trim() ?? ""));
}

export type SchoolBillingDetails = { legal_name?: string | null; contact_person?: string | null; afm?: string | null; doy?: string | null; address?: string | null; city?: string | null; postal_code?: string | null; phone?: string | null; contact_email?: string | null };
// Billing completeness is independent of onboarding and consent.
export function schoolBillingComplete(d: SchoolBillingDetails | null): boolean {
  return !!(d?.legal_name?.trim() && d.contact_person?.trim() && d.doy?.trim() && d.address?.trim() && d.city?.trim() && validAfm(d.afm?.trim() ?? "") && validPostalCode(d.postal_code?.trim() ?? "") && validPhone(d.phone?.trim() ?? "") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.contact_email?.trim() ?? ""));
}
