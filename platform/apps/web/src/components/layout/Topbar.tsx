import { Bot, Menu, PanelLeftOpen, Search } from 'lucide-react';
import { aiPanel } from '@/hooks/useAi';
import { useLocation } from 'react-router';
import { Button, Tooltip } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { CMD_KEY, openCommandBar } from '@/components/terminal/CommandBar';
import { NotificationBell } from './NotificationBell';
import { UserMenu } from './UserMenu';

/** Path-like breadcrumb of where you are: ~/practice/dsa/001-two-sum */
function usePwd() {
  const { pathname } = useLocation();
  const q = pathname.match(/^\/q\/([^/]+)\/([^/]+)/);
  if (q) return `~/practice/${q[1]}/${q[2]}`;
  const t = pathname.match(/^\/tracks\/([^/]+)/);
  if (t) return `~/practice/${t[1]}`;
  return `~${pathname === '/dashboard' ? '' : pathname}`;
}

export function Topbar({ onMenu, sidebarOpen, onShowSidebar }: { onMenu: () => void; sidebarOpen: boolean; onShowSidebar: () => void }) {
  const pwd = usePwd();
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-3 sm:px-5">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu />
      </Button>
      {!sidebarOpen && (
        <>
          <Tooltip content={`Show sidebar (${CMD_KEY.startsWith('⌘') ? '⌘' : 'Ctrl'} + \\)`}>
            <Button variant="ghost" size="icon" className="hidden lg:inline-flex" onClick={onShowSidebar} aria-label="Show sidebar">
              <PanelLeftOpen strokeWidth={1.75} />
            </Button>
          </Tooltip>
          <span className="mr-1 hidden lg:inline">
            <Logo to="/dashboard" />
          </span>
        </>
      )}
      <button
        type="button"
        onClick={openCommandBar}
        className="group flex h-8 max-w-md flex-1 items-center gap-2 rounded-[3px] bg-muted/70 px-2.5 text-left font-mono text-[12.5px] text-muted-foreground transition-colors hover:bg-muted"
        aria-label="Search or run a command"
      >
        <Search className="size-4 shrink-0" />
        <span className="truncate">
          <span className="text-ink-2">{pwd}</span> $ <span className="hidden sm:inline">search or run a command</span>
          <span className="ml-0.5 inline-block h-[13px] w-[6px] translate-y-[2px] bg-brand/70 animate-blink" />
        </span>
        <kbd className="ml-auto hidden shrink-0 border border-border bg-background px-1.5 text-[11px] sm:inline">{CMD_KEY}</kbd>
      </button>
      <div className="ml-auto flex items-center gap-1">
        <Tooltip content={`Study assistant (${CMD_KEY.startsWith('⌘') ? '⌘' : 'Ctrl'} + J)`}>
          <Button variant="outline" size="sm" className="mr-1 gap-1.5 font-mono text-[12px]" onClick={aiPanel.toggle} aria-label="Ask AI">
            <Bot className="text-brand" /> <span className="hidden sm:inline">ask ai</span>
          </Button>
        </Tooltip>
        <NotificationBell />
        <ThemeToggle />
        <div className="ml-1">
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
