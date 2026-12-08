#!/usr/bin/env tsx
/**
 * Environment validation script
 * Validates required environment variables are set and properly formatted
 */

const requiredEnvVars = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'HMAC_SECRET_KEY',
  'QR_SIGNING_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
];

const optionalEnvVars = [
  'NEXT_PUBLIC_APP_URL',
  'NEXT_PUBLIC_HOSPITAL_URL',
  'NEXT_PUBLIC_ADMIN_URL',
  'NEXT_PUBLIC_DISPLAY_URL',
  'NEXT_PUBLIC_SCAN_URL',
  'NEXT_PUBLIC_DEFAULT_LOCALE',
  'OTP_DAILY_SEND_LIMIT',
  'CHECKOUT_PENDING_LIMIT',
  'USE_MOCK_SERVICES',
  'MOCK_OTP_CODE',
];

function validateUrl(url: string, name: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) return false;
    return true;
  } catch {
    console.error(`Invalid URL for ${name}`);
    return false;
  }
}

function validateHexKey(key: string, name: string, expectedLength: number): boolean {
  if (!key) {
    console.error(`Missing required key: ${name}`);
    return false;
  }
  if (!/^[0-9a-fA-F]+$/.test(key)) {
    console.error(`Invalid hex format for ${name}`);
    return false;
  }
  if (key.length !== expectedLength) {
    console.error(`${name} must be ${expectedLength} hex characters, got ${key.length}`);
    return false;
  }
  return true;
}

function validate(): boolean {


  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  let isPublic = publicKey.startsWith('sb_publishable_');
  if (!isPublic) {
    try {
      const payload = Buffer.from(publicKey.split('.')[1] || '', 'base64url');
      isPublic = JSON.parse(payload.toString()).role === 'anon';
    } catch {
      isPublic = false;
    }
  }
  if (!isPublic || publicKey === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('A distinct publishable or anon key is required for the public client');
    return false;
  }

  // Check required variables
  for (const key of requiredEnvVars) {
    const value = process.env[key];
    if (!value) {
      console.error(`Missing required environment variable: ${key}`);
      return false;
    }

    // Specific validations
    if (key === 'NEXT_PUBLIC_SUPABASE_URL' && !validateUrl(process.env[key]!, 'NEXT_PUBLIC_SUPABASE_URL')) {
      return false;
    }
    if (key === 'HMAC_SECRET_KEY' && !validateHexKey(process.env[key]!, 'HMAC_SECRET_KEY', 64)) {
      return false;
    }
    if (key === 'QR_SIGNING_KEY' && !validateHexKey(process.env[key]!, 'QR_SIGNING_KEY', 64)) {
      return false;
    }
    if (key === 'SUPABASE_SERVICE_ROLE_KEY' && !/^(eyJ|sb_secret_)/.test(process.env[key]!)) {
      console.error('SUPABASE_SERVICE_ROLE_KEY must be a server-side Supabase key');
      return false;
    }

  }

  // Check optional but recommended
  for (const key of optionalEnvVars) {
    if (!process.env[key]) {
      console.warn(`Optional environment variable not set: ${key}`);
    }
  }

  // Check mock mode warning
  if (process.env.USE_MOCK_SERVICES !== 'false' && process.env.NODE_ENV === 'production') {
    console.error('Production requires USE_MOCK_SERVICES=false');
    return false;
  }

  return true;
}

// Run validation
if (!validate()) {
  console.error('\nEnvironment validation failed. Please check the errors above.');
  process.exit(1);
}

console.log('Environment validation passed');