import assert from 'node:assert/strict';
import { createSessionDisplayCache, isAccessDenied } from '../src/lib/sessionDisplayCache';
import { proSinceLine } from '../src/lib/proSince';

const account = { uid: 'a' };
const replay = { uid: 'a' };
const other = { uid: 'b' };
const c = createSessionDisplayCache<object, string | null>(100, 2);
c.put(account, 'school1', 'course1', 'https://example.invalid/thumb.png', 100);
assert.equal(c.read(account, 'school1', 'course1')?.value, 'https://example.invalid/thumb.png');
assert.equal(c.read(other, 'school1', 'course1'), undefined);
assert.equal(c.read(replay, 'school1', 'course1'), undefined);
assert.equal(c.read(account, 'school2', 'course1'), undefined);
assert.equal(c.fresh(account, 'school1', 'course1', 199), true);
assert.equal(c.fresh(account, 'school1', 'course1', 200), false);
assert.equal(c.read(account, 'school1', 'course1')?.value, 'https://example.invalid/thumb.png');
c.put(account, 'school1', 'empty', null, 150);
assert.equal(c.fresh(account, 'school1', 'empty', 200), true);

let release!: () => void;
let calls = 0;
let second: string[] = [];
const pending = c.request(account, 'school1', ['course1', 'course2'], async () => {
  calls++;
  await new Promise<void>(resolve => { release = resolve; });
});
const next = c.request(account, 'school1', ['course2', 'course3'], async keys => {
  calls++;
  second = keys;
});
await Promise.resolve();
assert.equal(calls, 2);
assert.deepEqual(second, ['course3']);
release();
await Promise.all([pending, next]);
await c.request(account, 'school1', ['course1'], async () => { calls++; });
assert.equal(calls, 3);
c.put(account, 'school1', 'course3', 'new');
assert.equal(c.read(account, 'school1', 'course1'), undefined);
c.delete(account, 'school1', 'course3');
assert.equal(c.read(account, 'school1', 'course3'), undefined);
assert.equal(isAccessDenied({code:'permission-denied'}), true);
assert.equal(isAccessDenied({code:'unavailable'}), false);
assert.equal(proSinceLine([new Date('2026-12-01'), new Date('2026-11-01')]), 'Pro since November 2026');
console.log('Tab display cache session isolation, scope isolation, TTL, negative results, overlap dedup, eviction and Pro date passed.');
