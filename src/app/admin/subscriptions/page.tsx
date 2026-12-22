import { connection } from "next/server";
import SubscriptionEditor from "./SubscriptionEditor";

export default async function SubscriptionsPage() {
  await connection();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Athens" }).format(new Date());
  return <section className="mx-auto max-w-3xl px-4 py-10 text-white">
    <h1 className="text-3xl font-bold">Συνδρομές</h1>
    <p className="mt-3 mb-7 text-white/75">Η πρόσβαση λήγει αυτόματα στις 31 Μαΐου κάθε εξεταστικής περιόδου, στο τέλος της ημέρας (ώρα Ελλάδας).</p>
    <SubscriptionEditor today={today} />
  </section>;
}
