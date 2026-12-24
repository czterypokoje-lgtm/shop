/**
 * The one delivery promise of the shop. Every page, mail and card reads it from
 * here, so changing the promise is changing these three numbers.
 *
 * Owner's decision (18 Dec 2026): ordered before 17:00 on a working day =
 * shipped the same day; delivered in 2–3 working days.
 * Owner's addition (Dec 2026): an order with a service (cutting, transfer,
 * repair, technician) may leave later, so it gets no date: see shipWait() in services.ts.
 */
export const CUTOFF_HOUR = 17;
export const DELIVERY_MIN = 2;
export const DELIVERY_MAX = 3;
export const DELIVERY_TEXT = `${DELIVERY_MIN}–${DELIVERY_MAX} werkdagen`;
export const DELIVERY_WORDS = `${DELIVERY_MIN} tot ${DELIVERY_MAX} werkdagen`;
export const CUTOFF_TEXT = `Op voorraad en vóór ${CUTOFF_HOUR}:00 besteld: meestal vandaag verzonden`;
/** Goes with CUTOFF_TEXT wherever there is room for a second line. */
export const CUTOFF_TERMS = 'Op werkdagen, bij artikelen zonder service';

// ponytail: fixed list, add the next year's dates before 2028.
const HOLIDAYS = new Set([
  '2026-12-25', '2026-12-26', '2027-01-01', '2027-03-28', '2027-03-29', '2027-04-27',
  '2027-05-05', '2027-05-06', '2027-05-16', '2027-05-17', '2027-12-25', '2027-12-26',
]);

const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const isWorkingDay = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6 && !HOLIDAYS.has(key(d));

function addWorkingDays(from: Date, n: number) {
  const d = new Date(from);
  for (let left = n; left > 0; ) {
    d.setDate(d.getDate() + 1);
    if (isWorkingDay(d)) left--;
  }
  return d;
}

/** Wall-clock time in the Netherlands, whatever the visitor's or server's time zone. */
export function nowInNL(now = new Date()) {
  return new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Amsterdam' }));
}

export interface DeliveryPlan {
  /** True when an order placed now still goes out today. */
  shipsToday: boolean;
  /** "vandaag", "morgen" or the weekday the parcel goes out. */
  shipDay: string;
  /** Minutes left until the cutoff, when it ships today. */
  minutesLeft: number;
  from: Date;
  to: Date;
}

/** Counted from the day the parcel goes out: shipped Friday = delivered Tuesday–Wednesday. */
export function deliveryPlan(now = nowInNL()): DeliveryPlan {
  const shipsToday = isWorkingDay(now) && now.getHours() < CUTOFF_HOUR;
  const ship = shipsToday ? new Date(now) : addWorkingDays(now, 1);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const shipDay = shipsToday ? 'vandaag' : key(ship) === key(tomorrow) ? 'morgen' : DAYS[ship.getDay()];
  const minutesLeft = shipsToday ? (CUTOFF_HOUR - now.getHours()) * 60 - now.getMinutes() : 0;
  return { shipsToday, shipDay, minutesLeft, from: addWorkingDays(ship, DELIVERY_MIN), to: addWorkingDays(ship, DELIVERY_MAX) };
}

const fmt = (d: Date) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
const short = (d: Date) => `${DAYS[d.getDay()].slice(0, 2)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;

/** "woensdag 23 en donderdag 24 december" */
export function rangeText(p: DeliveryPlan) {
  return p.from.getMonth() === p.to.getMonth() ? `${DAYS[p.from.getDay()]} ${p.from.getDate()} en ${fmt(p.to)}` : `${fmt(p.from)} en ${fmt(p.to)}`;
}

/** "di 22 – wo 23 dec", for the product cards. */
export const rangeShort = (p: DeliveryPlan) =>
  p.from.getMonth() === p.to.getMonth() ? `${DAYS[p.from.getDay()].slice(0, 2)} ${p.from.getDate()} – ${short(p.to)}` : `${short(p.from)} – ${short(p.to)}`;

/** "3 u 12 min" */
export function timeLeft(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} u ${m} min` : `${m} min`;
}
