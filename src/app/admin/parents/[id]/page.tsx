import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AccountDetailsEditor } from "@/components/admin/AccountDetailsEditor";
import { pickAccountDetails, type AccountDetails } from "@/lib/account-details";
export const dynamic = "force-dynamic";
export default async function AdminParentPage({ params }: { params: Promise<{id:string}> }) {
  const { id } = await params;
  const db = await createSupabaseServerClient();
  if (!db) redirect("/signin");
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/signin");
  const { data: actor } = await db.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!actor?.is_admin) redirect("/account");
  const [profile, school, purchases] = await Promise.all([
    db.from("profiles").select("full_name,account_type,is_admin,created_at").eq("id",id).maybeSingle(),
    db.from("schools").select("*").eq("id",id).maybeSingle(),
    db.from("purchases").select("id,expires_at,packages(name_el,package_type)").eq("user_id",id).order("expires_at",{ascending:false}),
  ]);
  if (profile.error || school.error) return <p className="text-red-400">Αδυναμία φόρτωσης λογαριασμού.</p>;
  if (!profile.data || profile.data.account_type !== "parent" || profile.data.is_admin) notFound();
  const initial = pickAccountDetails({ ...school.data, contact_person: school.data?.contact_person ?? profile.data.full_name ?? "" },"parent") as AccountDetails;
  return <div className="space-y-6"><Link href="/admin/parents" className="!text-[#c8ff00] text-xs font-bold">← Γονείς</Link><h1 className="font-display text-3xl text-white">{profile.data.full_name ?? "Γονέας"}</h1>
    <p className="text-sm text-white/65">Εγγραφή: {new Date(profile.data.created_at).toLocaleDateString("el-GR")}</p>
    <Link href={`/admin/parents/${id}/receipts`} className="inline-block !text-[#c8ff00] font-bold text-sm">Διαχείριση αποδείξεων →</Link>
    <AccountDetailsEditor id={id} kind="parent" initial={initial}/>
    <section className="rounded-2xl border border-white/10 p-5 space-y-3"><h2 className="font-bold text-white">Ιστορικό πακέτων</h2>{purchases.error ? <p className="text-red-400">Αδυναμία φόρτωσης αγορών.</p> : !purchases.data?.length ? <p className="text-white/70">Δεν βρέθηκαν αγορές.</p> : purchases.data.map(p => { const pkg = p.packages as unknown as {name_el:string} | null; return <div key={p.id} className="flex flex-wrap justify-between gap-2 text-sm text-white"><span>{pkg?.name_el ?? "Πακέτο"}</span><span>{Date.parse(p.expires_at) > Date.now() ? "Ενεργό" : "Έληξε"} · {new Date(p.expires_at).toLocaleDateString("el-GR")}</span></div>; })}</section>
  </div>;
}
