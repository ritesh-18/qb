import { NavLink, useLocation } from 'react-router';
import { Activity, CalendarDays, Mic, ChevronDown, LayoutDashboard, Library, PencilRuler, PanelLeftClose, Shield, Trophy, UserPlus, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { ALL_TRACKS } from '@/lib/tracks';
import { useAuth } from '@/lib/auth';
import { useTracks } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/Logo';
import { Tooltip } from '@/components/ui';

function Item({ to, icon: Icon, label, end, onNavigate }: { to: string; icon: LucideIcon; label: string; end?: boolean; onNavigate?: () => void }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'relative flex items-center gap-2.5 px-2.5 py-1.5 text-sm transition-colors',
          isActive
            ? 'font-medium text-foreground before:absolute before:-left-3 before:top-1 before:bottom-1 before:w-[3px] before:bg-foreground'
            : 'text-ink-2 hover:text-foreground',
        )
      }
    >
      <Icon className="size-4 shrink-0 opacity-70" strokeWidth={1.75} />
      {label}
    </NavLink>
  );
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export function Sidebar({
  onNavigate,
  onClose,
  closeLabel = 'Hide sidebar',
  closeIcon = 'panel',
}: {
  onNavigate?: () => void;
  onClose?: () => void;
  closeLabel?: string;
  closeIcon?: 'panel' | 'x';
}) {
  const { user } = useAuth();
  const location = useLocation();
  const tracks = useTracks();
  const [open, setOpen] = useState(true);
  const progress = new Map(tracks.data?.map((t) => [t.id, t]) ?? []);
  const onTracks = location.pathname === '/tracks';

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between pl-5 pr-2">
        <Logo to="/dashboard" />
        {onClose && (
          <Tooltip content={closeIcon === 'x' ? closeLabel : `${closeLabel} (${isMac ? '⌘' : 'Ctrl'} + \\)`} side="right">
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="grid size-8 place-items-center rounded-[3px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {closeIcon === 'x' ? <X className="size-4" /> : <PanelLeftClose className="size-4" strokeWidth={1.75} />}
            </button>
          </Tooltip>
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3 scroll-thin">
        <Item to="/dashboard" icon={LayoutDashboard} label="Dashboard" onNavigate={onNavigate} />
        <div>
          <div className={cn('relative flex items-center transition-colors', onTracks ? 'font-medium text-foreground before:absolute before:-left-3 before:top-1 before:bottom-1 before:w-[3px] before:bg-foreground' : 'text-ink-2 hover:text-foreground')}>
            <NavLink to="/tracks" end onClick={onNavigate} className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 text-sm">
              <Library className="size-4 opacity-70" strokeWidth={1.75} />
              Tracks
            </NavLink>
            <button
              type="button"
              aria-label={open ? 'Collapse tracks' : 'Expand tracks'}
              onClick={() => setOpen((o) => !o)}
              className="mr-1 rounded-[2px] p-1 hover:bg-accent"
            >
              <ChevronDown className={cn('size-3.5 transition-transform', !open && '-rotate-90')} />
            </button>
          </div>
          {open && (
            <div className="mb-1 ml-[18px] mt-0.5 border-l border-dashed border-foreground/20 pl-2">
              {ALL_TRACKS.map((t) => {
                const p = progress.get(t.id);
                const active = location.pathname.startsWith(`/tracks/${t.id}`) || location.pathname.startsWith(`/q/${t.id}/`);
                return (
                  <NavLink
                    key={t.id}
                    to={`/tracks/${t.id}`}
                    onClick={onNavigate}
                    className={cn(
                      'group flex items-center gap-2 rounded-[2px] px-2 py-[5px] font-mono text-[12.5px] transition-colors',
                      active ? 'bg-foreground text-background' : 'text-ink-2 hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <span className="flex-1 truncate">{t.folder}</span>
                    {p && p.total > 0 && (
                      <span className={cn('text-[11px] tabular-nums', active ? 'text-background/70' : 'text-muted-foreground')}>
                        {p.solved}/{p.total}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          )}
        </div>
        <Item to="/interview" icon={Mic} label="Mock interview" onNavigate={onNavigate} />
        <Item to="/calendar" icon={CalendarDays} label="Calendar" onNavigate={onNavigate} />
        <Item to="/leaderboard" icon={Trophy} label="Leaderboard" onNavigate={onNavigate} />
        <Item to="/activity" icon={Activity} label="Activity" onNavigate={onNavigate} />
        <Item to="/create" icon={PencilRuler} label="My questions" onNavigate={onNavigate} />
        {user?.role === 'admin' && (
          <>
            <div className="label px-2.5 pb-1 pt-5">Admin</div>
            <Item to="/admin/invites" icon={UserPlus} label="Invite friends" onNavigate={onNavigate} />
            <Item to="/admin" icon={Shield} label="Admin" end onNavigate={onNavigate} />
          </>
        )}
      </nav>
      <div className="border-t border-border px-5 py-3">
        <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">~/practice · invite only</p>
      </div>
    </div>
  );
}
