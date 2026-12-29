import React from 'react';
import MarketIntelligence from './MarketIntelligence';
import MarketWalletBalance from './MarketWalletBalance';

const money = (value) => {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !Number.isFinite(Number(value))
  ) return '—';

  const n = Number(value);

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: n < 1 ? 8 : 2,
  }).format(n);
};

const compact = (value) => {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !Number.isFinite(Number(value))
  ) return '—';

  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(Number(value));
};

const percent = (value) => {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(Number(value))
  ) return 'ناموجود';

  const n = Number(value);
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
};

function getExplorer(coin, network) {
  const address = coin?.tokenAddress || coin?.contractAddress;

  if (!address) return coin?.explorerUrl || '';

  const chain = String(
    coin?.chainId || coin?.network || network || ''
  ).toLowerCase();

  const explorers = {
    bsc: 'https://bscscan.com/token/',
    '56': 'https://bscscan.com/token/',
    'bnb smart chain': 'https://bscscan.com/token/',
    'binance-smart-chain': 'https://bscscan.com/token/',
    ethereum: 'https://etherscan.io/token/',
    '1': 'https://etherscan.io/token/',
    polygon: 'https://polygonscan.com/token/',
    '137': 'https://polygonscan.com/token/',
    arbitrum: 'https://arbiscan.io/token/',
    '42161': 'https://arbiscan.io/token/',
    optimism: 'https://optimistic.etherscan.io/token/',
    base: 'https://basescan.org/token/',
    avalanche: 'https://snowtrace.io/token/',
    solana: 'https://solscan.io/token/',
    tron: 'https://tronscan.org/#/token20/',
    fantom: 'https://ftmscan.com/token/',
  };

  return explorers[chain]
    ? explorers[chain] + encodeURIComponent(address)
    : coin?.explorerUrl || '';
}

