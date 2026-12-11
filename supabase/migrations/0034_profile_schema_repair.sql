-- Reconcile the missing 0006 column in environments that skipped it.
-- Idempotent; does not overwrite existing preferences or manufacture consent.
alter table public.schools add column if not exists marketing_opt_in boolean not null default false;
