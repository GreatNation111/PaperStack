import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { changeAllowlist, fetchAllowlist } from '@/lib/adminApi';
import { Pressable } from '@/app/components/ui/pressable';

type Person = {
  email: string;
  name: string;
  role: 'owner' | 'admin';
  signedIn: boolean;
  addedByName: string;
  addedByEmail: string;
  addedAt: string | null;
};

const SAMPLE: Person[] = [
  {
    email: 'babalolagreatnation@gmail.com',
    name: 'Babalola Great Nation',
    role: 'owner',
    signedIn: true,
    addedByName: '',
    addedByEmail: '',
    addedAt: '2026-01-15T10:00:00.000Z',
  },
  {
    email: 'tunde@school.edu',
    name: 'Tunde Ade',
    role: 'admin',
    signedIn: true,
    addedByName: 'Babalola Great Nation',
    addedByEmail: 'babalolagreatnation@gmail.com',
    addedAt: '2026-12-02T09:30:00.000Z',
  },
  {
    email: 'ada@school.edu',
    name: '',
    role: 'admin',
    signedIn: false,
    addedByName: 'Babalola Great Nation',
    addedByEmail: 'babalolagreatnation@gmail.com',
    addedAt: '2026-12-11T16:00:00.000Z',
  },
];

function formatAdded(value: string | null) {
  if (!value) return 'Date not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not recorded';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function AdminPeople() {
  const preview = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'admins';
  const [role, setRole] = useState<'owner' | 'admin' | ''>(preview ? 'owner' : '');
  const [people, setPeople] = useState<Person[]>(preview ? SAMPLE : []);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');

  const load = async () => {
    const payload = await fetchAllowlist();
    setRole(payload.role === 'owner' ? 'owner' : 'admin');
    setPeople(Array.isArray(payload.people) ? payload.people as Person[] : []);
  };

  useEffect(() => {
    if (preview) return;
    void load().catch(() => setMessage('Could not load administrators.'));
  }, [preview]);

  const add = async () => {
    setBusy(true);
    setMessage('');
    try {
      await changeAllowlist('add', email);
      setEmail('');
      await load();
      setMessage('Added. They become an admin the next time they sign in with Google.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not add that email.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (target: string) => {
    setBusy(true);
    setMessage('');
    try {
      await changeAllowlist('remove', target);
      setConfirmEmail('');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not remove that admin.');
    } finally {
      setBusy(false);
    }
  };

  if (!preview && role && role !== 'owner') {
    return (
      <div className="p-4 lg:p-8">
        <div className="mx-auto max-w-lg rounded-[2rem] border border-border bg-card p-8 text-center">
          <p className="text-lg font-semibold text-foreground">You're not authorized</p>
          <p className="mt-2 text-sm text-secondary">Only the owner can add or remove admins.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 lg:p-8">
      <header className="rounded-[2rem] border border-border bg-card p-6 shadow-sm md:p-8">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-foreground">Admins</h1>
            <p className="mt-1 max-w-xl text-sm text-secondary">Add an email. They become an admin the first time they sign in with that Google account.</p>
          </div>
        </div>
        <form
          className="mt-6 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@school.edu"
            className="h-12 flex-1 rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none"
          />
          <Pressable type="submit" disabled={busy || !email} className="h-12 rounded-xl bg-foreground px-5 text-sm font-bold text-background disabled:opacity-40">
            Add admin
          </Pressable>
        </form>
        {message && <p className="mt-3 text-sm text-secondary">{message}</p>}
      </header>

      <div className="overflow-hidden rounded-[1.5rem] border border-border bg-card">
        {people.map((person) => (
          <div key={person.email} className="flex flex-col gap-3 border-b border-border p-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{person.name || person.email}</p>
              <p className="truncate text-xs text-secondary">{person.email}</p>
              <p className="mt-1 text-xs text-secondary">
                {[
                  person.role === 'owner' ? 'Owner' : person.signedIn ? 'Signed in' : 'Waiting for Google sign-in',
                  person.addedByName || person.addedByEmail ? `Added by ${person.addedByName || person.addedByEmail}` : '',
                  formatAdded(person.addedAt),
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            {person.role !== 'owner' && (
              confirmEmail === person.email ? (
                <div className="flex gap-2">
                  <Pressable disabled={busy} onClick={() => void remove(person.email)} className="h-10 rounded-full bg-red-600 px-4 text-xs font-bold text-white disabled:opacity-40">
                    Confirm remove
                  </Pressable>
                  <Pressable onClick={() => setConfirmEmail('')} className="h-10 rounded-full bg-muted px-4 text-xs font-bold text-foreground">
                    Cancel
                  </Pressable>
                </div>
              ) : (
                <Pressable onClick={() => setConfirmEmail(person.email)} className="h-10 rounded-full bg-muted px-4 text-xs font-bold text-destructive">
                  Remove
                </Pressable>
              )
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
