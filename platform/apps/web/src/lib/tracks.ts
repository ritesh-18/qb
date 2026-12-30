import { Brain, Bug, Database, Lightbulb, MessagesSquare, Network, Server, type LucideIcon } from 'lucide-react';
import { TRACKS, TRACK_INFO, type Track } from '@qbank/shared';

export interface TrackMeta {
  icon: LucideIcon;
  /** Expected question count, shown on the landing page before login. */
  count: number;
  unit: string;
  /** The folder name in practice/, shown as the track's tag ("dsa/"). */
  folder: string;
  /** Text colour for the track's ink (tags, icons). */
  tone: string;
  /** Fill for bars and dots. */
  bar: string;
}

// Each track gets an "ink" colour, muted enough to sit on paper without shouting.
export const TRACK_META: Record<Track, TrackMeta> = {
  sde: { icon: Server, count: 110, unit: 'questions', folder: 'sde/', tone: 'text-[#23477a] dark:text-[#9bb8e3]', bar: 'bg-[#23477a] dark:bg-[#9bb8e3]' },
  ai: { icon: Brain, count: 100, unit: 'questions', folder: 'ai/', tone: 'text-[#6b3a6e] dark:text-[#d1a3d3]', bar: 'bg-[#6b3a6e] dark:bg-[#d1a3d3]' },
  dsa: { icon: Database, count: 150, unit: 'problems', folder: 'dsa/', tone: 'text-[#176a45] dark:text-[#7cc9a0]', bar: 'bg-[#176a45] dark:bg-[#7cc9a0]' },
  'bug-squash': { icon: Bug, count: 20, unit: 'rounds', folder: 'bug-squash/', tone: 'text-[#b0331c] dark:text-[#f08a6a]', bar: 'bg-[#b0331c] dark:bg-[#f08a6a]' },
  hld: { icon: Network, count: 25, unit: 'designs', folder: 'hld/', tone: 'text-[#8a560c] dark:text-[#e0b27a]', bar: 'bg-[#8a560c] dark:bg-[#e0b27a]' },
  behavioral: { icon: MessagesSquare, count: 40, unit: 'questions', folder: 'behavioral/', tone: 'text-[#2f5d62] dark:text-[#8fc1c6]', bar: 'bg-[#2f5d62] dark:bg-[#8fc1c6]' },
  puzzles: { icon: Lightbulb, count: 30, unit: 'puzzles', folder: 'puzzles/', tone: 'text-[#5b4a2e] dark:text-[#cdb88f]', bar: 'bg-[#5b4a2e] dark:bg-[#cdb88f]' },
};

export const ALL_TRACKS = TRACKS.map((id) => ({ ...TRACK_INFO[id], ...TRACK_META[id] }));

export function isTrack(t: string | undefined): t is Track {
  return !!t && (TRACKS as readonly string[]).includes(t);
}
