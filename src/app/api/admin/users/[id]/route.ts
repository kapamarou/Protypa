import { NextResponse } from "next/server";
import { accountActor, fail, sameOrigin, saveAccount } from "@/lib/account-management.server";
import { createSupabaseServiceClient, isServiceRoleConfigured } from "@/lib/supabase/server";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = { params: Promise<{ id: string }> };
async function target(req: Request, context: Context) {
  const actor = sameOrigin(req) ? await accountActor() : null;
  if (!actor?.profile.is_admin) return { response: fail("Δεν επιτρέπεται η πρόσβαση.", 403) } as const;
  if (!isServiceRoleConfigured()) return { response: fail("Η υπηρεσία δεν έχει ρυθμιστεί.", 503) } as const;
  const { id } = await context.params;
  if (!uuid.test(id) || id === actor.user.id) return { response: fail("Μη επιτρεπόμενος λογαριασμός.") } as const;
  const db = createSupabaseServiceClient();
  const { data: profile, error } = await db.from("profiles").select("is_admin,account_type").eq("id", id).maybeSingle();
  if (error) return { response: fail("Αδυναμία ανάγνωσης λογαριασμού.", 500) } as const;
  if (!profile || profile.is_admin || (profile.account_type !== "parent" && profile.account_type !== "school")) return { response: fail("Ο λογαριασμός δεν είναι διαθέσιμος για διαχείριση.", 404) } as const;
  return { id, db, kind: profile.account_type as "parent" | "school" } as const;
}
export async function PATCH(req: Request, context: Context) {
  const t = await target(req, context);
  if (t.response) return t.response;
  return saveAccount(req, t.id, t.kind);
}
export async function DELETE(req: Request, context: Context) {
  const t = await target(req, context);
  if (t.response) return t.response;
  const body = await req.json().catch(() => null);
  if (body?.confirmation !== t.id) return fail("Απαιτείται επιβεβαίωση διαγραφής.");
  const [purchases, receipts] = await Promise.all([
    t.db.from("purchases").select("id", { count: "exact", head: true }).eq("user_id", t.id),
    t.db.from("parent_receipts").select("id", { count: "exact", head: true }).eq("parent_id", t.id),
  ]);
  if (purchases.error || receipts.error || purchases.count === null || receipts.count === null) return fail("Δεν ήταν δυνατός ο έλεγχος οικονομικών εγγραφών.", 503);
  if (purchases.count || receipts.count) return fail("Ο λογαριασμός έχει αγορές ή παραστατικά και δεν μπορεί να διαγραφεί από εδώ.", 409);
  const { error } = await t.db.auth.admin.deleteUser(t.id);
  if (error) { console.error("admin delete account", error.code); return fail("Η διαγραφή απέτυχε. Ελέγξτε τυχόν συνδεδεμένα δεδομένα.", 409); }
  return NextResponse.json({ ok: true });
}
