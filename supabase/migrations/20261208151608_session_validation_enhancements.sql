-- 007_session_validation_enhancements.sql
-- Enhanced session validation with proper identity checks

-- Update validate_staff_session to include comprehensive checks
CREATE OR REPLACE FUNCTION validate_staff_session(
    p_staff_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
    v_valid BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM app_sessions s
        JOIN staff_accounts a ON a.id = s.staff_id
        WHERE s.staff_id = p_staff_id
        AND s.expires_at > NOW()
        AND s.staff_version = a.credential_version
        AND a.deleted_at IS NULL
        AND a.disabled_at IS NULL
    ) INTO v_valid;

    RETURN v_valid;
END;
$$ LANGUAGE plpgsql STABLE;

-- Session validation helper for use in RLS policies
CREATE OR REPLACE FUNCTION get_session_identity(
    p_token_hash TEXT
)
RETURNS JSONB AS $$
DECLARE
    v_identity JSONB;
BEGIN
    SELECT identity INTO v_identity
    FROM app_sessions
    WHERE token_hash = p_token_hash
    AND expires_at > NOW()
    AND staff_version = (
        SELECT credential_version FROM staff_accounts WHERE id = app_sessions.staff_id
    );

    RETURN v_identity;
END;
$$ LANGUAGE plpgsql STABLE;

-- Helper to extract hospital_id from current session context
CREATE OR REPLACE FUNCTION get_current_session_hospital_id()
RETURNS UUID AS $$
DECLARE
    v_identity JSONB;
BEGIN
    v_identity := get_session_identity(current_setting('request.jwt.claim.token_hash', true));
    IF v_identity IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN v_identity->>'hospital_id'::UUID;
END;
$$ LANGUAGE plpgsql STABLE;

-- Helper to extract staff_id from current session context
CREATE OR REPLACE FUNCTION get_current_session_staff_id()
RETURNS UUID AS $$
DECLARE
    v_identity JSONB;
BEGIN
    v_identity := get_session_identity(current_setting('request.jwt.claim.token_hash', true));
    IF v_identity IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN v_identity->>'staff_id'::UUID;
END;
$$ LANGUAGE plpgsql STABLE;

-- Helper to extract role from current session context
CREATE OR REPLACE FUNCTION get_current_session_role()
RETURNS TEXT AS $$
DECLARE
    v_identity JSONB;
BEGIN
    v_identity := get_session_identity(current_setting('request.jwt.claim.token_hash', true));
    IF v_identity IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN v_identity->>'role';
END;
$$ LANGUAGE plpgsql STABLE;

-- Grant execute privileges
GRANT EXECUTE ON FUNCTION validate_staff_session TO service_role;
GRANT EXECUTE ON FUNCTION get_session_identity TO service_role;
GRANT EXECUTE ON FUNCTION get_current_session_hospital_id TO service_role;
GRANT EXECUTE ON FUNCTION get_current_session_staff_id TO service_role;
GRANT EXECUTE ON FUNCTION get_current_session_role TO service_role;