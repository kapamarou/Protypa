import { z } from "zod";

import { validAfm, validPostalCode, validPhone } from "./billing-validation";
const text = (label: string) => z.string({ error: "Μη έγκυρο κείμενο." }).trim().max(250, `${label}: επιτρέπονται έως 250 χαρακτήρες.`).nullable().transform(v => v || null).optional();
const email = (label: string) => z.string({ error: `${label}: μη έγκυρο email.` }).trim().max(254, `${label}: επιτρέπονται έως 254 χαρακτήρες.`).refine(v => !v || z.email().safeParse(v).success, `${label}: μη έγκυρο email.`).nullable().transform(v => v || null).optional();
const name = z.string({ error: "Συμπληρώστε το ονοματεπώνυμο." }).trim().min(1, "Συμπληρώστε το ονοματεπώνυμο.").max(250, "Ονοματεπώνυμο: επιτρέπονται έως 250 χαρακτήρες.").optional();
const phone = (label: string) => text(label).refine(v => !v || validPhone(v), `${label}: χρησιμοποιήστε 10–15 ψηφία.`);
export const accountDetailsSchema = z.object({
  contact_person: name, contact_email: email("Email επικοινωνίας / υπευθύνου"), mobile: phone("Κινητό"),
  legal_name: text("Επωνυμία"), trade_name: text("Διακριτικός τίτλος"), address: text("Διεύθυνση"),
  postal_code: text("Ταχυδρομικός κώδικας").refine(v => !v || validPostalCode(v), "Ο ταχυδρομικός κώδικας πρέπει να έχει 5 ψηφία."), city: text("Πόλη"),
  region: text("Περιοχή / Νομός"), phone: phone("Τηλέφωνο φροντιστηρίου"), school_email: email("Email φροντιστηρίου"), doy: text("ΔΟΥ"),
  afm: text("ΑΦΜ").refine(v => !v || validAfm(v), "Μη έγκυρος ΑΦΜ: ελέγξτε τα 9 ψηφία."),
  subjects: z.array(z.enum(["greek", "math", "bundle"], { error: "Μη έγκυρο μάθημα." }), { error: "Μη έγκυρα μαθήματα." }).max(3, "Επιτρέπονται έως 3 επιλογές.").optional(),
  marketing_opt_in: z.boolean({ error: "Μη έγκυρη επιλογή ενημερώσεων." }).optional(),
}, { error: "Μη έγκυρα στοιχεία." }).strict();
export type AccountDetails = z.input<typeof accountDetailsSchema>;

export const parentFields = ["contact_person", "contact_email", "mobile", "address", "postal_code", "city", "region", "afm", "doy", "marketing_opt_in"] as const;
export const schoolFields = [...parentFields, "legal_name", "trade_name", "phone", "school_email", "subjects"] as const;
export function pickAccountDetails(data: Record<string, unknown>, kind: "parent" | "school") {
  return Object.fromEntries((kind === "parent" ? parentFields : schoolFields).filter(k => data[k] !== undefined).map(k => [k, data[k]]));
}

// Preserve PATCH semantics for existing incomplete profiles, but do not accept explicit clearing of the school AFM.
export function schoolAfmPatchError(fields: Record<string, unknown>): string | null {
  return Object.prototype.hasOwnProperty.call(fields, "afm") && (typeof fields.afm !== "string" || !validAfm(fields.afm.trim())) ? "ΑΦΜ: συμπληρώστε έγκυρο ΑΦΜ φροντιστηρίου (υποχρεωτικό)." : null;
}

// An untouched/empty AFM on a legacy school profile is not a request to clear it.
// Never omit an attempted clear of a previously non-empty AFM.
export function profileFormPatch(data: Record<string, unknown>, kind: "parent" | "school", originalAfm: string | null | undefined) {
  const fields = pickAccountDetails(data, kind);
  if (kind === "school" && !originalAfm?.trim() && typeof fields.afm === "string" && !fields.afm.trim()) {
    delete fields.afm;
  }
  return fields;
}
