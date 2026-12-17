import { withBase } from '@/lib/base';
import { rememberCar } from '@/lib/yourCar';

export type PlateResult = { ok: boolean; error?: string; isArticle?: boolean; car?: { make: string; model: string; year: string }; modelMatched?: boolean; count?: number; url?: string | null };

/** The Dutch plate series, "12-ABC-3" typed any way. Some article codes look the same: the API settles that. */
const SERIES = /^([A-Z]{2}\d{4}|\d{4}[A-Z]{2}|\d{2}[A-Z]{2}\d{2}|[A-Z]{2}\d{2}[A-Z]{2}|[A-Z]{4}\d{2}|\d{2}[A-Z]{4}|\d{2}[A-Z]{3}\d|\d[A-Z]{3}\d{2}|[A-Z]{2}\d{3}[A-Z]|[A-Z]\d{3}[A-Z]{2}|[A-Z]{3}\d{2}[A-Z]|[A-Z]\d{2}[A-Z]{3}|\d[A-Z]{2}\d{3}|\d{3}[A-Z]{2}\d)$/;
export const looksLikePlate = (text: string) => SERIES.test(text.replace(/[\s.-]/g, '').toUpperCase());

/** Looks the plate up and remembers the car for this tab. The plate itself goes to our API only, never into a page URL. */
export async function findByPlate(plate: string, extra: Record<string, string> = {}): Promise<PlateResult> {
  const params = new URLSearchParams({ kenteken: plate.replace(/[^A-Za-z0-9]/g, ''), ...extra });
  const r: PlateResult = await fetch(withBase(`/api/kenteken/onderdelen?${params}`)).then((x) => x.json());
  if (r.ok && r.car) rememberCar({ ...r.car, known: r.modelMatched, plate: params.get('kenteken')!.toUpperCase() });
  return r;
}
