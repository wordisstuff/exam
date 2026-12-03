-- Staged only: run after code review on the confirmed Exam database.
-- This script creates isolated, service-role-only atomic OTP rate limits.
-- It does NOT alter Supabase Auth, profiles, users, or payments.
create table if not exists public.auth_otp_rate_buckets (
  key_hash text not null,
  window_start timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0),
  primary key (key_hash, window_start)
);

alter table public.auth_otp_rate_buckets enable row level security;
revoke all on table public.auth_otp_rate_buckets from public, anon, authenticated;
grant select, insert, update on table public.auth_otp_rate_buckets to service_role;

-- Each batch acquires the same global lock first; then checks all buckets
-- before incrementing any, to avoid partial charges on rate-limit rejection.
create or replace function public.consume_auth_otp_quota(
  p_keys text[], p_limits integer[], p_windows integer[]
) returns boolean
language plpgsql security invoker
set search_path = ''
as $$
declare
  i integer;
  n integer;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_bucket timestamptz;
  v_attempts integer;
begin
  n := pg_catalog.array_length(p_keys, 1);
  if n is null or n < 1 or n > 8
    or n is distinct from pg_catalog.array_length(p_limits, 1)
    or n is distinct from pg_catalog.array_length(p_windows, 1)
  then
    raise exception 'Invalid OTP quota arguments';
  end if;

  for i in 1..n loop
    if p_keys[i] is null or pg_catalog.length(p_keys[i]) <> 64
      or p_limits[i] is null or p_limits[i] < 1 or p_limits[i] > 10000
      or p_windows[i] is null or p_windows[i] < 60 or p_windows[i] > 604800
    then
      raise exception 'Invalid OTP quota bucket';
    end if;
    v_bucket := pg_catalog.to_timestamp(
      pg_catalog.floor(pg_catalog.extract(epoch from v_now) / p_windows[i]) * p_windows[i]
    );
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(p_keys[i] || ':' || v_bucket::text, 0)
    );
  end loop;

  for i in 1..n loop
    v_bucket := pg_catalog.to_timestamp(
      pg_catalog.floor(pg_catalog.extract(epoch from v_now) / p_windows[i]) * p_windows[i]
    );
    select attempts into v_attempts
    from public.auth_otp_rate_buckets
    where key_hash = p_keys[i] and window_start = v_bucket;
    if pg_catalog.coalesce(v_attempts, 0) >= p_limits[i] then
      return false;
    end if;
  end loop;

  for i in 1..n loop
    v_bucket := pg_catalog.to_timestamp(
      pg_catalog.floor(pg_catalog.extract(epoch from v_now) / p_windows[i]) * p_windows[i]
    );
    insert into public.auth_otp_rate_buckets(key_hash, window_start, attempts)
    values (p_keys[i], v_bucket, 1)
    on conflict (key_hash, window_start) do update
      set attempts = public.auth_otp_rate_buckets.attempts + 1;
  end loop;
  return true;
end;
$$;

revoke all on function public.consume_auth_otp_quota(text[], integer[], integer[])
from public, anon, authenticated;
grant execute on function public.consume_auth_otp_quota(text[], integer[], integer[])
to service_role;

-- Cleanup only after validating the deployed limiter:
-- delete from public.auth_otp_rate_buckets
-- where window_start < now() - interval '8 days';
