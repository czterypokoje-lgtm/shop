/**
 * When the parcel is actually in the house.
 *
 * Every tile and buy box said "levertijd 3–5 werkdagen", which is a shrug: it
 * asks the customer to count working days themselves, and nobody does. A
 * named day is the difference between "I'll order this sometime" and "I'll
 * order this now", and it is computed from figures we already have.
 *
 * A range, not a single promised date. Dispatch is 3 to 5 working days and a
 * missed promise costs more than a vague one ever did, so the page says the
 * window honestly and lets the cut-off do the urgency.
 */

/** Despatch cut-off, Europe/Amsterdam. Orders placed before this ship the same working day. */
export const CUTOFF_HOUR = 16;

/** Working days from despatch to doormat. */
const MIN_DAYS = 3;
const MAX_DAYS = 5;

const DAY_NAMES = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MONTH_NAMES = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
];

/**
 * The wall-clock parts of `at` in Amsterdam, whatever the server's own zone.
 *
 * Vercel runs in UTC, so reading getHours() off a Date gives the wrong hour
 * for a Dutch cut-off for most of the day, and the wrong *date* for two hours
 * every evening in summer.
 */
function amsterdamParts(at: Date): { year: number; month: number; day: number; hour: number } {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false,
  });
  const p = Object.fromEntries(fmt.formatToParts(at).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    // Midnight comes back as "24" from some ICU versions.
    hour: Number(p.hour) % 24,
  };
}

/*
 * ponytail: weekends only, no public holidays. Koningsdag and the Christmas
 * week will each read one day optimistic. Add a holiday list here if the
 * office starts getting "you said Thursday" calls around those dates.
 */
const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;

function addWorkingDays(from: Date, days: number): Date {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (!isWeekend(d)) left -= 1;
  }
  return d;
}

export interface DeliveryWindow {
  /** "dinsdag 11 november" */
  from: string;
  /** "donderdag 13 november" */
  to: string;
  /** True while an order placed now still goes out today. */
  beforeCutoff: boolean;
  /** "Besteld voor 16:00, dan gaat hij vandaag nog weg." */
  cutoffNote: string;
}

const label = (d: Date) => `${DAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;

/**
 * Compute the window. Pass `now` in tests; leave it out in a page.
 *
 * Call this on the server and hand the result down as a string — computing it
 * in a client component too would let the server and the browser disagree
 * across the cut-off minute, and React would log a hydration mismatch on a
 * page that is otherwise fine.
 */
export function deliveryWindow(now: Date = new Date()): DeliveryWindow {
  const { year, month, day, hour } = amsterdamParts(now);
  // A UTC date standing for the Amsterdam calendar day, so the weekday maths
  // below is never off by one in either direction.
  const today = new Date(Date.UTC(year, month - 1, day));

  const beforeCutoff = hour < CUTOFF_HOUR && !isWeekend(today);
  // Misses today's post: count from the next working day instead.
  const despatch = beforeCutoff ? today : addWorkingDays(today, 1);

  return {
    from: label(addWorkingDays(despatch, MIN_DAYS)),
    to: label(addWorkingDays(despatch, MAX_DAYS)),
    beforeCutoff,
    cutoffNote: beforeCutoff
      ? `Besteld voor ${CUTOFF_HOUR}:00, dan gaat uw pakket vandaag nog weg.`
      : `Besteld vandaag, dan gaat uw pakket de eerstvolgende werkdag weg.`,
  };
}

/* ── self-check: node --experimental-strip-types src/lib/delivery.ts ──
   The only logic here that can be wrong quietly is the weekend arithmetic. */
if (process.env.NODE_ENV !== 'production' && process.argv[1]?.endsWith('delivery.ts')) {
  const assert = (cond: boolean, msg: string) => { if (!cond) throw new Error(msg); };

  // Monday 2 Nov 2026, 10:00 Amsterdam — before cut-off, ships today.
  const mon = deliveryWindow(new Date('2026-11-02T09:00:00Z'));
  assert(mon.beforeCutoff, 'Monday morning should be before the cut-off');
  assert(mon.from === 'donderdag 5 november', `+3 working days from Mon 2 Nov is Thu 5 Nov, got ${mon.from}`);
  assert(mon.to === 'maandag 9 november', `+5 working days skips the weekend to Mon 9 Nov, got ${mon.to}`);

  // Same Monday at 17:00 — past the cut-off, despatch moves to Tuesday.
  const monLate = deliveryWindow(new Date('2026-11-02T16:00:00Z'));
  assert(!monLate.beforeCutoff, '17:00 Amsterdam is past the cut-off');
  assert(monLate.from === 'vrijdag 6 november', `despatch Tue, +3 working days is Fri 6 Nov, got ${monLate.from}`);

  // Saturday — never a despatch day.
  const sat = deliveryWindow(new Date('2026-11-07T09:00:00Z'));
  assert(!sat.beforeCutoff, 'Saturday is never before a cut-off');
  assert(sat.from === 'donderdag 12 november', `despatch Mon 9th, +3 working days is Thu 12 Nov, got ${sat.from}`);
  assert(sat.to === 'maandag 16 november', `+5 working days from Mon 9th is Mon 16 Nov, got ${sat.to}`);

  console.log('delivery.ts self-check passed');
}
