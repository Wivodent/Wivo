-- ============================================================================
-- READ ONLY. Is sql/168 there: 156's step rate policy, 155's two functions as
-- the migrations define them, no job-files read policy (137)? Paste whole into
-- the SQL Editor (the test copy first, then the clinic). It changes nothing.
-- One row per check; ok = false is wrong, detail says what was found.
-- Afterwards sql/checks/schema_check.sql should return no rows.
-- ============================================================================

select 'in_my_clinic() exists' as check,
       to_regprocedure('public.in_my_clinic(uuid)') is not null as ok,
       '' as detail
union all
select 'signed-in users may run in_my_clinic(), anon may not',
       coalesce(has_function_privilege('authenticated', to_regprocedure('public.in_my_clinic(uuid)'), 'execute')
                and not has_function_privilege('anon', to_regprocedure('public.in_my_clinic(uuid)'), 'execute'), false),
       ''
union all
select 'step_rate_manage checks the person with in_my_clinic(), not is_clinic_member()',
       coalesce(bool_and(with_check like '%in_my_clinic(%' and with_check not like '%is_clinic_member(%'), false),
       coalesce(max(with_check), 'policy missing')
  from pg_policies where schemaname = 'public' and tablename = 'step_rate' and policyname = 'step_rate_manage'
union all
select 'step_pay_amount() is the body sql/168 defines',
       coalesce(bool_and(md5(replace(prosrc, chr(13) || chr(10), chr(10))) = 'c335a38eed48265cf5b3ee3a126bb0da'), false),
       coalesce(max(md5(replace(prosrc, chr(13) || chr(10), chr(10)))), 'function missing')
  from pg_proc where oid = to_regprocedure('public.step_pay_amount(uuid, uuid)')
union all
select 'convert_work_type_to_step() is the body sql/168 defines',
       coalesce(bool_and(md5(replace(prosrc, chr(13) || chr(10), chr(10))) = '9e5430cbe78ee99ddc3e4eec17d4e6c6'), false),
       coalesce(max(md5(replace(prosrc, chr(13) || chr(10), chr(10)))), 'function missing')
  from pg_proc where oid = to_regprocedure('public.convert_work_type_to_step(text, text, uuid[], text[], text)')
union all
select 'no storage read policy on job-files (job_files_select, sql/137)',
       not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'job_files_select'),
       ''
union all
-- UTF-8 read as Windows-1252 turns one character into two to four: a lead
-- letter (A-circumflex, A-tilde, A-umlaut, A-ring, Eth, N-tilde, a-circumflex,
-- eth) followed by what only a continuation byte becomes (U+0080-U+00BF or
-- one of the 27 Windows-1252 specials). No function the migrations define
-- has that pair (sql/test/schemaAlign168.test.ts); every garbled copy does.
select 'no function body looks garbled by a wrong encoding',
       count(*) = 0,
       coalesce(string_agg(p.proname, ', ' order by p.proname), '')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.prosrc ~ ('[' || chr(194) || chr(195) || chr(196) || chr(197) || chr(208) || chr(209) || chr(226) || chr(240) || ']['
                   || chr(128) || '-' || chr(191)
                   || chr(8364) || chr(8218) || chr(402) || chr(8222) || chr(8230) || chr(8224) || chr(8225) || chr(710)
                   || chr(8240) || chr(352) || chr(8249) || chr(338) || chr(381) || chr(8216) || chr(8217) || chr(8220)
                   || chr(8221) || chr(8226) || chr(8211) || chr(8212) || chr(732) || chr(8482) || chr(353) || chr(8250)
                   || chr(339) || chr(382) || chr(376) || ']');

-- For reading only (run on its own): step rates saved so far, and the
-- minimum app version this database asks for (137/168 need 2.2.6 or later).
-- select (select count(*) from public.step_rate) as step_rates,
--        (select string_agg(coalesce(org_id::text, 'all') || ': ' || min_version
--                           || case when required then ' (required)' else '' end, '; ')
--           from public.app_min_version) as min_version;
