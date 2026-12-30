import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import type { AppNotification } from '@qbank/shared';
import { api } from '@/lib/api';
import { keys, useNotifications } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { Button, Skeleton } from '@/components/ui';

type Data = { notifications: AppNotification[]; unread: number };

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useNotifications();
  const unread = q.data?.unread ?? 0;

  const markOne = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onMutate: (id) =>
      qc.setQueryData<Data>(keys.notifications, (old) =>
        old
          ? {
              unread: Math.max(0, old.unread - (old.notifications.find((n) => n.id === id && !n.readAt) ? 1 : 0)),
              notifications: old.notifications.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)),
            }
          : old,
      ),
  });
  const markAll = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onMutate: () =>
      qc.setQueryData<Data>(keys.notifications, (old) =>
        old ? { unread: 0, notifications: old.notifications.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })) } : old,
      ),
    onError: () => qc.invalidateQueries({ queryKey: keys.notifications }),
  });

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`} className="relative">
          <Bell />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-[2px] bg-fail px-1 font-mono text-[10px] font-medium leading-none text-white ring-2 ring-background">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-[3px] border border-foreground/30 bg-popover text-popover-foreground shadow-[6px_6px_0_0_color-mix(in_oklab,var(--color-foreground)_10%,transparent)] data-[state=open]:animate-fade-in"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            <Button variant="ghost" size="sm" disabled={!unread} onClick={() => markAll.mutate()}>
              <CheckCheck /> Mark all read
            </Button>
          </div>
          <div className="max-h-[26rem] overflow-y-auto scroll-thin">
            {q.isPending ? (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                ))}
              </div>
            ) : q.isError ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Couldn't load notifications.</p>
            ) : !q.data?.notifications.length ? (
              <div className="flex flex-col items-center gap-2 p-8 text-center">
                <BellOff className="size-6 text-muted-foreground" />
                <p className="text-sm font-medium">You're all caught up</p>
                <p className="text-xs text-muted-foreground">Reminders and run results will show up here.</p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {q.data.notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      className={cn('flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/60', !n.readAt && 'bg-mark/20')}
                      onClick={() => {
                        if (!n.readAt) markOne.mutate(n.id);
                        if (n.link) {
                          setOpen(false);
                          navigate(n.link);
                        }
                      }}
                    >
                      <span className={cn('mt-1.5 size-2 shrink-0 rounded-[1px]', n.readAt ? 'bg-transparent' : 'bg-fail')} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{n.title}</span>
                        {n.body && <span className="line-clamp-2 block text-xs text-muted-foreground">{n.body}</span>}
                        <span className="mt-1 block text-[11px] text-muted-foreground/80">
                          {formatDistanceToNowStrict(new Date(n.createdAt), { addSuffix: true })}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
