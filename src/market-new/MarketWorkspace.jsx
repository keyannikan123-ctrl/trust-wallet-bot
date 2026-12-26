
import React, { useEffect, useState } from 'react';
import {
  searchMarketAssets,
  fetchCoinMarket,
  getNetworkName,
} from '../services/market';
import AssetDetailScreen from './AssetDetailScreen';

const styles = {
  shell: { width: '100%', color: '#e8edf7', direction: 'rtl' },
  panel: { padding: '18px', border: '1px solid #26364d', borderRadius: '16px', background: '#111d2e' },
  heading: { margin: '0 0 7px', fontSize: '19px', fontWeight: 800 },
  muted: { margin: '0 0 14px', color: '#91a3bd', fontSize: '12px', lineHeight: 1.8 },
  searchRow: { display: 'flex', gap: '8px', alignItems: 'stretch' },
  input: { flex: 1, minWidth: 0, padding: '13px 14px', color: '#f3f6fc', background: '#0c1625', border: '1px solid #344761', borderRadius: '11px', font: 'inherit', fontSize: '14px', outline: 'none' },
  button: { padding: '11px 14px', color: '#fff', background: '#1764b2', border: '1px solid #287bc9', borderRadius: '10px', font: 'inherit', fontSize: '13px', cursor: 'pointer' },
  secondary: { color: '#c5d2e5', background: '#17263a', borderColor: '#344761' },
  message: { marginTop: '12px', padding: '12px', color: '#bdcbe0', background: '#142238', border: '1px solid #2b405b', borderRadius: '10px', fontSize: '12px', lineHeight: 1.8 },
  result: { display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', marginTop: '9px', border: '1px solid #293c55', borderRadius: '12px', background: '#142238' },
  coinButton: { flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '10px', padding: 0, color: 'inherit', textAlign: 'right', background: 'transparent', border: 0, font: 'inherit', cursor: 'pointer' },
  image: { width: '34px', height: '34px', flexShrink: 0, borderRadius: '50%', objectFit: 'cover', background: '#26364d' },
  coinName: { display: 'block', color: '#f1f5fb', fontSize: '13px', fontWeight: 750 },
  coinMeta: { display: 'block', marginTop: '4px', color: '#91a3bd', fontSize: '10px', lineHeight: 1.6, overflowWrap: 'anywhere' },
  price: { display: 'block', color: '#f1f5fb', fontSize: '12px', direction: 'ltr', textAlign: 'left', whiteSpace: 'nowrap' },
  star: { padding: '7px', color: '#ffc94d', background: 'transparent', border: 0, fontSize: '20px', cursor: 'pointer' },
};

function price(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'قیمت ناموجود';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: Number(value) < 1 ? 8 : 2,
  }).format(Number(value));
}

function networkOf(coin) {
  const id = String(coin?.coinId || coin?.id || '').toLowerCase().replace(/^cg:/, '');
  if (id === 'binancecoin' || coin?.isNative === true) return 'BNB Smart Chain · ارز اصلی';
  if (coin?.kind === 'dex' || coin?.tokenAddress) return getNetworkName(coin.chainId || coin.network);
  if (coin?.kind === 'coingecko') return 'بازار جهانی';
  return coin?.network || coin?.dataSource || 'شبکه نامشخص';
}

function shortAddress(address) {
  if (!address) return '';
  const value = String(address);
  return value.length > 18 ? value.slice(0, 9) + '…' + value.slice(-6) : value;
}

function coinKey(coin) {
  if (coin?.kind === 'dex' && coin.tokenAddress) {
    return 'dex:' + String(coin.chainId || '').toLowerCase() + ':' + coin.tokenAddress.toLowerCase();
  }
  return 'coin:' + String(coin?.coinId || coin?.id || '').toLowerCase();
}

function rankResults(items, query) {
  const canonical = {
    bnb: 'binancecoin',
    binance: 'binancecoin',
    'binance coin': 'binancecoin',
    btc: 'bitcoin',
    bitcoin: 'bitcoin',
    eth: 'ethereum',
    ethereum: 'ethereum',
  }[String(query).trim().toLowerCase()];

  return [...items].sort((a, b) => {
    const aMain = Boolean(canonical && a.kind === 'coingecko' && a.coinId === canonical);
    const bMain = Boolean(canonical && b.kind === 'coingecko' && b.coinId === canonical);
    if (aMain !== bMain) return aMain ? -1 : 1;

    const q = String(query).trim().toLowerCase();
    const aExact = String(a.name || '').toLowerCase() === q || String(a.symbol || '').toLowerCase() === q;
    const bExact = String(b.name || '').toLowerCase() === q || String(b.symbol || '').toLowerCase() === q;
    if (aExact !== bExact) return aExact ? -1 : 1;

    return (Number(a.market_cap_rank) || Infinity) - (Number(b.market_cap_rank) || Infinity);
  });
}

