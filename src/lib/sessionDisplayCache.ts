// UI-only, process-memory data. A Firebase User object scopes a sign-in
// session; the scope string additionally separates schools and data kinds.
// Never grants access or writes anything to persistent browser storage.
export function createSessionDisplayCache<Owner extends object, Value>(ttl: number, maxEntries = 500) {
  type Entry = { value: Value; checkedAt: number };
  type Scope = { entries: Map<string, Entry>; pending: Map<string, Promise<void>> };
  const sessions = new WeakMap<Owner, Map<string, Scope>>();
  function scope(owner: Owner, namespace: string): Scope {
    let spaces = sessions.get(owner);
    if (!spaces) sessions.set(owner, spaces = new Map());
    let cache = spaces.get(namespace);
    if (!cache) spaces.set(namespace, cache = { entries: new Map(), pending: new Map() });
    return cache;
  }
  return {
    read(owner: Owner, namespace: string, key: string) {
      return scope(owner, namespace).entries.get(key);
    },
    fresh(owner: Owner, namespace: string, key: string, now = Date.now()) {
      const entry = scope(owner, namespace).entries.get(key);
      return Boolean(entry && now >= entry.checkedAt && now - entry.checkedAt < ttl);
    },
    put(owner: Owner, namespace: string, key: string, value: Value, now = Date.now()) {
      const entries = scope(owner, namespace).entries;
      entries.delete(key);
      entries.set(key, { value, checkedAt: now });
      while (entries.size > maxEntries) entries.delete(entries.keys().next().value!);
    },
    delete(owner: Owner, namespace: string, key: string) {
      scope(owner, namespace).entries.delete(key);
    },
    // Concurrent screens share the in-flight request instead of blanking a
    // previously resolved result or firing another identical request.
    request(owner: Owner, namespace: string, keys: string[], load: (missing: string[]) => Promise<void>) {
      const cache = scope(owner, namespace);
      const existing = keys.map(key => cache.pending.get(key)).filter((p): p is Promise<void> => Boolean(p));
      const missing = keys.filter(key => !cache.pending.has(key));
      if (missing.length) {
        const task = Promise.resolve().then(() => load(missing)).finally(() => {
          for (const key of missing) if (cache.pending.get(key) === task) cache.pending.delete(key);
        });
        for (const key of missing) cache.pending.set(key, task);
        existing.push(task);
      }
      return Promise.all(existing).then(() => undefined);
    },
  };
}

export function isAccessDenied(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === 'permission-denied' || code === 'unauthenticated' ||
    code === 'firestore/permission-denied' || code === 'firestore/unauthenticated';
}
