"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { pickAccountDetails, type AccountDetails } from "@/lib/account-details";
const fields = [
  ["contact_person", "Ονοματεπώνυμο / Υπεύθυνος"], ["contact_email", "Email επικοινωνίας"], ["mobile", "Κινητό"],
  ["address", "Διεύθυνση"], ["postal_code", "ΤΚ"], ["city", "Πόλη"], ["region", "Περιοχή"], ["afm", "ΑΦΜ"], ["doy", "ΔΟΥ"],
  ["legal_name", "Επωνυμία"], ["trade_name", "Διακριτικός τίτλος"], ["phone", "Τηλέφωνο"], ["school_email", "Email φροντιστηρίου"],
] as const;
export function AccountDetailsEditor({ id, kind, initial, protectedAccount = false }: { id: string; kind: "parent" | "school"; initial: AccountDetails; protectedAccount?: boolean }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState<Record<string, unknown>>({});
  async function submit(method: "PATCH" | "DELETE") {
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await fetch(`/api/admin/users/${id}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(method === "DELETE" ? { confirmation: id } : pickAccountDetails(dirty, kind)) });
      const result = await res.json();
      if (!res.ok) { setError(result.error ?? "Η ενέργεια απέτυχε."); return; }
      if (method === "DELETE") { router.replace(kind === "parent" ? "/admin/parents" : "/admin/schools"); router.refresh(); return; }
      setNotice("Οι αλλαγές αποθηκεύτηκαν."); setDirty({}); router.refresh();
    } catch { setError("Σφάλμα σύνδεσης. Δοκιμάστε ξανά."); }
    finally { setBusy(false); }
  }
  if (protectedAccount) return null;
  return <section className="rounded-2xl border border-white/15 bg-white/5 p-5 space-y-4">
    <div className="flex flex-wrap gap-3 justify-between items-center"><h2 className="font-bold text-white">Διαχείριση λογαριασμού</h2><button type="button" className="rounded-lg border border-white/25 px-4 py-2 text-[#c8ff00] font-bold text-sm" onClick={() => setEditing(!editing)} disabled={busy}>{editing ? "Κλείσιμο" : "Επεξεργασία στοιχείων"}</button></div>
    {editing && <form className="space-y-4" onSubmit={e => { e.preventDefault(); void submit("PATCH"); }}>
      <fieldset disabled={busy} className="grid sm:grid-cols-2 gap-4">
        {fields.slice(0, kind === "parent" ? 9 : fields.length).map(([key,label]) => <label key={key} className="text-xs text-white/80 block">{label}<input type={key.includes("email") ? "email" : "text"} value={data[key] ?? ""} onChange={e => { const value = e.target.value; setData(prev => ({ ...prev, [key]: value })); setDirty(prev => ({ ...prev, [key]: value })); }} className="mt-1 block w-full rounded-lg border border-white/20 bg-[#15151b] text-white px-3 py-2.5 text-sm focus:outline-2 focus:outline-[#c8ff00]" /></label>)}
      </fieldset>
      <button disabled={busy || !Object.keys(dirty).length} type="submit" className="rounded-lg bg-[#c8ff00] text-[#0a0a0f] font-bold px-4 py-2 text-sm disabled:opacity-50">{busy ? "Επεξεργασία…" : "Αποθήκευση αλλαγών"}</button>
    </form>}
    <div className="border-t border-white/10 pt-4"><button type="button" disabled={busy} onClick={() => setConfirm(!confirm)} className="text-red-400 text-sm font-bold">{confirm ? "Ακύρωση διαγραφής" : "Διαγραφή λογαριασμού"}</button>{confirm && <div className="mt-3 space-y-2"><p className="text-sm text-white/80">Η διαγραφή είναι οριστική. Λογαριασμοί με αγορές ή παραστατικά προστατεύονται.</p><button disabled={busy} type="button" onClick={() => void submit("DELETE")} className="bg-red-700 text-white rounded-lg px-4 py-2 text-sm font-bold">Επιβεβαίωση οριστικής διαγραφής</button></div>}</div>
    {notice && <p role="status" className="text-green-400 text-sm">{notice}</p>}{error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
  </section>;
}
