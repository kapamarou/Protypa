import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AdminSchoolsPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/signin");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/signin");
  const { data: actor } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!actor?.is_admin) redirect("/account");

  // Profiles are the source of truth for account type. Parents also use schools for billing.
  const { data: profiles, error: profilesError } = await supabase.from("profiles")
    .select("id, full_name, onboarding_complete, created_at")
    .eq("account_type", "school").eq("is_admin", false)
    .order("created_at", { ascending: false }).limit(2000);
  const { data: schoolRows, error: schoolsError } = profiles?.length
    ? await supabase.from("schools").select("id, trade_name, legal_name, city, region, phone, afm, subjects, created_at, terms_accepted_at").in("id", profiles.map(p => p.id))
    : { data: [], error: null };
  const error = profilesError ?? schoolsError;
  const schoolMap = new Map((schoolRows ?? []).map(s => [s.id, s]));
  const profileMap = Object.fromEntries((profiles ?? []).map(p => [p.id, p]));
  const schools = (profiles ?? []).map(p => ({ ...schoolMap.get(p.id), id: p.id, created_at: p.created_at, subjects: schoolMap.get(p.id)?.subjects ?? [] }));

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[10px] font-bold tracking-[0.25em] uppercase text-white/80 mb-2">Admin</div>
        <h1 className="font-display text-3xl text-white">Φροντιστήρια</h1>
        <p className="mt-1 text-sm text-white">{schools?.length ?? 0} εγγεγραμμένα</p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-12 text-center">
          <p className="text-red-400 text-sm font-bold">Σφάλμα φόρτωσης</p>
          <p className="text-white/55 text-xs mt-1">{error.message}</p>
        </div>
      ) : !schools || schools.length === 0 ? (
        <div className="rounded-2xl border border-white/10 p-12 text-center">
          <p className="text-white/80 text-sm">Δεν υπάρχουν φροντιστήρια ακόμα.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-white/5">
                {["Φροντιστήριο", "Τοποθεσία", "ΑΦΜ", "Μαθήματα", "Ολοκλήρωση εγγραφής", "Εγγραφή", "Ενέργειες"].map((h) => (
                  <th key={h} className="text-left px-5 py-3 text-[10px] font-bold tracking-wider uppercase text-white/80 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {schools.map((s, i) => {
                const profile = profileMap[s.id] ?? null;
                const complete = profile?.onboarding_complete ?? false;
                return (
                  <tr key={s.id} className={`border-b border-white/5 ${i % 2 === 0 ? "bg-white/[0.015]" : ""}`}>
                    <td className="px-5 py-4">
                      <div className="font-medium text-white">{s.trade_name || s.legal_name || profile?.full_name || "—"}</div>
                      {s.legal_name && s.trade_name && (
                        <div className="text-xs text-white/80 mt-0.5">{s.legal_name}</div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-white">{[s.city, s.region].filter(Boolean).join(", ") || "—"}</td>
                    <td className="px-5 py-4 text-white font-mono text-xs">{s.afm ?? "—"}</td>
                    <td className="px-5 py-4">
                      <div className="flex gap-1 flex-wrap">
                        {(s.subjects as string[]).map((sub) => (
                          <span key={sub} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#056ef5]/20 text-[#056ef5]">
                            {sub === "greek" ? "Γλώσσα" : sub === "math" ? "Μαθηματικά" : sub}
                          </span>
                        ))}
                        {(s.subjects as string[]).length === 0 && <span className="text-white/80">—</span>}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span title="Ολοκλήρωση αρχικής εγγραφής και αποδοχή όρων — όχι κατάσταση συνδρομής" className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full ${
                        complete
                          ? "bg-green-500/15 text-green-400"
                          : "bg-yellow-500/15 text-yellow-400"
                      }`}>
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {complete ? "Ολοκληρωμένη εγγραφή" : "Εκκρεμεί η εγγραφή"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-white/80 text-xs">
                      {new Date(s.created_at).toLocaleDateString("el-GR")}
                    </td>
                    <td className="px-5 py-4">
                      <Link
                        href={`/admin/schools/${s.id}`}
                        className="inline-flex whitespace-nowrap rounded-lg border border-white/20 px-3 py-2 text-xs font-bold !text-[#c8ff00] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#c8ff00]"
                      >
                        Προβολή / επεξεργασία →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
