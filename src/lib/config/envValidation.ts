// src/lib/config/envValidation.ts
// Comprehensive environment variable validation system

import { z } from 'zod';
import { logger } from '@/lib/logger';

// ============================================================================
// Environment Variable Schema
// ============================================================================

const envSchema = z.object({
  // Node Environment
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  
  // Database
  DATABASE_URL: z.string().url('Invalid DATABASE_URL format').min(10),
  
  // Authentication
  NEXTAUTH_SECRET: z.string()
    .min(32, 'NEXTAUTH_SECRET must be at least 32 characters for security')
    .max(256),
  NEXTAUTH_URL: z.string().url('Invalid NEXTAUTH_URL format').optional(),
  
  // API Keys
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  
  // Storage
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_REGION: z.string().default('us-east-1'),
  AWS_S3_BUCKET: z.string().optional(),
  
  // Cloudinary
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  
  // Redis (for rate limiting in production)
  REDIS_URL: z.string().url('Invalid REDIS_URL format').optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  
  // Email (Resend)
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.string().email().optional(),
  
  // SMS (Twilio)
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_PHONE_NUMBER: z.string().optional(),
  
  // Pusher (real-time)
  PUSHER_APP_ID: z.string().optional(),
  PUSHER_KEY: z.string().optional(),
  PUSHER_SECRET: z.string().optional(),
  PUSHER_CLUSTER: z.string().optional(),
  
  // Sentry (error tracking)
  SENTRY_DSN: z.string().url().optional(),
  SENTRY_AUTH_TOKEN: z.string().optional(),
  
  // Analytics
  GOOGLE_ANALYTICS_ID: z.string().optional(),
  FACEBOOK_PIXEL_ID: z.string().optional(),
  
  // CORS
  ALLOWED_ORIGINS: z.string().optional(),
  
  // Application specific
  APP_URL: z.string().url().default('http://localhost:3000'),
  APP_NAME: z.string().default('Yaylaq'),
  
  // Features
  ENABLE_ANALYTICS: z.string().default('false').transform(val => val === 'true'),
  ENABLE_ERROR_TRACKING: z.string().default('true').transform(val => val === 'true'),
  ENABLE_REALTIME: z.string().default('true').transform(val => val === 'true'),
});

// ============================================================================
// Environment Variable Type
// ============================================================================

export type Env = z.infer<typeof envSchema>;

// ============================================================================
// Validation Function
// ============================================================================

let cachedEnv: Env | null = null;

export function validateEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }
  
  try {
    const result = envSchema.safeParse(process.env);
    
    if (!result.success) {
      const errors = result.error.issues.map(err => ({
        path: err.path.join('.'),
        message: err.message,
      }));
      
      logger.error('❌ Environment Variable Validation Failed:', { errors });
      
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          'Environment validation failed. Please check your configuration.'
        );
      } else {
        logger.warn('⚠️  Some environment variables are missing or invalid in development mode.');
        logger.warn('This may cause unexpected behavior.');
      }
    }
    
    cachedEnv = result.success ? result.data : partialEnvFallback();
    return cachedEnv;
  } catch (error) {
    logger.error('Fatal error during environment validation:', { error });
    throw error;
  }
}

/**
 * Fallback for development mode when some env vars are missing
 */
function partialEnvFallback(): Env {
  return {
    NODE_ENV: (process.env.NODE_ENV as any) || 'development',
    DATABASE_URL: process.env.DATABASE_URL || 'postgresql://localhost:5432/dev',
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET || 'dev-secret-change-in-production',
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
    AWS_REGION: process.env.AWS_REGION || 'us-east-1',
    AWS_S3_BUCKET: process.env.AWS_S3_BUCKET,
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
    REDIS_URL: process.env.REDIS_URL,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
    TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
    TWILIO_PHONE_NUMBER: process.env.TWILIO_PHONE_NUMBER,
    PUSHER_APP_ID: process.env.PUSHER_APP_ID,
    PUSHER_KEY: process.env.PUSHER_KEY,
    PUSHER_SECRET: process.env.PUSHER_SECRET,
    PUSHER_CLUSTER: process.env.PUSHER_CLUSTER,
    SENTRY_DSN: process.env.SENTRY_DSN,
    SENTRY_AUTH_TOKEN: process.env.SENTRY_AUTH_TOKEN,
    GOOGLE_ANALYTICS_ID: process.env.GOOGLE_ANALYTICS_ID,
    FACEBOOK_PIXEL_ID: process.env.FACEBOOK_PIXEL_ID,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
    APP_URL: process.env.APP_URL || 'http://localhost:3000',
    APP_NAME: process.env.APP_NAME || 'Yaylaq',
    ENABLE_ANALYTICS: process.env.ENABLE_ANALYTICS === 'true',
    ENABLE_ERROR_TRACKING: process.env.ENABLE_ERROR_TRACKING !== 'false',
    ENABLE_REALTIME: process.env.ENABLE_REALTIME !== 'false',
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  };
}

