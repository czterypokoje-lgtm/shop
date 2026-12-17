import { formatPrice } from '@/lib/money';
import { TRADE_FROM, TRADE_PERCENT } from '@/lib/trade';
import type { CartTotals } from '@/lib/cart';

/** For a trade account only: the trade prices are in, or how much is missing. */
export default function TradeNote({ totals }: { totals: CartTotals }) {
  if (!totals.trade && totals.tradeNow == null) return null;
  return (
    <p role="status" style={{ margin: '0 0 1rem', padding: '.7rem .85rem', borderRadius: 8, background: totals.trade ? '#dcfce7' : '#fef3c7', color: '#0f172a', fontSize: '.9rem', lineHeight: 1.5 }}>
      {totals.trade
        ? <><b>Vakhandelprijzen toegepast.</b> Andere kortingen gelden niet daarbovenop.</>
        : <><b>Nog {formatPrice(TRADE_FROM - totals.tradeNow!)} tot uw vakhandelprijs</b> (tot {TRADE_PERCENT}% korting). Uw artikelen komen nu op {formatPrice(totals.tradeNow!)}; het minimum is {formatPrice(TRADE_FROM)}.</>}
    </p>
  );
}
