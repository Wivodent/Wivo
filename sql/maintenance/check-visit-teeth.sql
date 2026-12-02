-- ============================================================================
-- READ ONLY. Is sql/182 there (the teeth of a visit)? Paste whole into the
-- SQL Editor (the test copy first), AFTER 182. It changes nothing. One row
-- per check; ok = false is missing or wrong. Then how many visits name teeth
-- (a number only).
-- ============================================================================

select 'visits has teeth, not null, default empty' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'visits' and column_name = 'teeth'
                  and is_nullable = 'NO' and column_default like '''{}''%') as ok
union all
select 'only FDI teeth (visits_teeth_valid)',
       exists (select 1 from pg_constraint where conname = 'visits_teeth_valid')
union all
select 'the index for the visits of one tooth (visits_teeth_idx)',
       exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'visits' and indexname = 'visits_teeth_idx')
union all
select 'the visit policies are as before (visits.read / visits.write, no patient-role login)',
       (select count(*) = 5 from pg_policies
         where schemaname = 'public' and tablename = 'visits'
           and policyname in ('visits_select', 'visits_insert', 'visits_update', 'visits_delete', 'mfa_required'))
union all
select 'visits naming teeth: ' || count(*) filter (where cardinality(v.teeth) > 0) || ' of ' || count(*), true
  from public.visits v;
