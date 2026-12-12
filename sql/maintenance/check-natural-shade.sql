-- ============================================================================
-- READ ONLY. Is sql/201 there (the natural shade on the patient's mouth
-- record)? Paste whole into the SQL Editor (the test copy first), AFTER 201.
-- It changes nothing. One row per check; ok = false is missing or wrong.
-- Then how many patients have a natural shade (a number only, never a
-- patient).
-- ============================================================================

select 'patients has natural_shade, nullable' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'patients'
                  and column_name = 'natural_shade' and is_nullable = 'YES') as ok
union all
select 'only VITA codes: the check patients_natural_shade_valid is there',
       exists (select 1 from pg_constraint where conname = 'patients_natural_shade_valid')
union all
select 'every recorded natural shade is a VITA code',
       not exists (select 1 from public.patients
                    where natural_shade is not null
                      and natural_shade !~ '^(A[1-4]|A3\.5|B[1-4]|C[1-4]|D[2-4]|BL[1-4])$')
union all
select 'the audit log has a rule for natural_shade',
       exists (select 1 from public.audit_field_rules() where tbl = 'patients' and col = 'natural_shade')
union all
select 'no skin tone or face on patients (the illustration''s face is the plan''s, never the patient''s)',
       not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'patients'
                      and (column_name like '%tone%' or column_name like '%face%' or column_name like '%skin%'))
union all
select 'the anon key runs no new function',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public' and p.proname = 'audit_field_rules'
                      and has_function_privilege('anon', p.oid, 'execute'))
union all
select 'patients with a natural shade: ' || count(*) filter (where natural_shade is not null), true
  from public.patients;
