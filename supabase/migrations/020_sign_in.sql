-- =============================================
-- Migration 020: Sign-in for the 15 routes that save (additive; can be applied before or after deploying).
-- Three small tables and one function, for the server (service role) only.
-- Every step starts at 'count': requests are believed as before and only counted.
-- Take back: signin-real-back.sql. Check: signin-real-check.sql.
-- =============================================

BEGIN;

-- Wallets that signed in once. One row per wallet, written at the first sign-in.
CREATE TABLE IF NOT EXISTS levelup_sign_in_wallets (
  wallet      text PRIMARY KEY,
  first_at    timestamptz NOT NULL DEFAULT now(),
  -- Passes given before this moment do not count. NULL: all count.
  passes_from timestamptz
);

-- The switch. One row per step.
CREATE TABLE IF NOT EXISTS levelup_sign_in_switch (
  step       text PRIMARY KEY CHECK (step IN ('gems', 'agents', 'squad', 'daily', 'fights')),
  position   text NOT NULL DEFAULT 'count' CHECK (position IN ('count', 'protect', 'only')),
  changed_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO levelup_sign_in_switch (step) VALUES ('gems'), ('agents'), ('squad'), ('daily'), ('fights')
ON CONFLICT (step) DO NOTHING;

-- How many requests came with which pass. One row per UTC day and route.
CREATE TABLE IF NOT EXISTS levelup_sign_in_counts (
  day          date NOT NULL,
  route        text NOT NULL,
  own_pass     integer NOT NULL DEFAULT 0,
  no_pass      integer NOT NULL DEFAULT 0,
  other_wallet integer NOT NULL DEFAULT 0,
  bad_pass     integer NOT NULL DEFAULT 0, -- over, broken, or older than passes_from
  refused      integer NOT NULL DEFAULT 0, -- how many of all these were refused
  PRIMARY KEY (day, route)
);

-- Row level security without a policy: nobody but the service role reads or writes.
ALTER TABLE levelup_sign_in_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE levelup_sign_in_switch ENABLE ROW LEVEL SECURITY;
ALTER TABLE levelup_sign_in_counts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON levelup_sign_in_wallets, levelup_sign_in_switch, levelup_sign_in_counts FROM anon, authenticated, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON levelup_sign_in_wallets, levelup_sign_in_switch, levelup_sign_in_counts TO service_role;

-- Adds a small bundle of counts to today's rows: [{ "route": "shop/buy", "own_pass": 2, "no_pass": 1, … }].
-- Rows are taken in the same order every time, so two servers never wait for each other.
CREATE OR REPLACE FUNCTION levelup_sign_in_count(p_rows jsonb)
RETURNS void
LANGUAGE sql
SET search_path = public
AS $$
  INSERT INTO levelup_sign_in_counts AS c (day, route, own_pass, no_pass, other_wallet, bad_pass, refused)
  SELECT (now() AT TIME ZONE 'utc')::date, r.route,
         coalesce(r.own_pass, 0), coalesce(r.no_pass, 0), coalesce(r.other_wallet, 0), coalesce(r.bad_pass, 0), coalesce(r.refused, 0)
  FROM jsonb_to_recordset(p_rows) AS r(route text, own_pass int, no_pass int, other_wallet int, bad_pass int, refused int)
  ORDER BY r.route
  ON CONFLICT (day, route) DO UPDATE SET
    own_pass     = c.own_pass + excluded.own_pass,
    no_pass      = c.no_pass + excluded.no_pass,
    other_wallet = c.other_wallet + excluded.other_wallet,
    bad_pass     = c.bad_pass + excluded.bad_pass,
    refused      = c.refused + excluded.refused;
$$;
REVOKE EXECUTE ON FUNCTION levelup_sign_in_count(jsonb) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION levelup_sign_in_count(jsonb) TO service_role;

COMMIT;

-- Later, by hand:
--   Move one step (works within 20 seconds; not before the week of counting):
--     UPDATE levelup_sign_in_switch SET position = 'protect', changed_at = now() WHERE step = 'gems';
--   End all passes of one wallet (it must have signed in once):
--     UPDATE levelup_sign_in_wallets SET passes_from = now() WHERE wallet = '<address>';
