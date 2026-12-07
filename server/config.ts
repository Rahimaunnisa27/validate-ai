import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

const WEAK_PLACEHOLDER_PATTERNS = [
  /^CHANGE_ME/i,
  /^REPLACE_ME/i,
  /^YOUR_/i,
  /^EXAMPLE/i,
  /^DEFAULT/i,
  /^SECRET$/i,
  /^PASSWORD$/i,
];

export function isWeakOrDefaultSecret(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (trimmed.length < 32) return true;
  return WEAK_PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

export function assertValidProductionSecrets(env: NodeJS.ProcessEnv = process.env): void {
  if ((env.NODE_ENV || '').trim() !== 'production') {
    return;
  }

  for (const envName of ['SECRET_KEY', 'REFRESH_SECRET_KEY'] as const) {
    const val = env[envName];
    if (!val || !val.trim()) {
      throw new Error(
        `[config] Fatal: ${envName} is required in production and cannot be empty.`,
      );
    }
    const trimmed = val.trim();
    if (WEAK_PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed))) {
      throw new Error(
        `[config] Fatal: ${envName} cannot use a default or example placeholder value in production.`,
      );
    }
    if (trimmed.length < 32) {
      throw new Error(
        `[config] Fatal: ${envName} must be at least 32 characters long in production.`,
      );
    }
  }

  if (env.SECRET_KEY!.trim() === env.REFRESH_SECRET_KEY!.trim()) {
    throw new Error(
      '[config] Fatal: SECRET_KEY and REFRESH_SECRET_KEY must be distinct values in production.',
    );
  }
}

assertValidProductionSecrets(process.env);

// Ephemeral fallback in development so the app runs cleanly out-of-the-box without leaking hardcoded production keys.
const devFallbackSecret = crypto.randomBytes(32).toString('hex');
const devFallbackRefreshSecret = crypto.randomBytes(32).toString('hex');

function resolveSecret(envName: string, fallback: string): string {
  const value = process.env[envName];
  if (value && value.trim().length >= 16 && !value.startsWith('CHANGE_ME')) {
    return value.trim();
  }
  return fallback;
}

function resolveTrustProxy(raw: string | undefined): boolean | number {
  if (raw === undefined || raw.trim() === '') {
    return 1;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  const parsed = Number(normalized);
  if (Number.isInteger(parsed) && parsed >= 0) {
    return parsed;
  }
  return 1;
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  trustProxy: resolveTrustProxy(process.env.TRUST_PROXY),
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databasePath: process.env.DATABASE_PATH || './data/venturepilot.db',
  secretKey: resolveSecret('SECRET_KEY', devFallbackSecret),
  refreshSecretKey: resolveSecret('REFRESH_SECRET_KEY', devFallbackRefreshSecret),
  accessTokenExpireMinutes: Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES) || 15,
  refreshTokenExpireDays: Number(process.env.REFRESH_TOKEN_EXPIRE_DAYS) || 7,
  llmProvider: process.env.LLM_PROVIDER || 'gemini',
  llmModel: process.env.LLM_MODEL || 'gemini-2.5-flash',
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.LLM_API_KEY || '',
  sonarApiKey: process.env.SONAR_API_KEY || '',
  embeddingModel: process.env.EMBEDDING_MODEL || 'gemini-embedding-001',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'noreply@venturepilot.local',
  demoMode: process.env.DEMO_MODE === 'true',
};

export interface IntegrationStatusItem {
  key: string;
  name: string;
  configured: boolean;
  reachable: boolean;
  phase: string;
  statusLabel: 'Configured' | 'Not configured' | 'Dev fallback';
  message: string;
  setupSteps: string[];
}