export default function MarketWorkspace({
  loading = false,
  marketError = '',
  onRefresh,
  favorites = [],
  onToggleFavorite,
  onSetAlert,
  walletAddress = '',
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const query = search.trim();

    if (!query) {
      setResults([]);
      setSearching(false);
      setSearchError('');
      return undefined;
    }

    let active = true;

    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError('');

      try {
        const found = await searchMarketAssets(query);

        if (active) {
          const unique = new Map();

          (Array.isArray(found) ? found : []).forEach((coin) => {
            const key = coinKey(coin);
            if (key && !unique.has(key)) unique.set(key, coin);
          });

          setResults(rankResults([...unique.values()], query).slice(0, 20));
        }
      } catch {
        if (active) {
          setResults([]);
          setSearchError('جست‌وجو انجام نشد. اتصال اینترنت یا منبع اطلاعات را بررسی کنید.');
        }
      } finally {
        if (active) setSearching(false);
      }
    }, 500);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    if (!selectedCoin) {
      setDetails(null);
      setDetailLoading(false);
      return undefined;
    }

    let active = true;
    setDetailLoading(true);
    setDetails(null);

    fetchCoinMarket(selectedCoin)
      .then((value) => {
        if (active) setDetails(value || selectedCoin);
      })
      .catch(() => {
        if (active) setDetails(selectedCoin);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCoin]);

  const favoriteIds = Array.isArray(favorites)
    ? favorites.map((item) => String(typeof item === 'object' ? item.id : item))
    : [];

  const detailCoin = details || selectedCoin;

  function clearSearch() {
    setSearch('');
    setResults([]);
    setSearchError('');
  }

  function toggleFavorite(coin) {
    if (coin && typeof onToggleFavorite === 'function') {
      onToggleFavorite(coin.id);
    }
  }

  if (selectedCoin) {
    return (
      <AssetDetailScreen
        coin={detailCoin}
        loading={detailLoading}
        walletAddress={walletAddress}
        network={networkOf(detailCoin)}
        onBack={() => setSelectedCoin(null)}
        onSetAlert={onSetAlert}
        isFavorite={favoriteIds.includes(String(detailCoin?.id))}
        onToggleFavorite={() => toggleFavorite(detailCoin)}
      />
    );
  }

  return (
    <section style={styles.shell}>
      <div style={styles.panel}>
        <h2 style={styles.heading}>ORBITRA | جستجوی ارز دیجیتال</h2>

        <p style={styles.muted}>
          نام، نماد یا آدرس قرارداد ارز را بنویس.
          فقط نتیجه‌های جست‌وجو نمایش داده می‌شوند.
          برای دیدن جزئیات، روی ارز بزن.
        </p>

        <div style={styles.searchRow}>
          <input
            style={styles.input}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="مثلاً BNB، Bitcoin یا آدرس قرارداد..."
            aria-label="جستجوی ارز"
          />

          {search && (
            <button
              type="button"
              style={{ ...styles.button, ...styles.secondary }}
              onClick={clearSearch}
            >
              پاک‌کردن
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
          <button
            type="button"
            style={{ ...styles.button, ...styles.secondary }}
            onClick={() => onRefresh && onRefresh()}
            disabled={loading}
          >
            {loading ? 'در حال تازه‌سازی…' : 'تازه‌سازی قیمت‌ها'}
          </button>

          <span style={{ ...styles.muted, margin: 'auto 0' }}>
            جست‌وجو در بازار جهانی و توکن‌های شبکه‌ها
          </span>
        </div>
      </div>

      {marketError && <div style={styles.message}>{marketError}</div>}

      {searching && <div style={styles.message}>در حال جست‌وجو…</div>}

      {searchError && <div style={styles.message}>{searchError}</div>}

      {!search.trim() && (
        <div style={styles.message}>
          برای شروع، نام یا نماد یک ارز را بنویس؛
          فهرست طولانی ارزها دیگر در این صفحه نمایش داده نمی‌شود.
        </div>
      )}

      {search.trim() && !searching && !searchError && results.length === 0 && (
        <div style={styles.message}>
          نتیجه‌ای پیدا نشد. نام، نماد یا آدرس قرارداد را بررسی کن.
        </div>
      )}

      {results.map((coin) => {
        const address = coin.tokenAddress || coin.contractAddress || '';
        const favorite = favoriteIds.includes(String(coin.id));

        return (
          <article key={coinKey(coin)} style={styles.result}>
            <button
              type="button"
              style={styles.coinButton}
              onClick={() => setSelectedCoin(coin)}
            >
              {coin.image ? (
                <img
                  src={coin.image}
                  alt=""
                  loading="lazy"
                  style={styles.image}
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <span style={{ ...styles.image, display: 'grid', placeItems: 'center' }}>
                  ◈
                </span>
              )}

              <span style={{ minWidth: 0, flex: 1 }}>
                <strong style={styles.coinName}>
                  {coin.name} · {String(coin.symbol || '').toUpperCase()}
                </strong>

                <small style={styles.coinMeta}>
                  {networkOf(coin)}
                  {address ? ' · قرارداد: ' + shortAddress(address) : ''}
                </small>

                <small style={styles.coinMeta}>
                  {coin.kind === 'dex'
                    ? 'توکن مستقل · بررسی شبکه و قرارداد'
                    : 'دارایی بازار جهانی'}
                  {coin.market_cap_rank ? ' · رتبه #' + coin.market_cap_rank : ''}
                </small>
              </span>

              <strong style={styles.price}>
                {price(coin.current_price)}
              </strong>
            </button>

            <button
              type="button"
              style={styles.star}
              aria-label="افزودن به علاقه‌مندی‌ها"
              onClick={() => toggleFavorite(coin)}
            >
              {favorite ? '★' : '☆'}
            </button>
          </article>
        );
      })}

      {results.length > 0 && (
        <p style={{ ...styles.muted, marginTop: '12px' }}>
          برای دیدن قیمت‌ها، مشخصات، شبکه و آدرس قرارداد، یک ارز را انتخاب کن.
        </p>
      )}
    </section>
  );
}
