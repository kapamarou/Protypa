import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ReceiptManager } from "../../../parents/[id]/receipts/ReceiptManager";
export const dynamic = "force-dynamic";
export default async function Page({params}: {params: Promise<{id:string}>}) {
  const {id} = await params;
  const db = await createSupabaseServerClient();
  if (!db) redirect("/signin");
  const {data:{user}} = await db.auth.getUser();
  if (!user) redirect("/signin");
  const {data:me} = await db.from("profiles").select("is_admin").eq("id",user.id).maybeSingle();
  if (!me?.is_admin) redirect("/account");
  const {data:parent} = await db.from("profiles").select("full_name").eq("id",id).eq("account_type","school").maybeSingle();
  if (!parent) notFound();
  const {data,error} = await db.from("parent_receipts").select("id,file_name,receipt_date,amount,description").eq("parent_id",id).order("receipt_date",{ascending:false}).order("created_at",{ascending:false});
  return <div className="space-y-6"><Link href="/admin/schools" className="!text-[#c8ff00] text-xs font-bold">← Φροντιστήρια</Link><h1 className="font-display text-3xl text-white">Τιμολόγια · {parent.full_name ?? "Φροντιστήριο"}</h1>{error ? <p className="text-red-400">Αδυναμία φόρτωσης τιμολογίων. Ελέγξτε τη migration.</p> : <ReceiptManager parentId={id} kind="school" receipts={data ?? []}/>}</div>;
}
