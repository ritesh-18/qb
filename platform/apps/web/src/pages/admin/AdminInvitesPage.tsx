import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Check, Copy, Mail, MessageCircle, Send } from 'lucide-react';
import type { Invite } from '@qbank/shared';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { keys, useAdminInvites } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { Button, Field, Input, Select, Switch, Textarea } from '@/components/ui';
import { PageContainer, PageHeader } from '@/components/PageHeader';
import { InvitesTab } from '@/components/admin/InvitesTab';

const DAYS = [1, 3, 7, 14, 30, 60];

function useCopy() {
  const [copied, setCopied] = useState(false);
  return {
    copied,
    copy: (text: string) =>
      navigator.clipboard?.writeText(text).then(
        () => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        },
        () => toast.error("Couldn't copy. Select the link and copy it by hand."),
      ),
  };
}

/** The invite, printed as an admission ticket with a perforated stub. */
function Ticket({ invite, name, from }: { invite: Invite; name: string; from: string }) {
  const { copied, copy } = useCopy();
  const message = `${name ? `Hey ${name}, ` : ''}join me on qbank to practise interviews together: ${invite.link} (works once, expires ${format(new Date(invite.expiresAt), 'd MMM')})`;
  return (
    <div className="animate-line-in">
      <div className="relative grid overflow-hidden rounded-[3px] border border-foreground bg-card sm:grid-cols-[minmax(0,1fr)_12.5rem]">
        <div className="p-6">
          <p className="label">Admit one · qbank practice notebook</p>
          <p className="display mt-3 text-3xl">{name ? `For ${name}` : 'For a friend'}</p>
          <p className="mt-1 text-sm text-ink-2">
            from {from} · {invite.email ?? 'anyone with the link'}
          </p>
          <div className="mt-5 flex items-center gap-2 border border-dashed border-foreground/40 bg-background px-3 py-2">
            <code className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{invite.link}</code>
            <Button size="sm" variant={copied ? 'success' : 'default'} onClick={() => copy(invite.link)}>
              {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a className="inline-flex h-8 items-center gap-2 rounded-[3px] border border-foreground/25 px-3 text-[13px] hover:border-foreground" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
              <MessageCircle className="size-4" /> WhatsApp
            </a>
            <button type="button" className="inline-flex h-8 items-center gap-2 rounded-[3px] border border-foreground/25 px-3 text-[13px] hover:border-foreground" onClick={() => copy(message)}>
              <Copy className="size-4" /> Copy message
            </button>
            {invite.emailedAt && (
              <span className="inline-flex h-8 items-center gap-2 px-1 font-mono text-[12px] text-pass">
                <Mail className="size-4" /> emailed to {invite.email}
              </span>
            )}
          </div>
        </div>
        {/* Stub: perforation, code, expiry */}
        <div className="relative flex flex-col justify-between border-t border-dashed border-foreground/50 p-6 sm:border-l sm:border-t-0">
          <span className="absolute -left-2.5 -top-2.5 hidden size-5 rounded-full border border-foreground bg-background sm:block" aria-hidden />
          <span className="absolute -bottom-2.5 -left-2.5 hidden size-5 rounded-full border border-foreground bg-background sm:block" aria-hidden />
          <div>
            <p className="label">Code</p>
            <p className="num mt-1 whitespace-nowrap text-[15px] font-medium">{invite.code}</p>
          </div>
          <div className="mt-4">
            <p className="label">Valid until</p>
            <p className="num mt-1 text-sm">{format(new Date(invite.expiresAt), 'd MMM yyyy')}</p>
            <p className="mt-3 font-mono text-[10.5px] text-muted-foreground">single use · no refunds</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminInvitesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const invites = useAdminInvites();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [days, setDays] = useState('14');
  const [note, setNote] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [last, setLast] = useState<{ invite: Invite; name: string } | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api.post<Invite>('/admin/invites', {
        email: email.trim() || null,
        days: Number(days),
        sendEmail: sendEmail && !!email.trim(),
        name: name.trim() || null,
        note: note.trim() || null,
      }),
    onSuccess: (inv) => {
      setLast({ invite: inv, name: name.trim() });
      setName('');
      setEmail('');
      setNote('');
      void qc.invalidateQueries({ queryKey: keys.adminInvites });
      toast.success(inv.emailedAt ? `Invite emailed to ${inv.email}` : 'Invite ready. Copy the link and send it.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const active = (invites.data ?? []).filter((i) => !i.usedAt && new Date(i.expiresAt) > new Date()).length;
  const joined = (invites.data ?? []).filter((i) => i.usedAt).length;

  return (
    <PageContainer className="max-w-5xl">
      <PageHeader
        title="Invite friends"
        description="qbank is invite-only. Each link works once. Lock it to an email address, or leave it open and send it yourself."
        actions={
          <Link to="/admin" className="font-mono text-[12px] text-ink-2 underline-offset-4 hover:text-foreground hover:underline">
            users & system →
          </Link>
        }
      />

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <form
          className="space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Friend's name" htmlFor="inv-name" hint="Used in the email greeting.">
              <Input id="inv-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Riya" autoFocus />
            </Field>
            <Field label="Email" htmlFor="inv-email" hint="Optional. Locks the invite to this address.">
              <Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="riya@example.com" />
            </Field>
          </div>
          <Field label="A note (optional)" htmlFor="inv-note">
            <Textarea id="inv-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Let's do one DSA problem a day until the Flipkart loop." />
          </Field>
          <div className="grid items-end gap-4 sm:grid-cols-2">
            <Field label="Link expires after" htmlFor="inv-days">
              <Select id="inv-days" value={days} onChange={(e) => setDays(e.target.value)}>
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d} {d === 1 ? 'day' : 'days'}
                  </option>
                ))}
              </Select>
            </Field>
            <label className={cn('flex items-center justify-between gap-3 border border-border px-3 py-2', !email.trim() && 'opacity-50')}>
              <span className="text-sm">
                Email the invite
                <span className="block text-xs text-muted-foreground">{email.trim() ? `to ${email.trim()}` : 'add an email first'}</span>
              </span>
              <Switch checked={sendEmail && !!email.trim()} disabled={!email.trim()} onCheckedChange={setSendEmail} aria-label="Email the invite" />
            </label>
          </div>
          <Button type="submit" size="lg" loading={create.isPending} className="w-full sm:w-auto">
            <Send /> {sendEmail && email.trim() ? 'Create and email invite' : 'Create invite link'}
          </Button>
          <dl className="mt-6 grid grid-cols-2 border-y border-foreground">
            <div className="px-1 py-3">
              <dt className="label">Open invites</dt>
              <dd className="num mt-1 text-2xl font-medium">{active}</dd>
            </div>
            <div className="border-l border-border px-4 py-3">
              <dt className="label">Friends joined</dt>
              <dd className="num mt-1 text-2xl font-medium">{joined}</dd>
            </div>
          </dl>
        </form>

        <div>
          {last ? (
            <Ticket invite={last.invite} name={last.name} from={user?.name ?? 'Admin'} />
          ) : (
            <div className="ruled flex h-full min-h-64 flex-col items-center justify-center rounded-[3px] border border-dashed border-foreground/30 p-8 text-center">
              <p className="display text-2xl">Your invite prints here.</p>
              <p className="mt-2 max-w-xs text-sm text-ink-2">Fill in the form and you'll get a ticket with the link, ready to copy, send on WhatsApp or email.</p>
            </div>
          )}
        </div>
      </div>

      <section className="mt-14">
        <div className="mb-2 flex items-baseline justify-between border-b border-foreground pb-2">
          <h2 className="display text-2xl">All invites</h2>
          <span className="label">newest first</span>
        </div>
        <InvitesTab hideCreate />
      </section>
    </PageContainer>
  );
}
