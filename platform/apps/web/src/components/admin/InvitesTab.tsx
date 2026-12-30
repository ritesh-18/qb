import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format, formatDistanceToNowStrict, isPast } from 'date-fns';
import { Copy, Mail, Plus, Send, Ticket, Trash2 } from 'lucide-react';
import type { Invite } from '@qbank/shared';
import { api, errorMessage } from '@/lib/api';
import { keys, useAdminInvites } from '@/lib/queries';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ConfirmDialog, EmptyState, ErrorState, Field, Input, Skeleton, Tooltip } from '@/components/ui';

function inviteState(i: Invite) {
  if (i.usedAt) return <Badge variant="secondary">Used{i.usedByName ? ` by ${i.usedByName}` : ''}</Badge>;
  if (isPast(new Date(i.expiresAt))) return <Badge variant="destructive">Expired</Badge>;
  return <Badge variant="success">Active</Badge>;
}

function copy(text: string) {
  void navigator.clipboard?.writeText(text).then(
    () => toast.success('Invite link copied'),
    () => toast.error("Couldn't copy. Select the link and copy it manually."),
  );
}

export function InvitesTab({ hideCreate }: { hideCreate?: boolean } = {}) {
  const qc = useQueryClient();
  const q = useAdminInvites();
  const [email, setEmail] = useState('');
  const [days, setDays] = useState('14');
  const [toDelete, setToDelete] = useState<Invite | null>(null);

  const create = useMutation({
    mutationFn: () => api.post<Invite>('/admin/invites', { email: email.trim() || null, days: Number(days) || 14 }),
    onSuccess: (inv) => {
      setEmail('');
      void qc.invalidateQueries({ queryKey: keys.adminInvites });
      toast.success('Invite created', { action: { label: 'Copy link', onClick: () => copy(inv.link) } });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => api.del(`/admin/invites/${id}`),
    onSuccess: () => {
      setToDelete(null);
      void qc.invalidateQueries({ queryKey: keys.adminInvites });
      toast.success('Invite deleted');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const send = useMutation({
    mutationFn: (id: string) => api.post<{ ok: true }>(`/admin/invites/${id}/send`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.adminInvites });
      toast.success('Invite email sent');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="space-y-6">
      {!hideCreate && <Card>
        <CardHeader>
          <CardTitle>Create an invite</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <Field label="Email (optional)" htmlFor="inv-email" hint="Locks the invite to this address.">
              <Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="friend@example.com" />
            </Field>
            <Field label="Valid for (days)" htmlFor="inv-days" hint="1–60">
              <Input id="inv-days" type="number" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} />
            </Field>
            <Button type="submit" loading={create.isPending} className="sm:mb-5">
              <Plus /> Create invite
            </Button>
          </form>
        </CardContent>
      </Card>}

      {q.isPending ? (
        <Skeleton className="h-48" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState icon={Ticket} title="No invites yet" description="Create one above and send the link to a friend." />
      ) : (
        <div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm [&_td:first-child]:pl-0 [&_th:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:last-child]:pr-0">
              <thead>
                <tr className="label border-b border-foreground text-left">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-border">
                {q.data.map((i) => (
                  <tr key={i.id} className="hover:bg-accent/40">
                    <td className="px-4 py-3 font-mono text-xs">{i.code}</td>
                    <td className="px-4 py-3">
                      {i.email ? (
                        <span className="flex items-center gap-1.5">
                          <Mail className="size-3.5 text-muted-foreground" /> {i.email}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Anyone</span>
                      )}
                    </td>
                    <td className="px-4 py-3">{inviteState(i)}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <Tooltip content={format(new Date(i.expiresAt), 'PPp')}>
                        <span>{formatDistanceToNowStrict(new Date(i.expiresAt), { addSuffix: true })}</span>
                      </Tooltip>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {i.email && !i.usedAt && (
                          <Tooltip content={i.emailedAt ? `Emailed ${formatDistanceToNowStrict(new Date(i.emailedAt), { addSuffix: true })}. Send again` : 'Email the invite'}>
                            <Button variant="ghost" size="icon-sm" loading={send.isPending && send.variables === i.id} onClick={() => send.mutate(i.id)} aria-label="Email the invite">
                              <Send />
                            </Button>
                          </Tooltip>
                        )}
                        <Tooltip content="Copy link">
                          <Button variant="ghost" size="icon-sm" disabled={!!i.usedAt} onClick={() => copy(i.link)} aria-label="Copy link">
                            <Copy />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Delete">
                          <Button variant="ghost" size="icon-sm" onClick={() => setToDelete(i)} aria-label="Delete invite" className="hover:text-destructive">
                            <Trash2 />
                          </Button>
                        </Tooltip>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this invite?"
        description="The link will stop working. Accounts already created with it are not affected."
        confirmLabel="Delete"
        destructive
        loading={del.isPending}
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
      />
    </div>
  );
}
