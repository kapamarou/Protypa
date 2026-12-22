import { examExpiry } from "./exam-season";

test.each([
  ["2026-09-01T10:00:00+03:00", 2027],
  ["2027-01-15T10:00:00+02:00", 2027],
  ["2027-05-31T23:59:59+03:00", 2027],
  ["2027-06-01T00:00:00+03:00", 2028],
])("season for %s ends in May %i", (instant, year) => {
  expect(examExpiry(Date.parse(instant))).toBe(`${year}-05-31T20:59:59.999Z`);
});
