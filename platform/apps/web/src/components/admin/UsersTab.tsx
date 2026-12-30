import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDistanceToNowStrict } from 'date-fns';
import { MoreHorizontal, Shield, ShieldOff, UserCheck, UserX, Users } from 'lucide-react';
import type { AdminUser, Role } from '@qbank/shared';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { keys, useAdminUsers } from '@/lib/queries';
import { initials } from '@/lib/utils';
import { Badge, Button, Card, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, EmptyState, ErrorState, Skeleton } from '@/components/ui';

export function UsersTab() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const q = useAdminUsers();
  const m = useMutation({
    mutationFn: ({ id, ...body }: { id: string; disabled?: boolean; role?: Role }) => api.patch(`/admin/users/${id}`, body),
    onMutate: ({ id, ...patch }) => qc.setQueryData<AdminUser[]>(keys.adminUsers, (old) => old?.map((u) => (u.id === id ? { ...u, ...patch } : u))),
    onSuccess: () => toast.success('User updated'),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.adminUsers }),
  });

  if (q.isPending) return <Skeleton className="h-64" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data.length) return <EmptyState icon={Users} title="No users yet" />;

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3 text-right">Solved</th>
              <th className="px-4 py-3 text-right">Runs</th>
              <th className="px-4 py-3">Last active</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {q.data.map((u) => (
              <tr key={u.id} className={u.disabled ? 'opacity-60' : 'hover:bg-accent/30'}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-[3px] border border-border text-[12px] font-semibold text-ink-2">{initials(u.name)}</span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {u.name} {u.id === me?.id && <span className="text-xs text-muted-foreground">(you)</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {u.email} {!u.emailVerified && '· unverified'}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {u.role === 'admin' ? <Badge>Admin</Badge> : <Badge variant="outline">User</Badge>}
                    {u.disabled && <Badge variant="destructive">Disabled</Badge>}
                  </div>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{u.solved}</td>
                <td className="px-4 py-3 text-right tabular-nums">{u.submissions}</td>
                <td className="px-4 py-3 text-muted-foreground">{u.lastActiveAt ? formatDistanceToNowStrict(new Date(u.lastActiveAt), { addSuffix: true }) : 'Never'}</td>
                <td className="px-4 py-3 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="User actions" disabled={u.id === me?.id}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {u.role === 'admin' ? (
                        <DropdownMenuItem onSelect={() => m.mutate({ id: u.id, role: 'user' })}>
                          <ShieldOff /> Remove admin
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onSelect={() => m.mutate({ id: u.id, role: 'admin' })}>
                          <Shield /> Make admin
                        </DropdownMenuItem>
                      )}
                      {u.disabled ? (
                        <DropdownMenuItem onSelect={() => m.mutate({ id: u.id, disabled: false })}>
                          <UserCheck /> Enable account
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onSelect={() => m.mutate({ id: u.id, disabled: true })} className="text-destructive focus:text-destructive">
                          <UserX /> Disable account
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
