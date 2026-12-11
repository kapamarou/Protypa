import { NextResponse } from "next/server";
import { createSupabaseServerClient, createSupabaseServiceClient, isServiceRoleConfigured } from "@/lib/supabase/server";
import { checkRateLimit, tooManyRequests } from "@/lib/ratelimit";
import { sameOrigin } from "@/lib/account-management.server";

const financialMessage = "Ο λογαριασμός έχει αγορές ή παραστατικά. Για οριστική διαγραφή και ασφαλή διατήρηση των απαραίτητων οικονομικών αρχείων, επικοινωνήστε με τη διαχείριση μέσω της σελίδας Επικοινωνία.";

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Δεν επιτρέπεται η πρόσβαση." }, { status: 403 });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Η υπηρεσία δεν είναι διαθέσιμη." }, { status: 503 });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Συνδεθείτε ξανά." }, { status: 401 });
  if (!isServiceRoleConfigured()) return NextResponse.json({ error: "Η υπηρεσία διαγραφής δεν έχει ρυθμιστεί. Επικοινωνήστε με τη διαχείριση." }, { status: 503 });

  const rl = await checkRateLimit(`account-delete:${user.id}`, 5, 3600);
  if (!rl.allowed) return tooManyRequests();

  try {
    const admin = createSupabaseServiceClient();
    // All historical financial records count, even expired/revoked purchases.
    // RESTRICT FKs in 0032/0033 protect against races with new financial records.
    const [purchases, receipts] = await Promise.all([
      admin.from("purchases").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      admin.from("parent_receipts").select("id", { count: "exact", head: true }).eq("parent_id", user.id),
    ]);
    if (purchases.error || receipts.error || purchases.count == null || receipts.count == null) {
      console.error("account delete preflight", purchases.error?.code ?? "ok", receipts.error?.code ?? "ok");
      return NextResponse.json({ error: "Δεν ήταν δυνατός ο έλεγχος οικονομικών εγγραφών. Επικοινωνήστε με τη διαχείριση.", code: "FINANCIAL_CHECK_FAILED" }, { status: 503 });
    }
    if (purchases.count > 0 || receipts.count > 0) {
      return NextResponse.json({ error: financialMessage, code: "FINANCIAL_RECORDS" }, { status: 409 });
    }
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) {
      // Do not leak database details or personal data into the UI/logs.
      console.error("account delete auth", error.code ?? "unknown", error.status ?? "unknown");
      return NextResponse.json({ error: "Η οριστική διαγραφή δεν ολοκληρώθηκε. Επικοινωνήστε με τη διαχείριση για έλεγχο των συνδεδεμένων εγγραφών.", code: "DELETE_FAILED" }, { status: error.code === "unexpected_failure" ? 409 : 500 });
    }
    return NextResponse.json({ success: true });
  } catch {
    console.error("account delete unexpected failure");
    return NextResponse.json({ error: "Δεν ήταν δυνατή η ολοκλήρωση της διαγραφής. Επικοινωνήστε με τη διαχείριση.", code: "DELETE_FAILED" }, { status: 503 });
  }
}