export function getIntegrationStatuses(
  dbReachable: boolean,
  geminiInfo?: {
    checked: boolean;
    resolvedLlmModel: string;
    resolvedEmbeddingModel: string;
    usedAutoFallback: boolean;
    error: string | null;
  },
): {
  integrations: IntegrationStatusItem[];
  flags: { demoMode: boolean; nodeEnv: string };
} {
  const hasRealSecret =
    Boolean(process.env.SECRET_KEY) && !String(process.env.SECRET_KEY).startsWith('CHANGE_ME');
  const hasLlm = Boolean(config.geminiApiKey && !config.geminiApiKey.startsWith('MY_'));
  const hasSonar = Boolean(config.sonarApiKey);
  const hasEmail = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
  const activeLlmModel = geminiInfo?.resolvedLlmModel || config.llmModel;
  const activeEmbModel = geminiInfo?.resolvedEmbeddingModel || config.embeddingModel;
  const llmReachable = hasLlm && (!geminiInfo?.checked || !geminiInfo.error);

  return {
    integrations: [
      {
        key: 'database',
        name: 'SQLite Database & Migrations',
        configured: true,
        reachable: dbReachable,
        phase: 'Phase 1',
        statusLabel: dbReachable ? 'Configured' : 'Not configured',
        message: dbReachable
          ? 'Embedded SQLite database connected with foreign keys and versioned migrations.'
          : 'Database file is unreachable.',
        setupSteps: [
          'Verify DATABASE_PATH in .env (defaults to ./data/venturepilot.db).',
          'Ensure the runtime process has write permission to the data directory.',
        ],
      },
      {
        key: 'auth',
        name: 'JWT Cookie Authentication',
        configured: hasRealSecret,
        reachable: true,
        phase: 'Phase 1',
        statusLabel: hasRealSecret ? 'Configured' : 'Dev fallback',
        message: hasRealSecret
          ? 'Signing access and refresh tokens with configured SECRET_KEY.'
          : 'Using an ephemeral development SECRET_KEY. Sessions reset on server restart.',
        setupSteps: [
          'Set SECRET_KEY and REFRESH_SECRET_KEY (32+ random characters) in Secrets or .env.',
        ],
      },
      {
        key: 'llm',
        name: `LLM Provider (${config.llmProvider})`,
        configured: hasLlm && !geminiInfo?.error,
        reachable: llmReachable,
        phase: 'Phase 2',
        statusLabel:
          hasLlm && !geminiInfo?.error
            ? 'Configured'
            : hasLlm && geminiInfo?.error
              ? 'Dev fallback'
              : 'Not configured',
        message:
          hasLlm && geminiInfo?.error
            ? `Startup model check failed: ${geminiInfo.error}`
            : hasLlm
              ? `Configured with free-tier Flash model ${activeLlmModel}${
                  geminiInfo?.usedAutoFallback ? ' (auto-selected from accessible models)' : ''
                }.`
              : 'GEMINI_API_KEY / LLM_API_KEY is missing. AI validation reports will show "Not configured" in Phase 2.',
        setupSteps: [
          'Obtain a free Gemini API key from Google AI Studio.',
          'Add GEMINI_API_KEY to AI Studio Settings > Secrets (or .env).',
        ],
      },
      {
        key: 'sonar',
        name: 'Sonar Research API (Perplexity)',
        configured: hasSonar,
        reachable: hasSonar,
        phase: 'Phase 2–3',
        statusLabel: hasSonar ? 'Configured' : config.demoMode ? 'Dev fallback' : 'Not configured',
        message: hasSonar
          ? 'Perplexity Sonar API key is configured for cited market research.'
          : config.demoMode
            ? 'SONAR_API_KEY is missing, but DEMO_MODE=true provides sample sources tagged "DEMO DATA".'
            : 'SONAR_API_KEY is missing. Market claims without live sources will be marked "Unverified".',
        setupSteps: [
          'Create an API key in Perplexity API Settings.',
          'Add SONAR_API_KEY to your environment Secrets (or enable DEMO_MODE=true for demo citations).',
        ],
      },
      {
        key: 'embeddings',
        name: `Embeddings (${activeEmbModel})`,
        configured: hasLlm || activeEmbModel === 'local-hash-256',
        reachable: llmReachable || activeEmbModel === 'local-hash-256',
        phase: 'Phase 2',
        statusLabel:
          activeEmbModel === 'local-hash-256'
            ? 'Dev fallback'
            : hasLlm
              ? 'Configured'
              : 'Not configured',
        message:
          activeEmbModel === 'local-hash-256'
            ? 'Using local deterministic embedding fallback (local-hash-256) for per-user cosine similarity.'
            : hasLlm
              ? `Using Gemini Embeddings (${activeEmbModel}) for per-user cosine similarity (auto-falls back to local-hash-256 if unavailable).`
              : 'GEMINI_API_KEY is missing. Local embedding fallback activates automatically during validation if needed.',
        setupSteps: ['Add GEMINI_API_KEY in Settings > Secrets to use free-tier Gemini embeddings.'],
      },
      {
        key: 'email',
        name: 'Email / SMTP Delivery',
        configured: hasEmail,
        reachable: hasEmail,
        phase: 'Phase 1+',
        statusLabel: hasEmail ? 'Configured' : 'Not configured',
        message: hasEmail
          ? `SMTP configured (${config.smtpHost}:${config.smtpPort}).`
          : 'SMTP_* variables are not set. Password reset links log to server console in dev mode; contact messages still save to database.',
        setupSteps: [
          'Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in .env.',
        ],
      },
    ],
    flags: {
      demoMode: config.demoMode,
      nodeEnv: config.nodeEnv,
    },
  };
}
