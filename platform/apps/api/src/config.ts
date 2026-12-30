import { join } from 'node:path';

function bool(name: string, fallback: boolean): boolean {
  const v = process.env[name];
  return v === undefined ? fallback : ['1', 'true', 'yes'].includes(v.toLowerCase());
}

function bedrockApi(v: string | undefined): 'mantle' | 'runtime' | 'converse' {
  const x = (v ?? '').trim().toLowerCase();
  return x === 'runtime' || x === 'converse' ? x : 'mantle';
}

type Effort = 'low' | 'medium' | 'high' | null;
function effort(v: string | undefined, fallback: Exclude<Effort, null>): Effort {
  const x = (v ?? '').trim().toLowerCase();
  if (x === 'none' || x === 'off') return null;
  return x === 'low' || x === 'medium' || x === 'high' ? x : fallback;
}

const env = process.env.NODE_ENV ?? 'development';

export const config = {
  env,
  isProd: env === 'production',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://qbank:qbank@localhost:5544/qbank',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6390',
  /** Public URL of the web app, used in emails and redirects. */
  appUrl: (process.env.APP_URL ?? 'http://localhost:5180').replace(/\/$/, ''),
  /** Public URL of the API (for the Google OAuth callback). */
  apiUrl: (process.env.API_URL ?? 'http://localhost:5180').replace(/\/$/, ''),
  /** Extra origins allowed to call the API (comma-separated). APP_URL is always allowed. */
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  cookieSecure: bool('COOKIE_SECURE', env === 'production'),
  sessionDays: Number(process.env.SESSION_DAYS ?? 30),
  inviteOnly: bool('INVITE_ONLY', true),
  contentDir: process.env.CONTENT_DIR ?? join(process.cwd(), '../../..'),
  smtpUrl: process.env.SMTP_URL ?? 'smtp://localhost:1026',
  mailFrom: process.env.MAIL_FROM ?? 'Interview Practice <no-reply@qbank.local>',
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  },
  runsPerMinute: Number(process.env.RUNS_PER_MINUTE ?? 12),
  speech: {
    /** Our Kokoro + faster-whisper server (apps/speech), e.g. http://10.0.1.20:8000. Empty = AWS only. */
    url: (process.env.SPEECH_URL ?? '').replace(/\/$/, ''),
    token: process.env.SPEECH_TOKEN ?? '',
    /** "mock" makes canned audio and text, for tests without a speech server or AWS. */
    mock: (process.env.SPEECH_PROVIDER ?? '').toLowerCase() === 'mock',
    /** AWS region for the Polly / Transcribe fallback (defaults to AWS_REGION). */
    awsRegion: process.env.SPEECH_AWS_REGION || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1',
  },
  interview: {
    /** Mock interviews a person can start per day. */
    dailyLimit: Number(process.env.INTERVIEW_DAILY_LIMIT ?? 6),
    /** Interviewer replies per interview (a 45-minute round is ~30-40). */
    maxTurns: Number(process.env.INTERVIEW_MAX_TURNS ?? 80),
    perMinute: Number(process.env.INTERVIEW_PER_MINUTE ?? 20),
    /** Output budget per interviewer reply and for the scorecard (reasoning models think first). */
    replyTokens: Number(process.env.INTERVIEW_REPLY_TOKENS ?? 2500),
    reportTokens: Number(process.env.INTERVIEW_REPORT_TOKENS ?? 8000),
  },
  ai: {
    /** "bedrock" | "openai" | "gemini" | "mock" (local testing, no key) | "" (off) */
    provider: (process.env.AI_PROVIDER ?? '').trim().toLowerCase(),
    openaiKey: process.env.OPENAI_API_KEY ?? '',
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    openaiBaseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    geminiKey: process.env.GEMINI_API_KEY ?? '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    geminiBaseUrl: (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, ''),
    /**
     * Claude in Amazon Bedrock (bedrock-mantle endpoint). Auth comes from the AWS chain: the EC2 instance role,
     * AWS_PROFILE, AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY, or a Bedrock API key in AWS_BEARER_TOKEN_BEDROCK.
     * The "fast" model answers quick modes; the "smart" model handles AI_SMART_MODES.
     */
    bedrock: {
      region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'ap-south-1',
      /**
       * "mantle" = Claude in Amazon Bedrock (Messages API, model IDs like anthropic.claude-haiku-5-5).
       * "runtime" = bedrock-runtime (InvokeModel, inference-profile IDs like global.anthropic.claude-haiku-5-5).
       * "converse" = Bedrock's Converse API: any text model, e.g. us.moonshotai.kimi-k3.1.
       */
      api: bedrockApi(process.env.BEDROCK_API),
      fastModel: process.env.BEDROCK_MODEL_FAST || 'anthropic.claude-haiku-5-5',
      smartModel: process.env.BEDROCK_MODEL_SMART || 'anthropic.claude-sonnet-5-5',
      /** "none" leaves effort out, for older models (Haiku 4.5 and earlier) that reject it. */
      fastEffort: effort(process.env.BEDROCK_EFFORT_FAST, 'low'),
      smartEffort: effort(process.env.BEDROCK_EFFORT_SMART, 'medium'),
      /** Includes the model's thinking, so it's higher than AI_MAX_OUTPUT_TOKENS. */
      maxTokens: Number(process.env.BEDROCK_MAX_TOKENS ?? 4000),
      /** Only for tests or a proxy; normally derived from the region. */
      baseUrl: process.env.BEDROCK_BASE_URL || undefined,
      /** USD per 1M tokens, for the admin cost estimate only (global endpoint list prices; check yours). */
      fastPrice: { in: Number(process.env.BEDROCK_PRICE_FAST_IN ?? 0.1), out: Number(process.env.BEDROCK_PRICE_FAST_OUT ?? 0.5) },
      smartPrice: { in: Number(process.env.BEDROCK_PRICE_SMART_IN ?? 2), out: Number(process.env.BEDROCK_PRICE_SMART_OUT ?? 10) },
    },
    /** Modes sent to the smart model (Bedrock only). The rest use the fast one. */
    smartModes: (process.env.AI_SMART_MODES ?? 'review,interview,feedback').split(',').map((s) => s.trim()).filter(Boolean),
    dailyLimit: Number(process.env.AI_DAILY_LIMIT ?? 40),
    perMinute: Number(process.env.AI_PER_MINUTE ?? 8),
    maxOutputTokens: Number(process.env.AI_MAX_OUTPUT_TOKENS ?? 900),
    /** USD per 1M tokens, for the admin cost estimate only. */
    priceIn: Number(process.env.AI_PRICE_IN_PER_M ?? 0.4),
    priceOut: Number(process.env.AI_PRICE_OUT_PER_M ?? 1.6),
  },
};

export const googleEnabled = () => Boolean(config.google.clientId && config.google.clientSecret);
