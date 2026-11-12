'use client';

import { useEffect } from 'react';
import { subscribeConsent } from '@/lib/consent';
import { captureFirstTouch } from '@/lib/firstTouch';

/**
 * Remembers where the visit began (utm values, referrer, landing page) so an
 * order can say where it came from. Runs on every page: the first one that
 * counts is kept, and nothing is stored before the visitor has accepted
 * statistics or marketing. When they accept later, it runs again then. All the
 * rules live in src/lib/firstTouch.ts and src/lib/orderSource.ts.
 */
export default function FirstTouchCapture() {
  useEffect(() => {
    captureFirstTouch();
    return subscribeConsent(captureFirstTouch);
  }, []);

  return null;
}