export default function AssetDetailScreen({
  coin,
  loading = false,
  walletAddress = '',
  network = '',
  favorites = [],
  onBack,
  onSetAlert,
  isFavorite = false,
  onToggleFavorite,
}) {
  if (!coin) return null;

  const favoriteId =
    coin.coinId || coin.id || coin.pairAddress || coin.address || '';

  const favoriteActive =
    isFavorite || favorites.includes(favoriteId);

  const displayNetwork =
    network || coin.network || coin.chainId || 'نامشخص';

  const symbol = String(coin.symbol || '').toUpperCase();
  const change = Number(coin.price_change_percentage_24h);

  const hasChange =
    coin.price_change_percentage_24h !== null &&
    coin.price_change_percentage_24h !== undefined &&
    Number.isFinite(change);

  const contract =
    coin.tokenAddress || coin.contractAddress || '';

  const description =
    typeof coin.description === 'string'
      ? coin.description
      : coin.description?.en || '';

  const homepage = Array.isArray(coin.homepage)
    ? coin.homepage.find(Boolean)
    : coin.homepage || coin.website || '';

  const explorer = getExplorer(coin, network);

  // محاسبه عرضه فقط در صورت وجود اطلاعات معتبر
  const hasSupplyValues =
    coin.circulating_supply != null &&
    coin.total_supply != null &&
    coin.circulating_supply !== '' &&
    coin.total_supply !== '';

  const circulatingSupply = Number(coin.circulating_supply);
  const totalSupply = Number(coin.total_supply);

  const hasSupplySplit =
    hasSupplyValues &&
    Number.isFinite(circulatingSupply) &&
    Number.isFinite(totalSupply) &&
    circulatingSupply >= 0 &&
    totalSupply > 0 &&
    totalSupply >= circulatingSupply;

  const outsideSupply = hasSupplySplit
    ? totalSupply - circulatingSupply
    : null;

  const releasedPercent = hasSupplySplit
    ? (circulatingSupply / totalSupply) * 100
    : null;

  const outsidePercent = hasSupplySplit
    ? (outsideSupply / totalSupply) * 100
    : null;

  const supplyPercentText = (value) =>
    value === null ? '—' : `${value.toFixed(2)}٪`;

  const stats = [
    ['رتبه بازار', coin.market_cap_rank ? `#${coin.market_cap_rank}` : '—'],
    ['ارزش بازار', money(coin.market_cap)],
    ['حجم معاملات ۲۴ ساعته', money(coin.total_volume)],
    ['بالاترین قیمت ۲۴ ساعت', money(coin.high_24h)],
    ['پایین‌ترین قیمت ۲۴ ساعت', money(coin.low_24h)],
    ['بالاترین قیمت تاریخی', money(coin.ath)],
    ['پایین‌ترین قیمت تاریخی', money(coin.atl)],
    ['عرضه در گردش', compact(coin.circulating_supply)],
    ['عرضه کل', compact(coin.total_supply)],
    ['حداکثر عرضه', compact(coin.max_supply)],
    [
      'آزادشده (در گردش)',
      hasSupplySplit
        ? `${compact(circulatingSupply)} · ${supplyPercentText(releasedPercent)}`
        : 'اطلاعات موجود نیست',
    ],
    [
      'خارج از گردش (برآوردی)',
      hasSupplySplit
        ? `${compact(outsideSupply)} · ${supplyPercentText(outsidePercent)}`
        : 'اطلاعات موجود نیست',
    ],
    ['ارزش رقیق‌شده', money(coin.fully_diluted_valuation)],
  ];

  async function copyContract() {
    if (!contract) return;

    try {
      await navigator.clipboard.writeText(contract);
      window.alert('آدرس قرارداد کاپی شد.');
    } catch {
      window.prompt('آدرس قرارداد را کاپی کنید:', contract);
    }
  }

  const styles = `
    .ad-page {
      position: fixed;
      inset: 0;
      z-index: 9999;
      overflow-y: auto;
      width: 100%;
      min-height: 100%;
      padding: 14px 14px 45px;
      box-sizing: border-box;
      color: #edf3ff;
      background: #0c111b;
      font-family: inherit;
      direction: rtl;
    }

    .ad-inner {
      width: 100%;
      max-width: 850px;
      margin: auto;
    }

    .ad-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 22px;
    }

    .ad-topbar button {
      width: 45px;
      height: 45px;
      border: 1px solid #29364c;
      border-radius: 50%;
      color: #fff;
      background: #171f30;
      font-size: 25px;
      cursor: pointer;
    }

    .ad-topbar span {
      color: #aab8ce;
      font-size: 13px;
      font-weight: 700;
    }

    .ad-topbar .ad-star.active {
      color: #ffd166;
    }

    .ad-identity {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 18px 13px;
      margin-bottom: 14px;
      border: 1px solid #293750;
      border-radius: 19px;
      background: linear-gradient(135deg,#192940,#111a29);
    }

    .ad-coin {
      width: 55px;
      height: 55px;
      flex-shrink: 0;
      overflow: hidden;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: #293851;
      font-size: 24px;
    }

    .ad-coin img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .ad-name {
      flex: 1;
      min-width: 0;
    }

    .ad-name h1 {
      margin: 0 0 5px;
      font-size: 21px;
      font-weight: 850;
      overflow-wrap: anywhere;
    }

    .ad-name p {
      margin: 0 0 5px;
      color: #aab8ce;
      font-size: 12px;
    }

    .ad-name small {
      color: #8192ad;
      font-size: 10px;
    }

    .ad-price {
      text-align: left;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 5px;
      max-width: 47%;
    }

    .ad-price strong {
      font-size: clamp(16px,4vw,24px);
      direction: ltr;
      white-space: nowrap;
    }

    .ad-price span {
      font-size: 13px;
      font-weight: 800;
      direction: ltr;
    }

    .ad-price small {
      color: #8192ad;
      font-size: 10px;
    }

    .ad-up { color: #27ca91; }
    .ad-down { color: #ff6578; }
    .ad-neutral { color: #aab8ce; }

    .ad-panel {
      padding: 16px;
      margin: 13px 0;
      border: 1px solid #293750;
      border-radius: 17px;
      background: #121c2c;
    }

    .ad-heading {
      margin-bottom: 13px;
    }

    .ad-heading h2 {
      margin: 0 0 5px;
      color: #f3f6ff;
      font-size: 16px;
      font-weight: 800;
    }

    .ad-heading p {
      margin: 0;
      color: #879ab5;
      font-size: 11px;
      line-height: 1.8;
    }

    .ad-grid {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 9px;
    }

    .ad-stat {
      min-width: 0;
      padding: 12px 10px;
      border: 1px solid #2a3b55;
      border-radius: 12px;
      background: #18263a;
    }

    .ad-stat span {
      display: block;
      margin-bottom: 8px;
      color: #91a4bf;
      font-size: 11px;
    }

    .ad-stat strong {
      display: block;
      color: #f3f6ff;
      font-size: 13px;
      overflow-wrap: anywhere;
    }

    .ad-network-row {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      padding: 13px;
      border: 1px solid #2a3b55;
      border-radius: 11px;
      background: #18263a;
      font-size: 12px;
    }

    .ad-network-row span,
    .ad-contract span {
      color: #91a4bf;
    }

    .ad-contract {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 13px;
      margin-top: 9px;
      border: 1px solid #2a3b55;
      border-radius: 11px;
      background: #18263a;
    }

    .ad-contract code {
      color: #c7dcfa;
      font-size: 11px;
      line-height: 1.8;
      overflow-wrap: anywhere;
      text-align: left;
    }

    .ad-copy,
    .ad-alert {
      width: 100%;
      padding: 12px;
      border: 0;
      border-radius: 11px;
      color: #fff;
      background: #276ec0;
      font: inherit;
      font-size: 13px;
      font-weight: 750;
      cursor: pointer;
    }

    .ad-link {
      display: inline-block;
      margin-top: 11px;
      padding: 11px 14px;
      border: 1px solid #31577c;
      border-radius: 10px;
      color: #9dccff;
      text-decoration: none;
      font-size: 12px;
    }

    .ad-description {
      color: #bac8dc;
      font-size: 13px;
      line-height: 2;
      overflow-wrap: anywhere;
    }

    .ad-loading {
      padding: 12px;
      margin: 10px 0;
      border: 1px solid #35547a;
      border-radius: 12px;
      color: #b9d8ff;
      background: #142943;
      font-size: 12px;
    }

    .ad-note {
      color: #8496af;
      font-size: 10px;
      line-height: 1.9;
    }

    .ad-chart-area .mi-workspace {
      margin-top: 0;
    }

    .ad-chart-area .mi-card {
      margin-top: 10px;
      border-radius: 13px;
    }

    .ad-chart-area .mi-card:first-child {
      margin-top: 0;
    }

    .ad-wallet-area .mn-wallet-balance {
      margin-top: 0;
    }

    @media(max-width: 480px) {
      .ad-page {
        padding: 10px 10px 35px;
      }

      .ad-identity {
        gap: 8px;
        padding: 14px 9px;
      }

      .ad-coin {
        width: 45px;
        height: 45px;
      }

      .ad-name h1 {
        font-size: 17px;
      }

      .ad-name p {
        font-size: 10px;
      }

      .ad-price strong {
        font-size: 15px;
      }

      .ad-price span {
        font-size: 11px;
      }

      .ad-panel {
        padding: 12px;
      }

      .ad-stat {
        padding: 10px 8px;
      }

      .ad-stat strong {
        font-size: 12px;
      }
    }
  `;

  return (
    <>
      <style>{styles}</style>

      <main className="ad-page">
        <div className="ad-inner">

          <header className="ad-topbar">
            <button
              type="button"
              onClick={onBack}
              aria-label="بازگشت به بازار"
            >
              ‹
            </button>

            <span>جزئیات اختصاصی ارز</span>

            <button
              type="button"
              className={favoriteActive ? 'ad-star active' : 'ad-star'}
              onClick={() => onToggleFavorite?.(favoriteId)}
              aria-label="علاقه‌مندی"
            >
              {favoriteActive ? '★' : '☆'}
            </button>
          </header>

          <section className="ad-identity">
            <div className="ad-coin">
              {coin.image
                ? <img src={coin.image} alt={symbol} />
                : '◈'}
            </div>

            <div className="ad-name">
              <h1>{coin.name || symbol}</h1>
              <p>{symbol} · {displayNetwork}</p>

              <small>
                {coin.kind === 'dex'
                  ? 'توکن بازار غیرمتمرکز'
                  : coin.dataSource || coin.source || 'اطلاعات بازار'}
              </small>
            </div>

            <div className="ad-price">
              <strong>{money(coin.current_price)}</strong>

              <span className={
                !hasChange
                  ? 'ad-neutral'
                  : change >= 0 ? 'ad-up' : 'ad-down'
              }>
                {hasChange ? percent(change) : 'ناموجود'}
              </span>

              <small>تغییر ۲۴ ساعت</small>
            </div>
          </section>

          {loading && (
            <div className="ad-loading">
              در حال دریافت جزئیات تازه ارز...
            </div>
          )}

          <section className="ad-panel ad-chart-area">
            <div className="ad-heading">
              <h2>نمودار و تحلیل قیمت</h2>
              <p>تاریخچه قیمت و وضعیت بازار</p>
            </div>

            <MarketIntelligence coin={coin} />
          </section>

          <section className="ad-panel ad-wallet-area">
            <div className="ad-heading">
              <h2>موجودی کیف پول</h2>
              <p>موجودی همین دارایی در کیف پول متصل · فقط خواندنی</p>
            </div>

            <MarketWalletBalance
              coin={coin}
              walletAddress={walletAddress}
            />
          </section>

          <section className="ad-panel">
            <div className="ad-heading">
              <h2>آمار و مشخصات بازار</h2>
              <p>اطلاعات ارائه‌شده توسط منبع داده</p>
            </div>

            <div className="ad-grid">
              {stats.map(([label, value]) => (
                <div className="ad-stat" key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="ad-panel">
            <div className="ad-heading">
              <h2>شبکه و قرارداد هوشمند</h2>
              <p>مشخصات فنی و هویت بلاک‌چینی دارایی</p>
            </div>

            <div className="ad-network-row">
              <span>شبکه</span>
              <strong>{displayNetwork}</strong>
            </div>

            {contract ? (
              <div className="ad-contract">
                <span>آدرس قرارداد</span>
                <code dir="ltr">{contract}</code>

                <button
                  type="button"
                  className="ad-copy"
                  onClick={copyContract}
                >
                  کاپی آدرس قرارداد
                </button>
              </div>
            ) : (
              <p className="ad-note">
                برای این دارایی قرارداد توکن ارائه نشده است.
                ممکن است ارز اصلی شبکه باشد.
              </p>
            )}

            {explorer && (
              <a
                className="ad-link"
                href={explorer}
                target="_blank"
                rel="noreferrer"
              >
                مشاهده قرارداد در مرورگر بلاک‌چین ↗
              </a>
            )}
          </section>

          <section className="ad-panel">
            <div className="ad-heading">
              <h2>درباره {coin.name || symbol}</h2>
              <p>معرفی و اطلاعات پروژه</p>
            </div>

            <p className="ad-description">
              {description ||
                'توضیحات رسمی این دارایی از منبع فعلی دریافت نشده است.'}
            </p>

            {homepage && (
              <a
                className="ad-link"
                href={homepage}
                target="_blank"
                rel="noreferrer"
              >
                وب‌سایت رسمی پروژه ↗
              </a>
            )}
          </section>

          <section className="ad-panel">
            <div className="ad-heading">
              <h2>هشدار قیمت</h2>
              <p>تغییرات قیمت این ارز را دنبال کن.</p>
            </div>

            <button
              type="button"
              className="ad-alert"
              onClick={() => onSetAlert?.(coin)}
            >
              ＋ ساخت هشدار قیمت
            </button>
          </section>

          <p className="ad-note">
            اطلاعات ممکن است با تأخیر یا محدودیت منبع نمایش داده شود.
            مقدار خارج از گردش یک برآورد است و به معنی قفل‌بودن توکن نیست.
            موجودی کیف پول فقط خوانده می‌شود. این صفحه توصیه خرید یا فروش نیست.
          </p>

        </div>
      </main>
    </>
  );
}
