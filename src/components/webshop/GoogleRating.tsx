import { SITE_CONFIG } from '@/config/site.config';

/** Our real Google rating, shown where the buyer decides (buy button, checkout). Opens the profile. */
export default function GoogleRating() {
  return (
    <a
      href={SITE_CONFIG.social.google} target="_blank" rel="noopener noreferrer"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.35rem', flexWrap: 'wrap', fontSize: '.9rem', color: 'inherit', textDecoration: 'none', margin: '.5rem 0' }}
    >
      <span aria-hidden="true" style={{ color: '#f59e0b', letterSpacing: '1px' }}>★★★★★</span>
      <b>{SITE_CONFIG.rating.replace('.', ',')}</b>
      <span style={{ textDecoration: 'underline' }}>op Google · {SITE_CONFIG.reviewCount} reviews</span>
    </a>
  );
}
