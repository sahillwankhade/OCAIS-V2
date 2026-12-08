-- Generating a QR payload writes a nonce, so PostgreSQL must allow side effects.
ALTER FUNCTION public.generate_qr_payload(UUID, TEXT) VOLATILE;
