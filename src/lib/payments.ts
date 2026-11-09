/**
 * The payment methods checkout offers at Mollie — and therefore the only ones
 * the shop may show. Klarna and Riverty are left out: they need order lines
 * and an authorise-then-capture flow this shop does not run.
 */
export const PAYMENT_METHODS: { id: string; label: string }[] = [
  /*
   * iDEAL first and listed first: ~72% of Dutch online payments, and Stripe
   * measured +39% conversion simply from offering it in NL. Since January 2026
   * the mandatory mark is "iDEAL | Wero" — Mollie handles that automatically
   * everywhere EXCEPT a custom checkout, which is what this shop runs.
   *
   * Apple Pay is second because wallets convert best when surfaced early
   * rather than at the end of the flow.
   *
   * NOTE: each id here is sent to Mollie. Apple Pay must also be switched on
   * in the Mollie dashboard, and the domain verified, or the method simply
   * will not appear. That part cannot be done from this repo.
   */
  { id: 'ideal', label: 'iDEAL | Wero' },
  { id: 'applepay', label: 'Apple Pay' },
  { id: 'bancontact', label: 'Bancontact' },
  { id: 'creditcard', label: 'Creditcard' },
  { id: 'paypal', label: 'PayPal' },
];
