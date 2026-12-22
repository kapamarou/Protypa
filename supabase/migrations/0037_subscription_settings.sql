begin;
create table public.subscription_settings (
  exam_year integer primary key,
  override_date date not null,
  updated_at timestamptz not null default now(),
  updated_by uuid not null,
  check (override_date between make_date(exam_year,5,1) and make_date(exam_year,6,30))
);
alter table public.subscription_settings enable row level security;
revoke all on public.subscription_settings from public, anon, authenticated;
alter table public.purchases add column exam_year integer;

-- Tag existing annual records only. No access dates change until admin confirmation.
update public.purchases p set exam_year =
  extract(year from (p.purchased_at at time zone 'Europe/Athens') + interval '7 months')::int
from public.packages k where k.id=p.package_id and k.duration_days=365
  and p.revoked_at is null and p.expires_at>now() and p.purchased_at<=now()
  and (abs(extract(epoch from (p.expires_at-p.purchased_at))-365*86400)<86400
    or (p.expires_at at time zone 'Europe/Athens')::date =
       make_date(extract(year from (p.purchased_at at time zone 'Europe/Athens') + interval '7 months')::int,5,31));
create index purchases_exam_expiry on public.purchases(exam_year,expires_at) where revoked_at is null;

create function public.assign_exam_expiry() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d date := (new.purchased_at at time zone 'Europe/Athens')::date;
  deadline date;
begin
  if new.stripe_session_id is null or new.revoked_at is not null or
     not exists(select 1 from public.packages where id=new.package_id and duration_days=365)
  then return new; end if;
  perform pg_advisory_xact_lock(370037);
  new.exam_year := extract(year from d + interval '7 months')::int;
  select override_date into deadline from public.subscription_settings where exam_year=new.exam_year;
  -- June starts a new intake even if the previous intake had an extension.
  if d > deadline then
    new.exam_year := new.exam_year+1;
    select override_date into deadline from public.subscription_settings where exam_year=new.exam_year;
  end if;
  new.expires_at := ((coalesce(deadline,make_date(new.exam_year,5,31))+1)::timestamp
    at time zone 'Europe/Athens') - interval '1 millisecond';
  return new;
end $$;
revoke all on function public.assign_exam_expiry() from public, anon, authenticated;
create trigger assign_exam_expiry before insert on public.purchases
for each row execute function public.assign_exam_expiry();

-- A NULL date restores automatic expiry. NULL token always previews.
create function public.manage_exam_expiry(y int, requested date, confirmation text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Athens')::date;
  target date := coalesce(requested,make_date(y,5,31));
  deadline timestamptz := ((target+1)::timestamp at time zone 'Europe/Athens')-interval '1 millisecond';
  previous date;
  affected int;
  active_count int;
  token text;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and is_admin is true)
    then raise exception 'forbidden' using errcode='42501'; end if;
  if y is null or y not between extract(year from today) and extract(year from today)+1
    or target not between make_date(y,5,1) and make_date(y,6,30)
    then raise exception 'invalid season'; end if;
  perform pg_advisory_xact_lock(370037);
  select override_date into previous from public.subscription_settings where exam_year=y;
  if confirmation is not null then
    perform 1 from public.purchases where exam_year=y and revoked_at is null and expires_at>now() for update;
  end if;
  select count(*), count(*) filter(where expires_at<>deadline),
    md5(jsonb_build_array(y,requested,previous,jsonb_agg(jsonb_build_array(id,expires_at) order by id))::text)
    into active_count,affected,token
    from public.purchases where exam_year=y and revoked_at is null and expires_at>now();
  if confirmation is not null then
    if target<today then raise exception 'past deadline'; end if;
    if confirmation<>token then raise exception 'stale preview'; end if;
    if requested is null then
      delete from public.subscription_settings where exam_year=y;
    else
      insert into public.subscription_settings(exam_year,override_date,updated_by)
        values(y,requested,auth.uid())
        on conflict(exam_year) do update set override_date=excluded.override_date,
          updated_at=now(),updated_by=excluded.updated_by;
    end if;
    update public.purchases set expires_at=deadline where exam_year=y and revoked_at is null
      and expires_at>now() and expires_at<>deadline;
  end if;
  return jsonb_build_object('current',previous,'target',target,'affected',affected,
    'active',active_count,'token',token,'allowed',target>=today);
end $$;
revoke all on function public.manage_exam_expiry(int,date,text) from public, anon;
grant execute on function public.manage_exam_expiry(int,date,text) to authenticated;
commit;
