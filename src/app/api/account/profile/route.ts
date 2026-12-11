import { accountActor, fail, sameOrigin, saveAccount } from "@/lib/account-management.server";
export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return fail("Δεν επιτρέπεται η πρόσβαση.", 403);
  const actor = await accountActor();
  if (!actor) return fail("Συνδεθείτε ξανά.", 401);
  const kind = actor.profile.account_type;
  if (kind !== "parent" && kind !== "school") return fail("Μη έγκυρος τύπος λογαριασμού.");
  return saveAccount(req, actor.user.id, kind);
}
