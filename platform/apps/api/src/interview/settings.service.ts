import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { INTERVIEW_KINDS, InterviewSettingsSchema, type InterviewSettings } from '@qbank/shared';
import { config } from '../config.js';
import { appSettings, DB, type Db } from '../db/db.js';
import { REDIS } from '../redis/redis.module.js';

const KEY = 'interview';
const CACHE = 'settings:interview:saved';

/** Defaults come from .env, so a fresh install behaves sensibly before anyone opens Admin → Interview. */
export function defaultInterviewSettings(): InterviewSettings {
  return {
    enabled: true,
    kinds: [...INTERVIEW_KINDS],
    durations: [15, 30, 45],
    defaultDuration: 30,
    dailyLimit: config.interview.dailyLimit,
    maxTurns: config.interview.maxTurns,
    perMinute: config.interview.perMinute,
    model: '',
    replyTokens: config.interview.replyTokens,
    reportTokens: config.interview.reportTokens,
    voiceEnabled: true,
    defaultVoice: 'af_heart',
    speechRate: 1,
    autoSendMs: 2200,
    interviewerNames: { coding: 'Maya', system_design: 'Arjun', behavioral: 'Priya', custom: 'Alex' },
    extraInstructions: '',
    speechProvider: 'auto',
    speechTimeoutMs: 4000,
    pollyEngine: 'neural',
  };
}

@Injectable()
export class InterviewSettingsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /**
   * Saved values over the defaults, merged on every read (the cache holds only what was saved), so settings
   * added in later versions always get their default.
   */
  async get(): Promise<InterviewSettings> {
    let saved: Record<string, unknown> | null;
    const hit = await this.redis.get(CACHE);
    if (hit) saved = JSON.parse(hit) as Record<string, unknown> | null;
    else {
      const [row] = await this.db.select().from(appSettings).where(eq(appSettings.key, KEY)).limit(1);
      saved = row?.value ?? null;
      await this.redis.set(CACHE, JSON.stringify(saved), 'EX', 60);
    }
    const defaults = defaultInterviewSettings();
    const merged = { ...defaults, ...(saved ?? {}) } as InterviewSettings;
    // Rounds added after the settings were saved start switched on (saves record which rounds existed).
    if (saved && Array.isArray(saved.kinds)) {
      const known = Array.isArray(saved.knownKinds) ? (saved.knownKinds as string[]) : ['coding', 'system_design', 'behavioral'];
      merged.kinds = [...merged.kinds, ...INTERVIEW_KINDS.filter((k) => !known.includes(k) && !merged.kinds.includes(k))];
    }
    merged.interviewerNames = { ...defaults.interviewerNames, ...(merged.interviewerNames ?? {}) };
    const parsed = InterviewSettingsSchema.safeParse(merged);
    return parsed.success ? (parsed.data as InterviewSettings) : defaults;
  }

  async update(value: InterviewSettings, userId: string): Promise<InterviewSettings> {
    const stored = { ...value, knownKinds: [...INTERVIEW_KINDS] } as unknown as Record<string, unknown>;
    await this.db
      .insert(appSettings)
      .values({ key: KEY, value: stored, updatedBy: userId })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: stored, updatedBy: userId, updatedAt: new Date() } });
    await this.redis.del(CACHE);
    return this.get();
  }

  async reset(userId: string): Promise<InterviewSettings> {
    return this.update(defaultInterviewSettings(), userId);
  }
}
