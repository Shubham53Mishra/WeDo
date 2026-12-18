// Time-zone maths for the reminder (functions/src/schedule.ts, compiled to lib/). Pure.
const test = require('node:test');
const assert = require('node:assert/strict');
const { nextSendAt, localDay, localParts, isValidTimeZone } = require('../lib/schedule');

const utc = (s) => Date.parse(s);

test('India (UTC+5:30): 8:30 AM local is 03:00 UTC', () => {
  assert.equal(nextSendAt('Asia/Kolkata', 8, 30, utc('2026-12-18T00:00:00Z')), utc('2026-12-18T03:00:00Z'));
});

test('a time already passed today moves to tomorrow', () => {
  assert.equal(nextSendAt('Asia/Kolkata', 8, 30, utc('2026-12-18T03:00:00Z')), utc('2026-12-19T03:00:00Z'));
  assert.equal(nextSendAt('Asia/Kolkata', 8, 30, utc('2026-12-18T05:00:00Z')), utc('2026-12-19T03:00:00Z'));
});

test('midnight and 23:59 local, across the UTC date line', () => {
  // 00:00 in India is 18:30 UTC the day before.
  assert.equal(nextSendAt('Asia/Kolkata', 0, 0, utc('2026-12-18T12:00:00Z')), utc('2026-12-18T18:30:00Z'));
  assert.equal(nextSendAt('Asia/Kolkata', 23, 59, utc('2026-12-18T12:00:00Z')), utc('2026-12-18T18:29:00Z'));
});

test('month and year rollover', () => {
  assert.equal(nextSendAt('Asia/Kolkata', 7, 0, utc('2026-12-31T10:00:00Z')), utc('2027-01-01T01:30:00Z'));
});

test('a zone with daylight saving keeps the local wall-clock time', () => {
  // New York: 9:00 local is 14:00 UTC in winter (EST) and 13:00 UTC in summer (EDT).
  assert.equal(nextSendAt('America/New_York', 9, 0, utc('2026-01-10T00:00:00Z')), utc('2026-01-10T14:00:00Z'));
  assert.equal(nextSendAt('America/New_York', 9, 0, utc('2026-07-10T00:00:00Z')), utc('2026-07-10T13:00:00Z'));
  // The night clocks go forward (Mar 8, 2026): the next day's 9:00 is already EDT.
  assert.equal(nextSendAt('America/New_York', 9, 0, utc('2026-03-07T15:00:00Z')), utc('2026-03-08T13:00:00Z'));
});

test('local day labels', () => {
  assert.equal(localDay('Asia/Kolkata', utc('2026-12-18T18:29:00Z')), '2026-12-18');
  assert.equal(localDay('Asia/Kolkata', utc('2026-12-18T18:30:00Z')), '2026-12-19');
  assert.deepEqual(localParts('UTC', utc('2026-12-18T00:05:00Z')), { y: 2026, m: 12, d: 18, h: 0, min: 5 });
});

test('unknown time zones are recognised', () => {
  assert.equal(isValidTimeZone('Asia/Kolkata'), true);
  assert.equal(isValidTimeZone('Mars/Olympus'), false);
});

test('slot keys: the local day of the reminder, with its time', () => {
  const { slotKey } = require('../lib/schedule');
  assert.equal(slotKey('Asia/Kolkata', 8, 30, utc('2026-12-18T03:00:00Z')), '2026-12-18T08:30');
  // 00:15 in India on the 19th is still the 18th in UTC.
  assert.equal(slotKey('Asia/Kolkata', 0, 15, utc('2026-12-18T18:45:00Z')), '2026-12-19T00:15');
  assert.equal(slotKey('America/New_York', 21, 5, utc('2026-12-19T02:05:00Z')), '2026-12-18T21:05');
});
