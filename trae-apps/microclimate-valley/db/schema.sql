-- Microclimate Valley 1.9.8, dedicated managed database, alias primary.
-- The backend supplies the verified TRAE subject. The database token identifies
-- the backend, not individual users. Do not grant browser access or issue end-user JWTs.
-- Apply once to an empty Valley database. Check both function ACLs after promotion.
CREATE TABLE public.valley_user_state (
    subject text PRIMARY KEY CHECK (length(btrim(subject)) > 0 AND octet_length(subject) <= 1024),
    revision integer NOT NULL CHECK (revision > 0),
    state jsonb NOT NULL CHECK (
        jsonb_typeof(state) = 'object'
        AND state ? 'revision'
        AND state -> 'revision' = to_jsonb(revision)
    ),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.valley_user_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.valley_user_state FROM PUBLIC, anon, authenticated;

-- Only the owning role can directly see rows. Each RPC is restricted to one
-- subject and contains no dynamic SQL. Keep the table and functions under one owner.
CREATE FUNCTION public.valley_read_state(p_subject text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $read$
    SELECT v.state
    FROM public.valley_user_state AS v
    WHERE v.subject = p_subject;
$read$;

REVOKE ALL ON FUNCTION public.valley_read_state(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.valley_read_state(text) TO authenticated;

CREATE FUNCTION public.valley_write_state(p_subject text, p_prev_revision integer, p_state jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $write$
DECLARE
    saved jsonb;
BEGIN
    IF p_subject IS NULL OR length(btrim(p_subject)) = 0 OR octet_length(p_subject) > 1024
       OR p_prev_revision IS NULL OR p_prev_revision < 0 OR p_prev_revision = 2147483647 THEN
        RAISE EXCEPTION 'invalid_subject_or_revision' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_state) IS DISTINCT FROM 'object'
       OR (p_state -> 'revision') IS DISTINCT FROM to_jsonb(p_prev_revision + 1) THEN
        RAISE EXCEPTION 'invalid_state_revision' USING ERRCODE = '22023';
    END IF;

    IF p_prev_revision = 0 THEN
        INSERT INTO public.valley_user_state (subject, revision, state)
        VALUES (p_subject, 1, p_state)
        ON CONFLICT (subject) DO NOTHING
        RETURNING state INTO saved;
    ELSE
        UPDATE public.valley_user_state AS v
        SET revision = p_prev_revision + 1, state = p_state, updated_at = now()
        WHERE v.subject = p_subject AND v.revision = p_prev_revision
        RETURNING v.state INTO saved;
    END IF;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'revision_conflict' USING ERRCODE = 'PT409';
    END IF;
    RETURN saved;
END;
$write$;

REVOKE ALL ON FUNCTION public.valley_write_state(text, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.valley_write_state(text, integer, jsonb) TO authenticated;
