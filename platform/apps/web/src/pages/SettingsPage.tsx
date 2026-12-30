import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, KeyRound, UserRound } from 'lucide-react';
import { DEFAULT_REMINDER_PREFS, type ReminderPrefs, type User } from '@qbank/shared';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { browserTimezone } from '@/lib/utils';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Select, Switch } from '@/components/ui';
import { PageContainer, PageHeader } from '@/components/PageHeader';

function timezones(current: string) {
  let list: string[] = [];
  try {
    list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  } catch {
    list = [];
  }
  if (!list.length) list = ['UTC', 'Asia/Kolkata', 'Europe/London', 'America/New_York', 'America/Los_Angeles'];
  if (current && !list.includes(current)) list = [current, ...list];
  return list;
}

function ProfileCard({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [tz, setTz] = useState(user.timezone);
  const zones = useMemo(() => timezones(user.timezone), [user.timezone]);
  const m = useMutation({
    mutationFn: () => api.patch<{ user: User }>('/me', { name: name.trim(), timezone: tz }),
    onSuccess: ({ user: u }) => {
      setUser(u);
      toast.success('Profile saved');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const dirty = name.trim() !== user.name || tz !== user.timezone;
  const detected = browserTimezone();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserRound className="size-4 text-muted-foreground" /> Profile
        </CardTitle>
        <CardDescription>Your name is shown on the leaderboard.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!name.trim()) return toast.error('Name is required');
            m.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="name">
              <Input id="name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Email" htmlFor="email" hint={user.emailVerified ? undefined : 'Not verified yet'}>
              <div className="flex items-center gap-2">
                <Input id="email" value={user.email} disabled />
                {user.emailVerified && <Badge variant="success">Verified</Badge>}
              </div>
            </Field>
          </div>
          <Field
            label="Timezone"
            htmlFor="tz"
            hint={
              tz !== detected ? (
                <>
                  Your browser says {detected}.{' '}
                  <button type="button" className="font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground" onClick={() => setTz(detected)}>
                    Use it
                  </button>
                </>
              ) : (
                'Used for streaks, reminders and the daily digest.'
              )
            }
          >
            <Select id="tz" value={tz} onChange={(e) => setTz(e.target.value)}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replace(/_/g, ' ')}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end">
            <Button type="submit" disabled={!dirty} loading={m.isPending}>
              Save profile
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

const PREF_ROWS: { key: Exclude<keyof ReminderPrefs, 'digestHour'>; label: string; description: string }[] = [
  { key: 'inAppTodoReminders', label: 'In-app todo reminders', description: 'Show a notification when a todo reminder is due.' },
  { key: 'emailTodoReminders', label: 'Email todo reminders', description: 'Also send todo reminders by email.' },
  { key: 'streakWarning', label: 'Streak warning', description: "Nudge me in the evening if I haven't practised today." },
  { key: 'dailyDigest', label: 'Daily digest email', description: "A morning summary of today's plan and yesterday's progress." },
];

function NotificationsCard({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [prefs, setPrefs] = useState<ReminderPrefs>({ ...DEFAULT_REMINDER_PREFS, ...user.reminderPrefs });
  useEffect(() => setPrefs({ ...DEFAULT_REMINDER_PREFS, ...user.reminderPrefs }), [user.reminderPrefs]);
  const m = useMutation({
    mutationFn: (patch: Partial<ReminderPrefs>) => api.patch<{ user: User }>('/me', { reminderPrefs: patch }),
    onSuccess: ({ user: u }) => {
      setUser(u);
      toast.success('Notification settings saved', { duration: 1500 });
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setPrefs({ ...DEFAULT_REMINDER_PREFS, ...user.reminderPrefs });
    },
  });
  const set = (patch: Partial<ReminderPrefs>) => {
    setPrefs((p) => ({ ...p, ...patch }));
    m.mutate(patch);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="size-4 text-muted-foreground" /> Notifications
        </CardTitle>
        <CardDescription>Choose how qbank keeps you on track.</CardDescription>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        {PREF_ROWS.map((r) => (
          <div key={r.key} className="flex items-center justify-between gap-4 py-3 first:pt-0">
            <label htmlFor={`pref-${r.key}`} className="min-w-0">
              <p className="text-sm font-medium">{r.label}</p>
              <p className="text-xs text-muted-foreground">{r.description}</p>
            </label>
            <Switch id={`pref-${r.key}`} checked={prefs[r.key]} onCheckedChange={(v) => set({ [r.key]: v })} />
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 pt-3">
          <div>
            <p className="text-sm font-medium">Digest time</p>
            <p className="text-xs text-muted-foreground">When to send the daily digest, in {user.timezone}.</p>
          </div>
          <Select value={String(prefs.digestHour)} disabled={!prefs.dailyDigest} onChange={(e) => set({ digestHour: Number(e.target.value) })} className="w-32" aria-label="Digest hour">
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}

function SecurityCard({ user }: { user: User }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const m = useMutation({
    mutationFn: () => api.post('/me/password', { currentPassword: user.hasPassword ? current : undefined, newPassword: next }),
    onSuccess: () => {
      toast.success(user.hasPassword ? 'Password changed' : 'Password set');
      setCurrent('');
      setNext('');
      setConfirm('');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="size-4 text-muted-foreground" /> Security
        </CardTitle>
        <CardDescription>
          {user.hasPassword ? 'Change your password.' : 'You sign in with Google. Set a password to also log in with email.'}
          {user.googleLinked && ' Google sign-in is linked.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (next.length < 8) return toast.error('Use at least 8 characters');
            if (next !== confirm) return toast.error("The new passwords don't match");
            m.mutate();
          }}
        >
          {user.hasPassword && (
            <Field label="Current password" htmlFor="cur">
              <Input id="cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New password" htmlFor="new" hint="At least 8 characters.">
              <Input id="new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            </Field>
            <Field label="Confirm new password" htmlFor="confirm">
              <Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={m.isPending} disabled={!next || (user.hasPassword && !current)}>
              {user.hasPassword ? 'Change password' : 'Set password'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Settings" description="Manage your profile, notifications and password." />
      <div className="space-y-6">
        <ProfileCard user={user} />
        <NotificationsCard user={user} />
        <SecurityCard user={user} />
      </div>
    </PageContainer>
  );
}
