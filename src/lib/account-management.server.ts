import "server-only";
import { NextResponse } from "next/server";
import { createSupabaseServerClient, createSupabaseServiceClient, isServiceRoleConfigured } from "@/lib/supabase/server";
import { accountDetailsSchema, pickAccountDetails, schoolAfmPatchError } from "@/lib/account-details";

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  return req.headers.get("sec-fetch-site") === "same-origin" || origin === new URL(req.url).origin;
}
export async function accountActor() {
  const db = await createSupabaseServerClient();
  if (!db) return null;
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return null;
  const { data: profile, error: profileError } = await db.from("profiles").select("is_admin,account_type").eq("id", user.id).maybeSingle();
  return !profileError && profile ? { user, profile } : null;
}
export async function saveAccount(req: Request, id: string, kind: "parent" | "school") {
  if (!isServiceRoleConfigured()) return fail("Η υπηρεσία αποθήκευσης δεν έχει ρυθμιστεί.", 503);
  let body: unknown;
  try { body = await req.json(); } catch { return fail("Μη έγκυρα στοιχεία."); }
  const parsed = accountDetailsSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.code === "unrecognized_keys" ? "Μη επιτρεπόμενα πεδία." : parsed.error.issues[0]?.message ?? "Μη έγκυρα στοιχεία.");
  const fields = pickAccountDetails(parsed.data, kind);
  if (Object.keys(fields).length !== Object.keys(parsed.data).length || !Object.keys(fields).length) return fail("Μη επιτρεπόμενα πεδία.");
  const afmError = kind === "school" ? schoolAfmPatchError(fields) : null;
  if (afmError) return fail(afmError);
  const db = createSupabaseServiceClient();
  const { error } = await db.rpc("save_account_details", { target_id: id, fields });
  if (error?.code === "23514" && error.message === "Invalid school AFM") return fail("ΑΦΜ: συμπληρώστε έγκυρο ΑΦΜ φροντιστηρίου (υποχρεωτικό).");
  if (error) { console.error("save_account_details", { code: error.code, category: error.code === "42703" ? "undefined_column" : error.code === "23502" ? "not_null_violation" : error.code === "23505" ? "unique_violation" : "database_error" }); return fail("Η αποθήκευση απέτυχε. Ελέγξτε τη σύνδεση ή επικοινωνήστε με τον διαχειριστή.", 500); }
  return NextResponse.json({ ok: true });
}
