-- ============================================================================
-- READ ONLY. Is sql/172 there (the beta channel for a clinic's database)?
-- Paste whole into the SQL Editor (the test copy first, then the clinic's
-- project). It changes nothing. One row per check; ok = false is missing.
-- It shows no secret and no data.
-- ============================================================================

select 'wivo_instance.channel may be stable, beta or test' as check,
       coalesce((select pg_get_constraintdef(c.oid) like '%stable%'
                        and pg_get_constraintdef(c.oid) like '%beta%'
                        and pg_get_constraintdef(c.oid) like '%test%'
                   from pg_constraint c
                  where c.conrelid = to_regclass('public.wivo_instance')
                    and c.conname = 'wivo_instance_channel_check'), false) as ok
union all
select 'the instance (if any) is still on a known channel',
       not exists (select 1 from public.wivo_instance where channel not in ('stable', 'beta', 'test'))
union all
select 'the instance guard (sql/119) still keeps the channel fixed',
       exists (select 1 from pg_trigger t where t.tgrelid = to_regclass('public.wivo_instance')
                 and t.tgname = 'wivo_instance_guard');
