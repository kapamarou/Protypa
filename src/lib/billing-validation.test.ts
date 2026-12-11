import { validAfm, validPhone, validPostalCode, parentBillingComplete, schoolBillingComplete } from './billing-validation';
import { validSentryDsn } from './sentry-dsn';
const complete = { contact_person: 'QA', afm: '123456783', address: 'QA 1', city: 'QA', postal_code: '12345', mobile: '6900000000' };
test('parent billing is separate from onboarding and optional consent', () => {
  expect(parentBillingComplete(complete)).toBe(true);
  expect(parentBillingComplete({ ...complete, city: ' ' })).toBe(false);
  expect(parentBillingComplete({ ...complete, afm: '123456789' })).toBe(false);
  expect(parentBillingComplete(null)).toBe(false);
});
test('validates billing formats', () => {
  expect(validAfm('000000000')).toBe(false);
  expect(validAfm('123456783')).toBe(true);
  expect(validPhone('+30 690 000 0000')).toBe(true);
  expect(validPhone('abcdefghij')).toBe(false);
  expect(validPostalCode('123')).toBe(false);
});
test('rejects placeholder Sentry DSN', () => {
  expect(validSentryDsn('https://...@sentry.io/...')).toBe(false);
  expect(validSentryDsn(undefined)).toBe(false);
  expect(validSentryDsn('https://abc123@example.invalid/123')).toBe(true);
});

test('school billing is independent of terms and subjects', () => {
  const school = {...complete, legal_name: 'QA school', doy: 'QA', phone: '2101234567', contact_email: 'qa@example.invalid'};
  expect(schoolBillingComplete(school)).toBe(true);
  expect(schoolBillingComplete({...school, afm: ''})).toBe(false);
  expect(schoolBillingComplete({...school, legal_name: ''})).toBe(false);
  expect(schoolBillingComplete({...school, contact_email: 'invalid'})).toBe(false);
  expect(schoolBillingComplete(null)).toBe(false);
});
