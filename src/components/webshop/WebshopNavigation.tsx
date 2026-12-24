'use client';
import { formatPrice, FREE_SHIPPING_FROM, FREE_SHIPPING_FROM_BE } from '@/lib/money';
import { withBase } from '@/lib/base';
import Link from 'next/link';
import { readCart, CART_EVENT } from '@/lib/cart';
import { useEffect } from 'react';
import Image from 'next/image';
import { useState } from 'react';
import { SITE_CONFIG } from '@/config/site.config';

import { MENU, TOP_BRANDS } from '@/components/webshop/shopMenu';
import { slugify } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { track } from '@/lib/track';
import { findByPlate, looksLikePlate } from '@/lib/plate';
import { YourCarBar } from '@/components/webshop/YourCar';

const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const PHONE = 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z';

export default function WebshopNavigation() {
  const [cartCount, setCartCount] = useState(0);
  /*
   * The category strip scrolled sideways on a phone, which hides most of it:
   * "Universal Keys" and "Aanbiedingen" were three swipes away and nobody
   * swipes a nav bar. Below 900px the strip is replaced by this drawer, which
   * is where a phone user looks for a menu.
   */
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const update = () => setCartCount(readCart().reduce((acc, i) => acc + i.quantity, 0));
    update();
    window.addEventListener(CART_EVENT, update);
    return () => window.removeEventListener(CART_EVENT, update);
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();

  /** A plate typed in the search box goes straight to the parts for that car; anything else is a normal search. */
  const onSearch = async (e: React.FormEvent<HTMLFormElement>) => {
    if (!looksLikePlate(searchQuery)) return;
    e.preventDefault();
    const form = e.currentTarget;
    const r = await findByPlate(searchQuery, { zoek: '1' }).catch(() => null);
    if (r?.isArticle) return form.submit();
    track('kenteken_search', { found: Boolean(r?.url), make: r?.car?.make, model: r?.car?.model, year: r?.car?.year, results: r?.count ?? 0 });
    setSearchQuery('');
    router.push(r?.url ?? '/zoeken?kenteken=onbekend');
  };

  // The page behind a full-height drawer must not scroll with it.
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <header style={{ width: '100%', fontFamily: 'var(--font-sans)', zIndex: 50, position: 'relative' }}>
      {/*
        The menu drawer is opened by a checkbox, not by React state.

        A <button onClick> does nothing until the page has hydrated, and on a
        phone on a slow connection — or when hydration fails outright — that
        leaves the only navigation on the screen dead while every link around
        it still works. A label and a checkbox work the moment the HTML lands.
        The state below only mirrors it, for Escape and the scroll lock.
      */}
      <input
        type="checkbox"
        id="shop-menu-toggle"
        className="shop-menu-toggle"
        checked={menuOpen}
        onChange={(e) => setMenuOpen(e.target.checked)}
        aria-label="Menu openen"
      />
      
      {/*
        Why to trust us, above everything else. Every line is a fact the shop
        keeps: the score on our Google profile, the shipping rules from
        lib/money.ts, the legal 14 days and the Mollie methods we accept.
      */}
      <ul className="shop-usp" aria-label="Waarom bij ons bestellen">
        <li>
          <Link href="/#reviews">
            <span className="shop-usp-stars" aria-hidden="true">★★★★★</span>
            <span><strong>{SITE_CONFIG.rating.replace('.', ',')}</strong> <span className="shop-usp-op">op </span>Google</span>
          </Link>
        </li>
        <li>
          <Icon d="M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
          <span>
            <strong>Gratis verzending</strong> NL vanaf {formatPrice(FREE_SHIPPING_FROM)}
            <span className="shop-usp-be"> · BE vanaf {formatPrice(FREE_SHIPPING_FROM_BE)}</span>
          </span>
        </li>
        <li><Icon d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" /> <span><strong>Op voorraad</strong> en vóór 17:00 besteld: meestal vandaag verzonden</span></li>
        <li className="shop-usp-return"><Icon d="M3 7v6h6M3 13a9 9 0 1 0 3-7.7L3 8" /> <span><strong>14 dagen</strong> bedenktijd</span></li>
        <li className="shop-usp-pay"><Icon d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" /> <span>Veilig met <strong>iDEAL</strong> of Bancontact</span></li>
      </ul>

      {/* Main White Bar */}
      <div className="shop-header-bar">
        
        {/* Mobile only — opens the menu drawer, with or without JavaScript. */}
        <label className="shop-burger" htmlFor="shop-menu-toggle">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </label>

        {/* Logo */}
        <Link href="/" style={{ flexShrink: 0 }}>
          <Image
            src={withBase("/images/logo/autosleutel24-logo-slotenmaker-utrecht.webp")}
            alt="Autosleutel24 Webshop"
            width={160}
            height={48}
            style={{ height: 'clamp(34px, 9vw, 48px)', width: 'auto', display: 'block' }}
          />
        </Link>

        {/*
          * Search Bar — a form, so Enter submits and the browser can restore the
          * query. It used to hold state and nothing else: typing an article code
          * and pressing the button did nothing at all.
          */}
        <form action={withBase("/zoeken")} method="get" className="shop-header-search" onSubmit={onSearch}>
          <input 
            type="text" 
            name="q"
            placeholder="Kenteken, merk of artikelcode" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Zoek op kenteken, merk of artikelcode"
          />
          <button type="submit" aria-label="Zoeken">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          </button>
        </form>

        {/* Help, account, basket. On a phone the help block is its own row: a customer who sees who picks up, calls. */}
        <div className="shop-header-actions">
          <a href={`tel:${SITE_CONFIG.phoneTel}`} className="shop-help" aria-label={`Hulp nodig? Bel ${SITE_CONFIG.phone}`}>
            <span className="shop-help-face">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={withBase("/images/team/berkan-acarol-autosleutelspecialist-utrecht.webp")} alt="" width={1125} height={1525} />
            </span>
            <span className="shop-help-text"><strong>Hulp nodig? Bel Berkan</strong>{SITE_CONFIG.phone}</span>
            <span className="shop-help-icon"><Icon d={PHONE} /></span>
          </a>
          <Link href="/account" className="shop-action shop-action-account" aria-label="Account">
            <Icon d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
            <span>Account</span>
          </Link>
          <Link href="/winkelmand" className="shop-action shop-action-cart" aria-label={`Winkelmand, ${cartCount} artikelen`}>
            <Icon d="M9 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM20 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            <span>Winkelmand</span>
            {cartCount > 0 && <b>{cartCount}</b>}
          </Link>
        </div>
      </div>

      {/*
        The category bar.

        It was fifteen flat links that ran off the edge of a 1440px screen, so
        the last four ranges we added could not be reached at all. Six
        headings now, each opening one panel, grouped the way a locksmith
        thinks about a job rather than the way our categories are named.

        The panels open on hover and on keyboard focus — :focus-within, so
        tabbing through the bar works — and every heading is itself a link to
        a real page, so a click always goes somewhere.
      */}
      <nav className="shop-nav" aria-label="Productcategorieën">
        <ul className="shop-nav-list">
          {MENU.map((group) => (
            <li key={group.label} className="shop-nav-item">
              <Link href={group.href} className="shop-nav-link">
                {group.label}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </Link>

              <div className="shop-nav-panel">
                <div className="shop-nav-panel-inner">
                  {group.variant === 'brands' ? (
                    <>
                      <div className="shop-nav-brands">
                        {TOP_BRANDS.map(({ make, count }) => (
                          <Link
                            key={make}
                            href={`/merk/${slugify(make)}`} prefetch={false}
                            className="shop-nav-brand"
                          >
                            {make}
                            <span>{count}</span>
                          </Link>
                        ))}
                      </div>
                      <Link href="/merken" className="shop-nav-all">
                        Alle merken bekijken →
                      </Link>
                    </>
                  ) : (
                    <>
                      <div className="shop-nav-columns">
                        {group.columns.map((column) => (
                          <div key={column.title ?? 'links'} className={column.look && `shop-nav-${column.look}`}>
                            {column.title && <p className="shop-nav-column-title">{column.title}</p>}
                            <ul>
                              {column.links.map((link) => (
                                <li key={link.href}>
                                  <Link href={link.href} className="shop-nav-entry">
                                    {link.image && <img src={withBase(link.image)} alt="" width={48} height={48} loading="lazy" />}
                                    <span className="shop-nav-entry-label">
                                      {link.label}
                                      {link.count && <span className="shop-nav-count">{link.count}</span>}
                                    </span>
                                    {link.note && <span className="shop-nav-note">{link.note}</span>}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                      <Link href={group.href} className="shop-nav-all">
                        Alles in {group.label.toLowerCase()} →
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}

          <li className="shop-nav-item">
            <Link href="/reparatie" className="shop-nav-link">
              Reparatie
            </Link>
          </li>
          <li className="shop-nav-item">
            <Link href="/aanbiedingen" className="shop-nav-link shop-nav-link-accent">
              Aanbiedingen
            </Link>
          </li>
        </ul>
      </nav>

      <label className="shop-menu-scrim" htmlFor="shop-menu-toggle" aria-hidden="true" />

      <nav className="shop-menu" aria-label="Hoofdmenu">
        <div className="shop-menu-head">
          <strong>Menu</strong>
          <label className="shop-menu-close" htmlFor="shop-menu-toggle" aria-label="Menu sluiten">✕</label>
        </div>

        <div className="shop-menu-body">
          {/*
            The same six groups as the bar, collapsed. <details> opens without
            JavaScript, which is the rule the drawer itself follows.
          */}
          {MENU.map((group) => (
            <details key={group.label} className="shop-menu-group">
              {/*
                Picture beside the label: the customer who cannot name what
                they have picks it out by sight. Decorative to a screen reader
                — the label already says it — so alt is empty.
              */}
              <summary>
                {group.image && (
                  <img src={withBase(group.image)} alt="" loading="lazy" width={56} height={56}
                       className="shop-menu-thumb" />
                )}
                <span>{group.label}</span>
              </summary>
              {group.variant === 'brands' ? (
                <Link href="/merken" className="shop-menu-link" onClick={() => setMenuOpen(false)}>
                  Alle merken
                </Link>
              ) : (
                // The long brand lists go last, so the short links stay within reach of the thumb.
                [...group.columns].sort((a, b) => Number(a.look === 'wide') - Number(b.look === 'wide')).flatMap((column) => column.links).map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="shop-menu-link"
                    onClick={() => setMenuOpen(false)}
                  >
                    {link.image && <img src={withBase(link.image)} alt="" width={36} height={36} loading="lazy" style={{ objectFit: 'contain', marginRight: '.7rem' }} />}
                    {link.label}
                    {link.count && <span className="shop-menu-count">{link.count}</span>}
                  </Link>
                ))
              )}
            </details>
          ))}

          <Link href="/reparatie" className="shop-menu-link" onClick={() => setMenuOpen(false)}>
            Sleutel laten repareren
          </Link>
          <Link href="/aanbiedingen" className="shop-menu-link" onClick={() => setMenuOpen(false)}>
            Aanbiedingen
          </Link>

          <p className="shop-menu-label">Mijn gegevens</p>
          <Link href="/winkelmand" className="shop-menu-link" onClick={() => setMenuOpen(false)}>
            Winkelmand{cartCount > 0 ? ` (${cartCount})` : ''}
          </Link>
          <Link href="/account" className="shop-menu-link" onClick={() => setMenuOpen(false)}>
            Zakelijk account
          </Link>

          <p className="shop-menu-label">Hulp nodig?</p>
          <a href={`tel:${SITE_CONFIG.phoneTel}`} className="shop-menu-link">
            Bel {SITE_CONFIG.phone}
          </a>
          <a
            href={`https://wa.me/${SITE_CONFIG.whatsapp}`}
            className="shop-menu-link"
            target="_blank"
            rel="noopener noreferrer"
          >
            WhatsApp ons
          </a>
          <Link href="/verzending-en-retour" className="shop-menu-link" onClick={() => setMenuOpen(false)}>
            Verzending &amp; retour
          </Link>
        </div>
      </nav>
      <YourCarBar />
    </header>
  );
}
