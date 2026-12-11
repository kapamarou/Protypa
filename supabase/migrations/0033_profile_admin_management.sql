-- Admins can read purchases, but ordinary users retain the existing owner-only rule.
begin;
drop policy if exists "admin read purchases" on public.purchases;
create policy "admin read purchases" on public.purchases for select to authenticated
using (public.current_user_is_admin());

-- Keep financial records from being removed by cascading auth-user deletion.
-- Existing parent_receipts already restrict deletion via profiles.
alter table public.purchases drop constraint if exists purchases_user_id_fkey;
alter table public.purchases add constraint purchases_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete restrict;

-- Single transaction for billing details and the associated profile name/status.
-- Only trusted server code may call this function. The API checks ownership/admin.
create or replace function public.save_account_details(target_id uuid, fields jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  account_kind text;
  details public.schools%rowtype;
  display_name text;
  previous_name text;
begin
  select account_type, full_name into strict account_kind, previous_name from public.profiles where id = target_id for update;
  if account_kind not in ('parent', 'school') then raise exception 'Invalid account type'; end if;
  select * into details from public.schools where id = target_id;
  if not found and account_kind = 'parent' then
    details.contact_person := previous_name;
    details.legal_name := previous_name;
    details.trade_name := previous_name;
  end if;
  details := jsonb_populate_record(details, fields);
  if account_kind = 'parent' and fields ? 'contact_person' then
    details.legal_name := details.contact_person;
    details.trade_name := details.contact_person;
  end if;
  insert into public.schools (id, legal_name, trade_name, address, postal_code, city, region, phone, mobile, school_email, contact_person, contact_email, afm, doy, subjects, marketing_opt_in)
  values (target_id, details.legal_name, details.trade_name, details.address, details.postal_code, details.city, details.region, details.phone, details.mobile, details.school_email, details.contact_person, details.contact_email, details.afm, details.doy, coalesce(details.subjects, '{}'), coalesce(details.marketing_opt_in, false))
  on conflict (id) do update set
    legal_name = excluded.legal_name, trade_name = excluded.trade_name, address = excluded.address,
    postal_code = excluded.postal_code, city = excluded.city, region = excluded.region,
    phone = excluded.phone, mobile = excluded.mobile, school_email = excluded.school_email,
    contact_person = excluded.contact_person, contact_email = excluded.contact_email,
    afm = excluded.afm, doy = excluded.doy, subjects = excluded.subjects, marketing_opt_in = excluded.marketing_opt_in;
  display_name := nullif(btrim(coalesce(details.contact_person, '')), '');
  update public.profiles set full_name = coalesce(display_name, full_name),
    onboarding_complete = onboarding_complete or (
      details.terms_accepted_at is not null and
      case when account_kind = 'parent' then display_name is not null
      else nullif(btrim(coalesce(details.legal_name, '')), '') is not null
       and nullif(btrim(coalesce(details.trade_name, '')), '') is not null
       and nullif(btrim(coalesce(details.afm, '')), '') is not null
       and nullif(btrim(coalesce(details.doy, '')), '') is not null
       and nullif(btrim(coalesce(details.city, '')), '') is not null end
    ) where id = target_id;
end;
$$;
revoke all on function public.save_account_details(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.save_account_details(uuid,jsonb) to service_role;
commit;