// ============================================================================
// Environment Helper Functions
// ============================================================================

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = validateEnv();
  }
  return cachedEnv;
}

export function isDevelopment(): boolean {
  return getEnv().NODE_ENV === 'development';
}

export function isProduction(): boolean {
  return getEnv().NODE_ENV === 'production';
}

export function isTest(): boolean {
  return getEnv().NODE_ENV === 'test';
}

export function getDatabaseUrl(): string {
  return getEnv().DATABASE_URL;
}

export function getAppUrl(): string {
  return getEnv().APP_URL;
}

export function getAllowedOrigins(): string[] {
  const origins = getEnv().ALLOWED_ORIGINS;
  if (!origins) return [getEnv().APP_URL];
  return origins.split(',').map(o => o.trim());
}

export function isFeatureEnabled(feature: 'analytics' | 'errorTracking' | 'realtime'): boolean {
  const env = getEnv();
  switch (feature) {
    case 'analytics':
      return env.ENABLE_ANALYTICS;
    case 'errorTracking':
      return env.ENABLE_ERROR_TRACKING;
    case 'realtime':
      return env.ENABLE_REALTIME;
    default:
      return false;
  }
}

// ============================================================================
// Runtime Environment Checks
// ============================================================================

export function checkRequiredServices(): {
  database: boolean;
  auth: boolean;
  storage?: boolean;
  email?: boolean;
  sms?: boolean;
} {
  const env = getEnv();
  
  return {
    database: !!env.DATABASE_URL,
    auth: !!env.NEXTAUTH_SECRET && env.NEXTAUTH_SECRET.length >= 32,
    storage: !!(env.AWS_S3_BUCKET || env.CLOUDINARY_CLOUD_NAME),
    email: !!env.RESEND_API_KEY,
    sms: !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN),
  };
}

export function logEnvironmentStatus(): void {
  const env = getEnv();
  const services = checkRequiredServices();

  logger.info('🔧 Environment Status:', {
    mode: env.NODE_ENV,
    appUrl: env.APP_URL,
    database: services.database ? '✅' : '❌',
    auth: services.auth ? '✅' : '❌',
    storage: services.storage ? '✅' : '⚠️ (optional)',
    email: services.email ? '✅' : '⚠️ (optional)',
    sms: services.sms ? '✅' : '⚠️ (optional)',
    analytics: env.ENABLE_ANALYTICS ? '✅' : '❌',
    errorTracking: env.ENABLE_ERROR_TRACKING ? '✅' : '❌',
    realtime: env.ENABLE_REALTIME ? '✅' : '❌',
  });
}

// ============================================================================
// Secure Environment Access
// ============================================================================

/**
 * Safely gets environment variable with type checking
 * Throws in production if required variable is missing
 */
export function getRequiredEnv(key: keyof Env): string {
  const env = getEnv();
  const value = env[key];
  
  if (value === undefined || value === null || value === '') {
    if (isProduction()) {
      throw new Error(`Required environment variable ${key} is not set`);
    }
    logger.warn(`⚠️  Environment variable ${key} is not set in development`);
  }
  
  return String(value);
}

/**
 * Gets optional environment variable with default
 */
export function getOptionalEnv<T extends string | number | boolean>(
  key: keyof Env,
  defaultValue: T
): T {
  const env = getEnv();
  const value = env[key];
  
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  
  return value as T;
}
