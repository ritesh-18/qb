// Imports the practice/ folders (the source of truth in Git) into the questions table.
// Adds and updates; never deletes. Questions that disappear from Git are archived so old
// submissions keep their link. Community questions (source = 'community') are never touched.
import { and, eq, notInArray, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { TRACK_INFO, TRACKS, type FileMap, type QuestionKind, type Track } from '@qbank/shared';
import type { Db } from '../db/db.js';
import { questions } from '../db/schema.js';

type NewQuestion = typeof questions.$inferInsert;

function readTree(dir: string, ext = '.ts'): FileMap {
  const out: FileMap = {};
  if (!existsSync(dir)) return out;
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      if (name === 'node_modules') continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith(ext)) out[relative(dir, p)] = readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return out;
}

const read = (p: string) => (existsSync(p) ? readFileSync(p, 'utf8') : '');

function titleOf(md: string, fallback: string): string {
  const h = /^#\s+(.+)$/m.exec(md)?.[1]?.trim() ?? fallback;
  return h.replace(/^\d+\s*[·.:\-–—]\s*/, '').trim();
}

function topicOf(md: string): string | null {
  const m = /\*\*(?:Topic|Pattern):\*\*\s*([^·\n]+)/.exec(md);
  return m?.[1]?.trim() ?? null;
}

function levelsOf(md: string): string[] {
  return [...md.matchAll(/^##\s+(L\d\b.*)$/gm)].map((m) => m[1]!.trim());
}

/** Maps question folder/file slug -> section heading, from the track README tables. */
function sectionsOf(trackDir: string): Map<string, string> {
  const map = new Map<string, string>();
  const readme = read(join(trackDir, 'README.md'));
  let section: string | null = null;
  for (const line of readme.split('\n')) {
    const h = /^###\s+(.+)$/.exec(line);
    if (h) section = h[1]!.trim();
    if (!section) continue;
    for (const m of line.matchAll(/\]\(\.\/([0-9][0-9a-z-]*)(?:\/README\.md|\.md)\)/g)) map.set(m[1]!, section);
  }
  return map;
}

const hashOf = (...parts: unknown[]) => createHash('sha1').update(JSON.stringify(parts)).digest('hex');

export function scanContent(contentDir: string): NewQuestion[] {
  const out: NewQuestion[] = [];
  for (const track of TRACKS) {
    const trackDir = join(contentDir, track);
    if (!existsSync(trackDir)) continue;
    const kind: QuestionKind = TRACK_INFO[track].kind;
    const sections = sectionsOf(trackDir);

    if (kind === 'reading') {
      for (const file of readdirSync(trackDir).sort()) {
        const m = /^(\d+)-[a-z0-9-]+\.md$/.exec(file);
        if (!m) continue;
        const slug = file.replace(/\.md$/, '');
        const readme = read(join(trackDir, file));
        const number = Number(m[1]);
        out.push({
          id: `${track}/${slug}`,
          track,
          number,
          slug,
          title: titleOf(readme, slug),
          topic: null,
          section: number === 0 ? 'Start here' : (sections.get(slug) ?? null),
          kind,
          readme,
          contentHash: hashOf(readme),
          source: 'git',
          published: true,
        });
      }
      continue;
    }

    for (const dir of readdirSync(trackDir).sort()) {
      const m = /^(\d+)-[a-z0-9-]+$/.exec(dir);
      const qdir = join(trackDir, dir);
      if (!m || !statSync(qdir).isDirectory() || !existsSync(join(qdir, 'README.md'))) continue;
      const readme = read(join(qdir, 'README.md'));
      const isBug = track === 'bug-squash';
      const answers = join(trackDir, 'answers', dir);
      const starterFiles = readTree(join(qdir, 'src'));
      const testFiles = readTree(join(qdir, 'tests'));
      const checks = readTree(join(qdir, 'checks'));
      const solutionFiles = readTree(isBug ? join(answers, 'solution') : join(qdir, 'solution'));
      const solutionMd = read(isBug ? join(answers, 'SOLUTION.md') : join(qdir, 'SOLUTION.md'));
      const levels = levelsOf(readme);
      out.push({
        id: `${track}/${dir}`,
        track,
        number: Number(m[1]),
        slug: dir,
        title: titleOf(readme, dir),
        topic: topicOf(readme),
        section: sections.get(dir) ?? null,
        kind,
        readme,
        solutionMd,
        starterFiles,
        testFiles,
        solutionFiles,
        levels: levels.length ? levels : isBug ? ['Visible tests', 'Hidden checks'] : [],
        hasChecks: Object.keys(checks).length > 0,
        // Hidden checks are part of the hash (so edits bump the version) but are not stored:
        // they only exist inside the sandbox image.
        contentHash: hashOf(readme, starterFiles, testFiles, checks, solutionFiles, solutionMd),
        source: 'git',
        published: true,
      });
    }
  }
  return out;
}

export interface SyncResult {
  added: number;
  updated: number;
  archived: number;
  total: number;
}

export async function syncContent(db: Db, contentDir: string): Promise<SyncResult> {
  const scanned = scanContent(contentDir);
  if (scanned.length === 0) throw new Error(`No questions found in ${contentDir}. Set CONTENT_DIR to the practice/ folder.`);

  const existing = await db
    .select({ id: questions.id, hash: questions.contentHash, archived: questions.archived })
    .from(questions)
    .where(eq(questions.source, 'git'));
  const known = new Map(existing.map((e) => [e.id, e]));

  let added = 0;
  let updated = 0;
  for (const q of scanned) {
    const prev = known.get(q.id);
    if (prev && prev.hash === q.contentHash && !prev.archived) continue;
    prev ? updated++ : added++;
    await db
      .insert(questions)
      .values(q)
      .onConflictDoUpdate({
        target: questions.id,
        set: {
          title: q.title,
          topic: q.topic,
          section: q.section,
          number: q.number,
          readme: q.readme,
          solutionMd: q.solutionMd ?? '',
          starterFiles: q.starterFiles ?? {},
          testFiles: q.testFiles ?? {},
          solutionFiles: q.solutionFiles ?? {},
          levels: q.levels ?? [],
          hasChecks: q.hasChecks ?? false,
          contentHash: q.contentHash,
          archived: false,
          updatedAt: sql`now()`,
        },
      });
  }

  const ids = scanned.map((q) => q.id);
  const gone = await db
    .update(questions)
    .set({ archived: true, updatedAt: sql`now()` })
    .where(and(eq(questions.source, 'git'), eq(questions.archived, false), notInArray(questions.id, ids)))
    .returning({ id: questions.id });

  return { added, updated, archived: gone.length, total: scanned.length };
}

export const isTrack = (t: string): t is Track => (TRACKS as readonly string[]).includes(t);
