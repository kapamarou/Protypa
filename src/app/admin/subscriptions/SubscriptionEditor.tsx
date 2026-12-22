"use client";

import { useEffect, useState } from "react";
import { manageExpiry } from "./actions";

type Preview = Awaited<ReturnType<typeof manageExpiry>>;
const fmt = (date: string) => date.split("-").reverse().join("/");
const field = "mt-2 block w-full rounded-xl border border-white/25 bg-[#161623] px-4 py-3 text-white [color-scheme:dark]";
const primary = "rounded-xl bg-[#c8ff00] px-5 py-3 font-bold text-black disabled:opacity-40 cursor-pointer";

export default function SubscriptionEditor({ today }: { today: string }) {
  const base = Number(today.slice(0, 4));
  const [year, setYear] = useState(today > base + "-05-31" ? base + 1 : base);
  const automatic = year + "-05-31";
  const [date, setDate] = useState("");
  const [info, setInfo] = useState<Preview>(null);
  const [proposal, setProposal] = useState<Preview>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    manageExpiry(year, null, null).catch(() => null).then(result => {
      if (cancelled) return;
      setInfo(result);
      setDate(result?.current ?? "");
      if (!result) setMessage("Δεν φορτώθηκαν οι ρυθμίσεις. Ελέγξτε την πρόσβαση και την εγκατάσταση της ενημέρωσης 0037.");
      setBusy(false);
    });
    return () => { cancelled = true; };
  }, [year, revision]);

  function reload() {
    setProposal(null);
    setInfo(null);
    setBusy(true);
    setRevision(n => n + 1);
  }

  async function submit(confirm: boolean) {
    if (busy || (confirm && !proposal)) return;
    setBusy(true);
    setMessage("");
    const result = await manageExpiry(year, date || null, confirm ? proposal!.token : null).catch(() => null);
    if (!result) {
      setMessage("Δεν επιβεβαιώθηκε η αλλαγή. Ελέγξτε τις τρέχουσες τιμές και κάντε νέα προεπισκόπηση.");
      reload();
    } else if (confirm) {
      setMessage("Αποθηκεύτηκε η λήξη " + fmt(result.target) + ". Συνδρομές που ενημερώθηκαν: " + result.affected);
      reload();
    } else {
      setProposal(result);
      setBusy(false);
    }
  }

  return <div className="space-y-5 rounded-2xl border border-white/15 bg-white/5 p-5 sm:p-8">
    <label className="block">Εξεταστική περίοδος
      <select className={field} disabled={busy} value={year} onChange={e => {
        setYear(Number(e.target.value)); setMessage(""); reload();
      }}>
        {[base, base+1].map(y => <option key={y} value={y}>{y-1} – {y}</option>)}
      </select>
    </label>
    <div role="status" className="text-sm text-[#c8ff00]">{busy ? "Παρακαλώ περιμένετε…" : message}</div>
    {!busy && !info && <button className={primary} onClick={reload}>Δοκιμή ξανά</button>}
    {info && <>
      <div className="grid gap-3 sm:grid-cols-2">
        <p>Τρέχουσα ρύθμιση<strong className="block text-xl">{fmt(info.current ?? automatic)}</strong>{info.current ? "Χειροκίνητη" : "Αυτόματη"}</p>
        <p>Ενεργές συνδρομές<strong className="block text-xl">{info.active}</strong></p>
      </div>
      <label className="block">Χειροκίνητη λήξη (προαιρετική)
        <input className={field} type="date" disabled={busy} value={date}
          min={today > year+"-05-01" ? today : year+"-05-01"} max={year+"-06-30"}
          onChange={e => { setDate(e.target.value); setProposal(null); setMessage(""); }} />
      </label>
      <p className="text-sm text-white/75">Επιλέξτε ημέρα τον Μάιο ή τον Ιούνιο. Η αλλαγή αφορά μόνο ενεργές και νέες συνδρομές αυτής της περιόδου. Δεν επανενεργοποιεί ληγμένες ή ακυρωμένες συνδρομές. Από 1 Ιουνίου οι νέες αγορές ανήκουν στην επόμενη περίοδο.</p>
      <div className="flex flex-wrap gap-3">
        <button className={primary} disabled={busy || (date || automatic) < today || (date || automatic) > year+"-06-30" || (date || automatic) < year+"-05-01"} onClick={() => submit(false)}>Προεπισκόπηση αλλαγής</button>
        <button className="rounded-xl border border-white/25 px-4 py-2 disabled:opacity-40" disabled={busy || automatic < today} onClick={() => {
          setDate(""); setProposal(null); setMessage("Επιλέχθηκε η αυτόματη λήξη. Πατήστε προεπισκόπηση για να συνεχίσετε.");
        }}>Επαναφορά στις {fmt(automatic)}</button>
      </div>
      {proposal && <div className="space-y-4 rounded-xl border border-[#c8ff00]/50 p-4" aria-live="polite">
        <p>Νέα λήξη <strong>{fmt(proposal.target)}</strong> ({date ? "χειροκίνητη" : "αυτόματη"})</p>
        {proposal.target < automatic && <p>Μετά από αυτή την ημερομηνία, οι νέες αγορές θα ανήκουν στην επόμενη περίοδο.</p>}
        <p>Θα αλλάξει η λήξη σε <strong>{proposal.affected} από {proposal.active}</strong> ενεργές συνδρομές.</p>
        <button className={primary} disabled={busy || !proposal.allowed} onClick={() => submit(true)}>Επιβεβαίωση και αποθήκευση</button>
        <button className="ml-3 p-2" disabled={busy} onClick={() => setProposal(null)}>Ακύρωση</button>
      </div>}
    </>}
  </div>;
}
