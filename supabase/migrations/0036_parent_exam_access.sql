begin;
-- NULL = school only; unique slots enforce a hard maximum of five.
alter table public.simulations add column parent_access_slot integer unique check (parent_access_slot between 1 and 5);
-- Fail closed until admin explicitly saves the five IDs.
create function public.set_parent_exam_selection(p_ids uuid[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not coalesce(public.current_user_is_admin(), false) then raise exception 'Forbidden'; end if;
  lock table public.simulations in share row exclusive mode;
  if coalesce(cardinality(p_ids),0) <> 5 or (select count(*) from public.simulations where id = any(p_ids)) <> 5 then
    raise exception 'Select exactly five distinct existing exams';
  end if;
  update public.simulations set parent_access_slot = null where parent_access_slot is not null;
  update public.simulations s set parent_access_slot = x.slot::integer
  from unnest(p_ids) with ordinality as x(id,slot) where s.id = x.id;
end; $$;
revoke all on function public.set_parent_exam_selection(uuid[]) from public, anon;
grant execute on function public.set_parent_exam_selection(uuid[]) to authenticated;

create policy "parent exam selection restriction" on public.simulations as restrictive for select to authenticated
using (public.current_user_is_admin() or public.current_user_account_type() <> 'parent' or parent_access_slot is not null);

-- Reuse the caller's simulation RLS; preserve existing owner and entitlement policies.
create policy "parent selected tags only" on public.simulation_question_tags as restrictive for select to authenticated
using (public.current_user_is_admin() or public.current_user_account_type() <> 'parent' or exists (select 1 from public.simulations s where s.id = simulation_question_tags.simulation_id and s.is_published));
create policy "parent selected participation only" on public.school_simulations as restrictive for all to authenticated
using (public.current_user_is_admin() or public.current_user_account_type() <> 'parent' or exists (select 1 from public.simulations s where s.id = school_simulations.simulation_id and s.is_published));
create policy "parent selected student grades only" on public.student_simulation_grades as restrictive for all to authenticated
using (public.current_user_is_admin() or public.current_user_account_type() <> 'parent' or exists (select 1 from public.simulations s where s.id = student_simulation_grades.simulation_id and s.is_published and exists (select 1 from public.school_simulations ss where ss.id = student_simulation_grades.school_simulation_id and ss.simulation_id = s.id and ss.school_id = auth.uid())));
create policy "parent selected legacy grades only" on public.simulation_grades as restrictive for all to authenticated
using (public.current_user_is_admin() or public.current_user_account_type() <> 'parent' or exists (select 1 from public.school_simulations ss where ss.id = simulation_grades.school_simulation_id and ss.school_id = auth.uid()));
create or replace function public.get_national_question_stats(p_simulation_id uuid)
returns table (
  question_number  int,
  total_students   bigint,
  wrong_count      bigint,
  wrong_percentage numeric
)
language sql
security definer
stable
set search_path = public
as $$
  with eligible as (
    select sg.wrong_questions
    from student_simulation_grades sg
    join simulations sim on sim.id = sg.simulation_id
    where sg.simulation_id = p_simulation_id
      and (public.current_user_account_type() <> 'parent' or public.current_user_is_admin() or (sim.parent_access_slot is not null and sim.is_published))
      and (sim.grading_closes_at is null or sg.submitted_at <= sim.grading_closes_at)
  ),
  total as (
    select count(*) as n from eligible
  ),
  unnested as (
    select unnest(wrong_questions) as q from eligible
  )
  select
    q::int,
    (select n from total),
    count(*)::bigint,
    case when (select n from total) > 0
      then round(count(*)::numeric / (select n from total) * 100, 1)
      else 0
    end
  from unnested
  group by q
  order by q;
$$;

-- ─── Per-question stats, for one school only ──────────────────────────────
create or replace function public.get_school_question_stats(p_simulation_id uuid, p_school_id uuid)
returns table (
  question_number  int,
  total_students   bigint,
  wrong_count      bigint,
  wrong_percentage numeric
)
language sql
security definer
stable
set search_path = public
as $$
  with school_grades as (
    select sg.wrong_questions
    from student_simulation_grades sg
    join students s    on s.id = sg.student_id
    join simulations sim on sim.id = sg.simulation_id
    where sg.simulation_id = p_simulation_id
      and (public.current_user_account_type() <> 'parent' or public.current_user_is_admin() or (sim.parent_access_slot is not null and sim.is_published))
      and s.school_id = p_school_id
      and (sim.grading_closes_at is null or sg.submitted_at <= sim.grading_closes_at)
  ),
  total as (select count(*) as n from school_grades),
  unnested as (select unnest(wrong_questions) as q from school_grades)
  select
    q::int,
    (select n from total),
    count(*)::bigint,
    case when (select n from total) > 0
      then round(count(*)::numeric / (select n from total) * 100, 1)
      else 0
    end
  from unnested
  group by q
  order by q;
$$;

-- ─── Per-category stats, nationally ───────────────────────────────────────
create or replace function public.get_national_category_stats(p_simulation_id uuid)
returns table (
  category         text,
  questions_count  int,
  students_count   bigint,
  wrong_count      bigint,
  wrong_percentage numeric
)
language sql
security definer
stable
set search_path = public
as $$
  with cats as (
    select category, count(*)::int as q_count
    from simulation_question_tags
    where simulation_id = p_simulation_id
    group by category
  ),
  eligible as (
    select sg.wrong_questions
    from student_simulation_grades sg
    join simulations sim on sim.id = sg.simulation_id
    where sg.simulation_id = p_simulation_id
      and (public.current_user_account_type() <> 'parent' or public.current_user_is_admin() or (sim.parent_access_slot is not null and sim.is_published))
      and (sim.grading_closes_at is null or sg.submitted_at <= sim.grading_closes_at)
  ),
  students as (
    select count(*) as n from eligible
  ),
  unnested as (
    select unnest(wrong_questions) as q from eligible
  ),
  wrong_per_cat as (
    select t.category, count(*)::bigint as wrongs
    from unnested u
    join simulation_question_tags t
      on t.simulation_id = p_simulation_id and t.question_number = u.q
    group by t.category
  )
  select
    c.category,
    c.q_count,
    (select n from students),
    coalesce(w.wrongs, 0)::bigint,
    case when (select n from students) > 0 and c.q_count > 0
      then round(coalesce(w.wrongs, 0)::numeric / ((select n from students) * c.q_count) * 100, 1)
      else 0
    end
  from cats c
  left join wrong_per_cat w on w.category = c.category
  order by c.category;
$$;

-- ─── Per-category stats, for one school only ──────────────────────────────
create or replace function public.get_school_category_stats(p_simulation_id uuid, p_school_id uuid)
returns table (
  category         text,
  questions_count  int,
  students_count   bigint,
  wrong_count      bigint,
  wrong_percentage numeric
)
language sql
security definer
stable
set search_path = public
as $$
  with cats as (
    select category, count(*)::int as q_count
    from simulation_question_tags
    where simulation_id = p_simulation_id
    group by category
  ),
  school_grades as (
    select sg.wrong_questions
    from student_simulation_grades sg
    join students s    on s.id = sg.student_id
    join simulations sim on sim.id = sg.simulation_id
    where sg.simulation_id = p_simulation_id
      and (public.current_user_account_type() <> 'parent' or public.current_user_is_admin() or (sim.parent_access_slot is not null and sim.is_published))
      and s.school_id = p_school_id
      and (sim.grading_closes_at is null or sg.submitted_at <= sim.grading_closes_at)
  ),
  students as (select count(*) as n from school_grades),
  unnested as (select unnest(wrong_questions) as q from school_grades),
  wrong_per_cat as (
    select t.category, count(*)::bigint as wrongs
    from unnested u
    join simulation_question_tags t
      on t.simulation_id = p_simulation_id and t.question_number = u.q
    group by t.category
  )
  select
    c.category,
    c.q_count,
    (select n from students),
    coalesce(w.wrongs, 0)::bigint,
    case when (select n from students) > 0 and c.q_count > 0
      then round(coalesce(w.wrongs, 0)::numeric / ((select n from students) * c.q_count) * 100, 1)
      else 0
    end
  from cats c
  left join wrong_per_cat w on w.category = c.category
  order by c.category;
$$;

-- ─── Score averages: national & school ────────────────────────────────────
create or replace function public.get_score_averages(p_simulation_id uuid, p_school_id uuid)
returns table (
  scope          text,
  total_students bigint,
  avg_score      numeric
)
language sql
security definer
stable
set search_path = public
as $$
  select 'national'::text, count(*), coalesce(round(avg(sg.score)::numeric, 1), 0)
    from student_simulation_grades sg
    join simulations sim on sim.id = sg.simulation_id
   where sg.simulation_id = p_simulation_id
      and (public.current_user_account_type() <> 'parent' or public.current_user_is_admin() or (sim.parent_access_slot is not null and sim.is_published))
     and (sim.grading_closes_at is null or sg.submitted_at <= sim.grading_closes_at)
  union all
  select 'school'::text, count(*), coalesce(round(avg(sg.score)::numeric, 1), 0)
    from student_simulation_grades sg
    join students s    on s.id = sg.student_id
    join simulations sim on sim.id = sg.simulation_id
   where sg.simulation_id = p_simulation_id
      and (public.current_user_account_type() <> 'parent' or public.current_user_is_admin() or (sim.parent_access_slot is not null and sim.is_published))
     and s.school_id = p_school_id
     and (sim.grading_closes_at is null or sg.submitted_at <= sim.grading_closes_at);
$$;


commit;
