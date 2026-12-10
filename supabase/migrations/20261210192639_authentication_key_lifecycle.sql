

-- Both generations use the existing fixed windows, atomically per scope.
CREATE FUNCTION public.allow_auth_attempt_pair(
    p_bucket text, p_previous_bucket text, p_max_attempts integer, p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_allowed boolean;
BEGIN
    IF p_bucket IS NULL OR p_previous_bucket IS NULL OR p_bucket = p_previous_bucket
       OR p_bucket !~ '^auth:v1:[a-f0-9]{64}$' OR p_previous_bucket !~ '^auth:v1:[a-f0-9]{64}$'
       OR p_max_attempts IS NULL OR p_max_attempts NOT BETWEEN 1 AND 30
       OR p_window_seconds IS NULL OR p_window_seconds NOT IN (30, 300, 600, 900) THEN
        RETURN false;
    END IF;

    DELETE FROM public.auth_attempts WHERE expires_at <= now();
    WITH charged AS (
        INSERT INTO public.auth_attempts AS attempts (bucket, attempts, expires_at)
        SELECT keys.bucket, 1, now() + make_interval(secs => p_window_seconds)
        FROM (VALUES (p_bucket), (p_previous_bucket)) AS keys(bucket)
        ORDER BY keys.bucket COLLATE pg_catalog."C"
        ON CONFLICT (bucket) DO UPDATE SET
            attempts = CASE WHEN attempts.expires_at <= now() THEN 1
                ELSE least(attempts.attempts + 1, p_max_attempts + 1) END,
            expires_at = CASE WHEN attempts.expires_at <= now() THEN now() + make_interval(secs => p_window_seconds)
                ELSE attempts.expires_at END
        RETURNING attempts.attempts
    )
    SELECT count(*) = 2 AND bool_and(attempts <= p_max_attempts) INTO v_allowed FROM charged;
    RETURN v_allowed;
END;
$$;

-- Compare the prior ciphertext via a digest in a request body, not a URL.
CREATE FUNCTION public.rewrap_auth_provider_state(
    p_token_hash text, p_portal text, p_native_id uuid, p_previous_sha256 text, p_replacement text
)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
    IF p_replacement IS NULL OR octet_length(p_replacement) > 65536
       OR p_replacement !~ '^v1\.[a-zA-Z0-9_-]{1,32}\.[a-f0-9]{24}\.[a-f0-9]{32}\.([a-f0-9]{2})+$'
       OR p_portal IS NULL OR p_portal NOT IN ('patient', 'hospital', 'admin') THEN
        RETURN false;
    END IF;
    UPDATE public.auth_provider_state AS state
    SET encrypted_state = p_replacement
    FROM public.app_sessions AS session
    WHERE state.token_hash = p_token_hash AND state.auth_session_id = p_native_id
      AND session.token_hash = state.token_hash AND session.auth_session_id = p_native_id
      AND session.portal = p_portal AND session.expires_at > clock_timestamp()
      AND state.access_expires_at > clock_timestamp() AND state.refresh_lease IS NULL
      AND encode(sha256(convert_to(state.encrypted_state, 'UTF8')), 'hex') = p_previous_sha256
      AND split_part(state.encrypted_state, '.', 2) <> split_part(p_replacement, '.', 2);
    RETURN FOUND;
END;
$$;

-- Confirmed factors only, not a Data API operation. The separately authorized
-- maintenance caller authenticates the old envelope and re-encrypts the same seed.
CREATE FUNCTION ocais_private.rewrap_totp_factor(
    p_factor_id uuid, p_portal text, p_last_step bigint, p_previous_sha256 text, p_replacement text
)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
    IF p_replacement IS NULL OR octet_length(p_replacement) > 140
       OR p_replacement !~ '^v1\.[a-zA-Z0-9_-]{1,32}\.[a-f0-9]{24}\.[a-f0-9]{40}\.[a-f0-9]{32}$' THEN
        RETURN false;
    END IF;
    UPDATE public.auth_factors AS factor
    SET encrypted_secret = p_replacement
    WHERE factor.id = p_factor_id AND factor.portal = p_portal AND factor.last_step = p_last_step
      AND encode(sha256(convert_to(factor.encrypted_secret, 'UTF8')), 'hex') = p_previous_sha256
      AND split_part(factor.encrypted_secret, '.', 2) <> split_part(p_replacement, '.', 2);
    RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.allow_auth_attempt_pair(text,text,integer,integer),
    public.rewrap_auth_provider_state(text,text,uuid,text,text),
    ocais_private.rewrap_totp_factor(uuid,text,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.allow_auth_attempt_pair(text,text,integer,integer),
    public.rewrap_auth_provider_state(text,text,uuid,text,text) TO service_role;
