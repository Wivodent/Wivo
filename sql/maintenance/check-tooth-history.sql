-- ============================================================================
-- READ ONLY. Is sql/184 there (a tooth's history, append-only)? Paste whole
-- into the SQL Editor (the test copy first), AFTER 184. It changes nothing.
-- One row per check; ok = false is missing or wrong. Then how many entries
-- there are (numbers only, never a patient or a text).
-- ============================================================================

select 'tooth_history is there, with row level security' as check,
       coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = 'tooth_history'), false) as ok
union all
select 'signed-in users may select and insert; not update or delete; anon nothing',
       coalesce(has_table_privilege('authenticated', 'public.tooth_history', 'select')
                and has_table_privilege('authenticated', 'public.tooth_history', 'insert')
                and not has_table_privilege('authenticated', 'public.tooth_history', 'update')
                and not has_table_privilege('authenticated', 'public.tooth_history', 'delete')
                and not has_table_privilege('anon', 'public.tooth_history', 'select'), false)
union all
select 'its policies: patients.read to read, patients.write to write; the second factor',
       (select count(*) = 3 from pg_policies
         where schemaname = 'public' and tablename = 'tooth_history'
           and policyname in ('tooth_history_select', 'tooth_history_insert', 'mfa_required'))
union all
select 'the guard refuses every change and every deletion but the patient''s (tooth_history_guard)',
       exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                where c.relname = 'tooth_history' and t.tgname = 'tooth_history_guard' and not t.tgisinternal)
union all
select 'every entry is with its patient''s clinic',
       not exists (select 1 from public.tooth_history h join public.patients p on p.id = h.patient_id
                    where h.org_id is distinct from p.clinic_id)
union all
select 'every correction names the first entry of its chain, on the same patient and tooth',
       not exists (select 1 from public.tooth_history h join public.tooth_history o on o.id = h.amends
                    where o.amends is not null or o.patient_id <> h.patient_id or o.fdi <> h.fdi)
union all
select 'tooth_history is in the realtime publication',
       exists (select 1 from pg_publication_tables
                where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tooth_history')
union all
select 'patients with tooth history: ' || count(distinct h.patient_id)
       || '; notes ' || count(*) filter (where h.source = 'note' and h.amends is null)
       || ', imported ' || count(*) filter (where h.source = 'imported' and h.amends is null)
       || ', corrections ' || count(*) filter (where h.amends is not null and not h.struck)
       || ', struck ' || count(*) filter (where h.struck),
       true
  from public.tooth_history h;
