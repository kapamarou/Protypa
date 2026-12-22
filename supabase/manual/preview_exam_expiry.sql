-- Run after reviewing the season cutoff. Preview only by default.
-- To apply, review the rows and replace the final ROLLBACK with COMMIT.
BEGIN;
CREATE TEMP TABLE season_review ON COMMIT DROP AS
WITH candidates AS (
  SELECT p.id, p.purchased_at, p.expires_at,
    (p.purchased_at AT TIME ZONE 'Europe/Athens')::date AS local_day
  FROM public.purchases p JOIN public.packages k ON k.id = p.package_id
  WHERE k.duration_days = 365 AND p.revoked_at IS NULL
    AND p.expires_at > now() AND p.purchased_at <= now()
    AND abs(extract(epoch FROM (p.expires_at - p.purchased_at)) - 365 * 86400) < 86400
)
SELECT id, purchased_at, expires_at,
  (make_date(extract(year FROM local_day)::int +
    CASE WHEN extract(month FROM local_day) >= 6 THEN 1 ELSE 0 END,
    6, 1)::timestamp AT TIME ZONE 'Europe/Athens') - interval '1 millisecond' AS proposed
FROM candidates;
SELECT *, proposed <= now() AS would_expire_immediately FROM season_review;
-- Only the current season. Never reactivate expired/revoked access.
UPDATE public.purchases p SET expires_at = r.proposed
FROM season_review r WHERE p.id = r.id AND p.expires_at = r.expires_at
  AND p.revoked_at IS NULL AND r.proposed > now() AND p.expires_at <> r.proposed
RETURNING p.id, r.expires_at AS previous_expiry, p.expires_at AS new_expiry;
ROLLBACK;
