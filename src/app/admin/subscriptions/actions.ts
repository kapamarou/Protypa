"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function manageExpiry(year: number, date: string | null, token: string | null) {
  const db = await createSupabaseServerClient();
  if (!db || !Number.isInteger(year) || (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
    return null;
  }
  // The RPC checks auth.uid() against profiles.is_admin on every preview and save.
  const { data, error } = await db.rpc("manage_exam_expiry", {
    y: year, requested: date, confirmation: token,
  });
  if (error || !data) return null;
  return data as { current: string | null; target: string; affected: number;
    active: number; token: string; allowed: boolean };
}
