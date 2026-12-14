-- Read-only checks for both dev and prod. Expect one row and all flags true.
SELECT
    t.relrowsecurity AND NOT t.relforcerowsecurity AS rls_on_owner_allowed,
    NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy AS pol WHERE pol.polrelid = t.oid) AS no_row_policies,
    NOT has_table_privilege('anon', t.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        AND NOT has_table_privilege('authenticated', t.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS no_direct_grants,
    r.proowner = t.relowner AND w.proowner = t.relowner AS same_owner,
    r.prosecdef AND w.prosecdef AS definer_only,
    r.prorettype = 'jsonb'::regtype AND w.prorettype = 'jsonb'::regtype AS scalar_jsonb,
    r.proargnames = ARRAY['p_subject']::text[]
        AND w.proargnames = ARRAY['p_subject','p_prev_revision','p_state']::text[] AS rpc_parameter_names,
    NOT has_function_privilege('anon', r.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', w.oid, 'EXECUTE') AS anonymous_denied,
    has_function_privilege('authenticated', r.oid, 'EXECUTE')
        AND has_function_privilege('authenticated', w.oid, 'EXECUTE') AS backend_allowed
FROM pg_catalog.pg_class AS t
CROSS JOIN pg_catalog.pg_proc AS r
CROSS JOIN pg_catalog.pg_proc AS w
WHERE t.oid = to_regclass('public.valley_user_state')
    AND r.oid = to_regprocedure('public.valley_read_state(text)')
    AND w.oid = to_regprocedure('public.valley_write_state(text,integer,jsonb)');
