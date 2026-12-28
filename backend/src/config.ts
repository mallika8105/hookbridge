import 'dotenv/config';

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required env var ${name}`);
  }
  return value;
}

const int = (name: string, fallback: number) => {
  const raw = process.env[name];
  const n = raw === undefined ? fallback : Number.parseInt(raw, 10);
  if (Number.isNaN(n)) throw new Error(`Env var ${name} must be an integer`);
  return n;
};

export const config = {
  port: int('PORT', 4000),
  databaseUrl: required('DATABASE_URL', 'postgres://hookbridge:hookbridge@localhost:5442/hookbridge'),
  redisUrl: required('REDIS_URL', 'redis://localhost:6390'),
  jwtSecret: required('JWT_SECRET', process.env.NODE_ENV === 'production' ? undefined : 'dev-only-secret'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? 'http://localhost:4000',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  /** Where the demo endpoints deliver to; inside containers this must be the API's service name. */
  mockTargetUrl: process.env.MOCK_TARGET_URL ?? `${process.env.PUBLIC_BASE_URL ?? 'http://localhost:4000'}/mock-target`,
  mockTargetEnabled: (process.env.MOCK_TARGET_ENABLED ?? 'true') === 'true',
  deliveryAttempts: int('DELIVERY_ATTEMPTS', 5),
  backoffDelayMs: int('BACKOFF_DELAY_MS', 2000),
  deliveryTimeoutMs: int('DELIVERY_TIMEOUT_MS', 10000),
  workerConcurrency: int('WORKER_CONCURRENCY', 20),
} as const;
