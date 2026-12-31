import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noticeEmail } from '../supabase/functions/las-palmas-booking/notice.ts';

test('the club email has the booking on the club clock, and a name cannot forge lines', () => {
  const m = noticeEmail({ code: 'LP-ABC123', court: 3, start: '2027-01-07T01:30:00Z', end: '2027-01-07T03:00:00Z', name: 'Ana\nCancha: 9', phone: '6461234567' }, 'club@example.com');
  assert.deepEqual(m.to, ['club@example.com']);
  assert.match(m.subject, /Cancha 3, miércoles.*6 de enero.*17:30/);
  assert.match(m.text, /Hora: 17:30 a 19:00/);
  assert.match(m.text, /Nombre: Ana Cancha: 9/);
});
