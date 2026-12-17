'use client';
import { useSyncExternalStore } from 'react';

/*
 * The car a visitor already gave us, in this browser tab only and gone when it
 * closes. Pages say "this is for your car" with it and forms that need the car or
 * the plate start filled in. The plate never goes into a page URL or analytics.
 */
const KEY = 'as24:auto';

/** `known`: the catalogue has parts for this model, so there is a page with them. */
export type Car = { make: string; model: string; year: string; known?: boolean; plate?: string };

export const carName = (c: Car) => `${c.make} ${c.model}${c.year ? ` (${c.year})` : ''}`;
export const carUrl = (c: Car) => `/catalogus?${new URLSearchParams({ make: c.make, q: c.model, ...(c.year ? { jaar: c.year } : {}) })}`;

export function rememberCar(car: Car | null) {
  try {
    if (car) sessionStorage.setItem(KEY, JSON.stringify(car));
    else sessionStorage.removeItem(KEY);
  } catch { /* private mode: the pages just keep asking */ }
  window.dispatchEvent(new Event(KEY));
}

const subscribe = (cb: () => void) => { window.addEventListener(KEY, cb); return () => window.removeEventListener(KEY, cb); };
const read = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };

export function useCar(): Car | null {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return raw ? JSON.parse(raw) : null;
}
