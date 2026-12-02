import React from 'react';
import MarketIntelligence from './MarketIntelligence';
import MarketWalletBalance from './MarketWalletBalance';

function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: n < 1 ? 8 : 2,
  }).format(n);
}

function compact(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';

  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(n);
}

function percent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

export default function AssetDetailScreen({
  coin,
  loading = false,
  walletAddress = '',
  network = '',
  onBack,
  onSetAlert,
  isFavorite = false,
  onToggleFavorite,
}) {
  if (!coin) return null;

  const symbol = String(coin.symbol || '').toUpperCase();
  const change = Number(coin.price_change_percentage_24h);
  const positive = Number.isFinite(change) && change >= 0;
  const contract = coin.tokenAddress || coin.contractAddress || '';
  const description =
    typeof coin.description === 'string'
      ? coin.description
      : coin.description?.en || '';

  return (
    <section className="ad-page" dir="rtl">
      <header className="ad-topbar">
        <button type="button" onClick={onBack} aria-label="بازگشت">
          ←
        </button>

        <span>جزئیات دارایی</span>

        <button
          type="button"
          className={isFavorite ? 'ad-star active' : 'ad-star'}
          onClick={() => onToggleFavorite?.(coin)}
          aria-label="علاقه‌مندی"
        >
          {isFavorite ? '★' : '☆'}
        </button>
      </header>

      <div className="ad-identity">
        <div className="ad-coin">
          {coin.image
            ? <img src={coin.image} alt="" />
            : <span>◈</span>}
        </div>

        <div className="ad-name">
          <h2>{coin.name || symbol}</h2>
          <p>{symbol} · {network || coin.network || 'بازار جهانی'}</p>
        </div>

        <div className="ad-price">
          <strong>{money(coin.current_price)}</strong>
          <span className={positive ? 'ad-up' : 'ad-down'}>
            {percent(coin.price_change_percentage_24h)}
          </span>
        </div>
      </div>

      {loading && (
        <div className="ad-loading">
          در حال دریافت اطلاعات کامل ارز...
        </div>
      )}

      <div className="ad-chart">
        <MarketIntelligence coin={coin} />
      </div>

      <div className="ad-wallet">
        <h3>موجودی کیف پول</h3>
        <MarketWalletBalance
          coin={coin}
          walletAddress={walletAddress}
        />
      </div>

      <div className="ad-actions">
        <button type="button" disabled>
          ↗ ارسال
        </button>
        <button type="button" disabled>
          ▦ دریافت
        </button>
        <button type="button" disabled>
          ⇄ تبدیل
        </button>
      </div>

      <p className="ad-safe-note">
        عملیات ارسال، دریافت و تبدیل هنوز فعال نیست.
        برای امنیت دارایی‌ها هیچ تراکنشی خودکار انجام نمی‌شود.
      </p>

      <div className="ad-section">
        <h3>مشخصات بازار</h3>

        <div className="ad-grid">
          <div>
            <span>ارزش بازار</span>
            <strong>{money(coin.market_cap)}</strong>
          </div>
          <div>
            <span>حجم معاملات ۲۴ ساعته</span>
            <strong>{money(coin.total_volume)}</strong>
          </div>
          <div>
            <span>بالاترین قیمت ۲۴ ساعت</span>
            <strong>{money(coin.high_24h)}</strong>
          </div>
          <div>
            <span>پایین‌ترین قیمت ۲۴ ساعت</span>
            <strong>{money(coin.low_24h)}</strong>
          </div>
          <div>
            <span>عرضه در گردش</span>
            <strong>{compact(coin.circulating_supply)}</strong>
          </div>
          <div>
            <span>حداکثر عرضه</span>
            <strong>{compact(coin.max_supply)}</strong>
          </div>
          <div>
            <span>ارزش رقیق‌شده</span>
            <strong>{money(coin.fully_diluted_valuation)}</strong>
          </div>
          <div>
            <span>رتبه بازار</span>
            <strong>{coin.market_cap_rank || '—'}</strong>
          </div>
        </div>
      </div>

      <div className="ad-section">
        <h3>شبکه و قرارداد</h3>
        <div className="ad-network">
          <span>شبکه</span>
          <strong>{network || coin.network || 'نامشخص'}</strong>
        </div>

        {contract && (
          <div className="ad-contract">
            <span>آدرس قرارداد</span>
            <code dir="ltr">{contract}</code>
          </div>
        )}

        {coin.explorerUrl && (
          <a
            className="ad-link"
            href={coin.explorerUrl}
            target="_blank"
            rel="noreferrer"
          >
            مشاهده در مرورگر بلاک‌چین
          </a>
        )}
      </div>

      <div className="ad-section">
        <h3>دربارهٔ {coin.name || symbol}</h3>
        <p className="ad-description">
          {description || 'معرفی این ارز هنوز از منبع اطلاعات دریافت نشده است.'}
        </p>

        {coin.homepage && (
          <a
            className="ad-link"
            href={coin.homepage}
            target="_blank"
            rel="noreferrer"
          >
            وب‌سایت رسمی
          </a>
        )}
      </div>

      <button
        type="button"
        className="ad-alert-button"
        onClick={() => onSetAlert?.(coin)}
      >
        ساخت هشدار قیمت
      </button>
    </section>
  );
}
