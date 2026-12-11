-- Shared private document records, preserving the legacy table/bucket names.
-- The owner is still parent_id = auth.uid(), including school accounts.
begin;
 drop policy if exists "receipts owner or admin read" on public.parent_receipts;
 create policy "receipts owner or admin read" on public.parent_receipts
 for select to authenticated using (public.current_user_is_admin() or
 (parent_id = auth.uid() and public.current_user_account_type() in ('parent', 'school')));
-- Validate school AFM even on direct writes, including the existing onboarding upsert.
-- Legacy invalid/missing values may remain unchanged while other fields are repaired.
-- New incomplete records are allowed for progressive profile setup; they cannot pass checkout.
create or replace function public.guard_school_afm()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  kind text;
  total integer := 0;
  i integer;
  v text := btrim(coalesce(new.afm, ''));
begin
  select account_type into kind from public.profiles where id = new.id;
  if kind is distinct from 'school' then return new; end if;
  if tg_op = 'UPDATE' then
    if new.afm is not distinct from old.afm then return new; end if;
  elsif new.afm is null then
    return new;
  end if;
  if v !~ '^[0-9]{9}$' or v = '000000000' then
    raise exception using errcode = '23514', message = 'Invalid school AFM';
  end if;
  for i in 1..8 loop
    total := total + substring(v from i for 1)::integer * (1 << (9-i));
  end loop;
  if (total % 11) % 10 <> substring(v from 9 for 1)::integer then
    raise exception using errcode = '23514', message = 'Invalid school AFM';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_school_afm on public.schools;
create trigger guard_school_afm after insert or update of afm on public.schools
for each row execute function public.guard_school_afm();
commit;
