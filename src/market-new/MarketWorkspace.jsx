import React, { useEffect, useState } from 'react';
import {
  searchMarketAssets,
  fetchCoinMarket,
  getNetworkName
} from '../services/market';
import AssetDetailScreen from './AssetDetailScreen';

const canonicalIds = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  BNB: 'binancecoin'
};

function normalizeSymbol(value) {
  return String(value || '').trim().toUpperCase();
}

function canonicalIdFor(symbol) {
  return canonicalIds[normalizeSymbol(symbol)] || null;
}

function isCanonicalAsset(asset, symbol) {
  if (!asset) return false;
  const target = normalizeSymbol(symbol);
  const id = String(asset.coinId || asset.id || asset.apiId || '').toLowerCase();
  const assetSymbol = normalizeSymbol(asset.symbol);

  if (target === 'BNB') {
    return id === 'binancecoin' ||
      (asset.kind === 'coincap' && assetSymbol === 'BNB');
  }
  if (target === 'BTC') return id === 'bitcoin';
  if (target === 'ETH') return id === 'ethereum';
  return false;
}

function getAssetId(asset) {
  return String(
    asset?.coinId || asset?.id || asset?.pairAddress || asset?.address || ''
  ).toLowerCase();
}

function getAssetNetwork(asset) {
  if (!asset) return 'شبکه نامشخص';
  if (asset.chainId) return getNetworkName(asset.chainId) || asset.chainId;
  if (asset.chain) return getNetworkName(asset.chain) || asset.chain;
  if (asset.kind === 'coingecko' || asset.kind === 'coincap') return 'بازار اصلی';
  return 'شبکه نامشخص';
}

function shortAddress(address) {
  if (!address || address.length < 15) return address || '';
  return `${address.slice(0, 7)}...${address.slice(-5)}`;
}

function uniqueAssets(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = [
      normalizeSymbol(item.symbol),
      getAssetId(item),
      item.chainId || item.chain || ''
    ].join('-');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function formatPrice(value) {
  const price = Number(value);
  if (!Number.isFinite(price) || price <= 0) return '—';
  return price.toLocaleString('en-US', {
    maximumFractionDigits: price < 1 ? 8 : 2
  });
}

export default function MarketWorkspace({
  coins = [],
  loading = false,
  loadingMore = false,
  hasMore = false,
  marketError = '',
  walletAddress = '',
  onRefresh,
  onLoadMore,
  favorites = [],
  onToggleFavorite,
  onSetAlert
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [detailCoin, setDetailCoin] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showAllMarket, setShowAllMarket] = useState(false);
  const [sortBy, setSortBy] = useState('rank');

  useEffect(() => {
    const query = search.trim();
    if (!query) {
      setResults([]);
      setSearchError('');
      setSearching(false);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError('');
      try {
        const onlineResults = await searchMarketAssets(query);
        if (!active) return;

        const symbol = normalizeSymbol(query);
        const canonicalId = canonicalIdFor(symbol);
        const localCanonical = canonicalId
          ? coins.find((coin) => {
              const id = String(
                coin?.coinId || coin?.id || coin?.apiId || ''
              ).toLowerCase();
              return id === canonicalId && Number(coin?.current_price) > 0;
            })
          : null;

        const combined = uniqueAssets([
          ...(localCanonical ? [localCanonical] : []),
          ...(Array.isArray(onlineResults) ? onlineResults : [])
        ]);

        combined.sort((a, b) => {
          const aCanonical = isCanonicalAsset(a, symbol) ? 1 : 0;
          const bCanonical = isCanonicalAsset(b, symbol) ? 1 : 0;
          if (aCanonical !== bCanonical) return bCanonical - aCanonical;
          const aVolume = Number(a.volume || a.total_volume || 0);
          const bVolume = Number(b.volume || b.total_volume || 0);
          return bVolume - aVolume;
        });

        setResults(combined.slice(0, 20));
        if (!combined.length) {
          setSearchError('ارزی با این نام یا نماد پیدا نشد.');
        }
      } catch (error) {
        if (active) {
          setResults([]);
          setSearchError('جست‌وجو انجام نشد. دوباره کوشش کنید.');
        }
      } finally {
        if (active) setSearching(false);
      }
    }, 500);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, coins]);

  useEffect(() => {
    if (!selectedCoin) {
      setDetailCoin(null);
      return;
    }

    let active = true;
    async function loadDetails() {
      setDetailLoading(true);
      try {
        const data = await fetchCoinMarket(selectedCoin);
        if (active) setDetailCoin(data || selectedCoin);
      } catch (error) {
        if (active) setDetailCoin(selectedCoin);
      } finally {
        if (active) setDetailLoading(false);
      }
    }
    loadDetails();

    return () => {
      active = false;
    };
  }, [selectedCoin]);

  function openCoin(coin) {
    setSelectedCoin(coin);
    setDetailCoin(null);
  }

  function goBackToMarket() {
    setSelectedCoin(null);
    setDetailCoin(null);
  }

  if (selectedCoin) {
    return (
      <div style={{ width: '100%' }}>
        {detailLoading && (
          <div style={{ padding: 15, textAlign: 'center' }}>
            در حال دریافت جزئیات ارز...
          </div>
        )}
        {detailCoin && (
          <AssetDetailScreen
            asset={detailCoin}
            coin={detailCoin}
            walletAddress={walletAddress}
            favorites={favorites}
            onBack={goBackToMarket}
            onToggleFavorite={onToggleFavorite}
            onSetAlert={onSetAlert}
          />
        )}
      </div>
    );
  }

  const marketCoins = Array.isArray(coins) ? [...coins] : [];
  marketCoins.sort((a, b) => {
    if (sortBy === 'price') {
      return (Number(b.current_price) || 0) -
        (Number(a.current_price) || 0);
    }
    if (sortBy === 'change') {
      return (Number(b.price_change_percentage_24h) || 0) -
        (Number(a.price_change_percentage_24h) || 0);
    }
    return (Number(a.market_cap_rank) || 999999) -
      (Number(b.market_cap_rank) || 999999);
  });

  const visibleCoins = marketCoins.slice(0, showAllMarket ? 100 : 10);

  return (
    <div style={{ width: '100%', maxWidth: 850, margin: '0 auto' }}>
      <section
        style={{
          padding: 16,
          borderRadius: 18,
          background: 'var(--card, #111827)',
          border: '1px solid var(--border, #263244)'
        }}
      >
        <h2 style={{ margin: '0 0 8px', fontSize: 21 }}>
          بازار ارزهای دیجیتال
        </h2>
        <p style={{ margin: '0 0 14px', opacity: 0.7, fontSize: 13 }}>
          قیمت زنده و بررسی ارزهای دیجیتال
        </p>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="جست‌وجو: BNB، BTC، ETH یا آدرس قرارداد"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '15px 16px',
            borderRadius: 13,
            border: '1px solid #475569',
            outline: 'none',
            background: '#0b1220',
            color: '#fff',
            fontSize: 15
          }}
        />
        {search.trim() && (
          <button
            onClick={() => setSearch('')}
            style={{
              marginTop: 10,
              padding: '8px 13px',
              borderRadius: 10,
              border: 'none',
              background: '#263449',
              color: '#fff'
            }}
          >
            پاک کردن جست‌وجو
          </button>
        )}
      </section>

      {!search.trim() && (
        <section
          style={{
            marginTop: 14,
            padding: 14,
            borderRadius: 16,
            background: 'var(--card, #111827)',
            border: '1px solid var(--border, #263244)'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              marginBottom: 12
            }}
          >
            <strong style={{ fontSize: 16 }}>ارزهای برتر بازار</strong>
            <span style={{ color: '#22c55e', fontSize: 12 }}>● بازار زنده</span>
          </div>

          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 12 }}>
            {[
              ['rank', 'رتبه بازار'],
              ['price', 'قیمت'],
              ['change', 'تغییرات']
            ].map(([value, label]) => (
              <button
                key={value}
                onClick={() => setSortBy(value)}
                style={{
                  padding: '7px 11px',
                  borderRadius: 9,
                  border: '1px solid #334155',
                  background: sortBy === value ? '#245b49' : '#172033',
                  color: '#fff',
                  fontSize: 12
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {loading && marketCoins.length === 0 && (
            <div style={{ padding: 20, textAlign: 'center' }}>
              در حال دریافت قیمت ارزها...
            </div>
          )}

          {marketError && marketCoins.length === 0 && (
            <div style={{ padding: 15, color: '#f59e0b', textAlign: 'center' }}>
              {marketError}
            </div>
          )}

          {!loading && !marketCoins.length && !marketError && (
            <div style={{ padding: 18, textAlign: 'center', opacity: 0.7 }}>
              هنوز اطلاعات بازار دریافت نشده است.
            </div>
          )}

          {visibleCoins.map((coin, index) => {
            const symbol = normalizeSymbol(coin.symbol);
            const change = Number(coin.price_change_percentage_24h);
            const hasChange = Number.isFinite(change);

            return (
              <button
                key={`${getAssetId(coin)}-${index}`}
                onClick={() => openCoin(coin)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '12px 8px',
                  border: 'none',
                  borderBottom: '1px solid #263244',
                  background: 'transparent',
                  color: 'inherit',
                  textAlign: 'right',
                  cursor: 'pointer'
                }}
              >
                {coin.image ? (
                  <img
                    src={coin.image}
                    alt=""
                    loading="lazy"
                    style={{ width: 34, height: 34, borderRadius: '50%' }}
                  />
                ) : (
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      display: 'grid',
                      placeItems: 'center',
                      background: '#263449',
                      fontSize: 11,
                      fontWeight: 700
                    }}
                  >
                    {symbol.slice(0, 3)}
                  </span>
                )}

                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: 'block', fontWeight: 700, fontSize: 14 }}>
                    {coin.name || symbol}
                  </span>
                  <span style={{ display: 'block', opacity: 0.65, fontSize: 11, marginTop: 4 }}>
                    {symbol} · رتبه {coin.market_cap_rank || '—'}
                  </span>
                </span>

                <span style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>
                  <span style={{ display: 'block', fontWeight: 700, fontSize: 13 }}>
                    ${formatPrice(coin.current_price)}
                  </span>
                  <span
                    style={{
                      display: 'block',
                      marginTop: 4,
                      fontSize: 11,
                      color: !hasChange ? '#94a3b8' : change >= 0 ? '#22c55e' : '#f87171'
                    }}
                  >
                    {hasChange ? `${change > 0 ? '+' : ''}${change.toFixed(2)}%` : '—'}
                  </span>
                </span>
              </button>
            );
          })}

          {marketCoins.length > 10 && (
            <button
              onClick={() => setShowAllMarket((value) => !value)}
              style={{
                width: '100%',
                marginTop: 14,
                padding: 12,
                borderRadius: 11,
                border: '1px solid #3b526e',
                background: '#172b42',
                color: '#fff',
                fontWeight: 700
              }}
            >
              {showAllMarket ? 'نمایش فقط ۱۰ ارز برتر' : 'نمایش ۱۰۰ ارز برتر'}
            </button>
          )}

          {showAllMarket && hasMore && (
            <button
              onClick={onLoadMore}
              disabled={loadingMore}
              style={{
                width: '100%',
                marginTop: 9,
                padding: 11,
                borderRadius: 11,
                border: '1px solid #334155',
                background: '#172033',
                color: '#fff'
              }}
            >
              {loadingMore ? 'در حال دریافت...' : 'دریافت صفحه بعدی ارزها'}
            </button>
          )}

          <button
            onClick={onRefresh}
            disabled={loading}
            style={{
              width: '100%',
              marginTop: 9,
              padding: 10,
              borderRadius: 11,
              border: '1px solid #334155',
              background: 'transparent',
              color: '#cbd5e1'
            }}
          >
            {loading ? 'در حال تازه‌سازی...' : 'تازه‌سازی بازار'}
          </button>
        </section>
      )}

      {searching && (
        <div style={{ padding: 20, textAlign: 'center' }}>
          در حال جست‌وجو...
        </div>
      )}

      {searchError && !searching && (
        <div style={{ padding: 16, textAlign: 'center', color: '#f59e0b' }}>
          {searchError}
        </div>
      )}

      {search.trim() && results.map((coin, index) => {
        const symbol = normalizeSymbol(coin.symbol);
        const canonical = isCanonicalAsset(coin, search);
        const address = coin.contractAddress || coin.address || coin.pairAddress;
        const price = Number(
          coin.current_price ?? coin.price ?? coin.priceUsd ?? 0
        );

        return (
          <button
            key={`${getAssetId(coin)}-${coin.chainId || coin.chain || index}`}
            onClick={() => openCoin(coin)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: 15,
              marginTop: 10,
              borderRadius: 15,
              border: canonical ? '1px solid #16a34a' : '1px solid #334155',
              background: 'var(--card, #111827)',
              color: 'inherit',
              textAlign: 'left',
              cursor: 'pointer'
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>
                {coin.name || symbol} ({symbol})
              </div>
              <div style={{ opacity: 0.7, fontSize: 12, marginTop: 5 }}>
                {getAssetNetwork(coin)}
              </div>
              {address && (
                <div style={{ opacity: 0.55, fontSize: 11, marginTop: 5 }}>
                  قرارداد: {shortAddress(address)}
                </div>
              )}
              {canonical && (
                <div style={{ color: '#22c55e', fontSize: 11, marginTop: 5 }}>
                  ارز اصلی
                </div>
              )}
            </div>

            <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
              <div style={{ fontWeight: 700 }}>
                {price > 0 ? `$${formatPrice(price)}` : 'قیمت موجود نیست'}
              </div>
              <div style={{ opacity: 0.65, fontSize: 11, marginTop: 5 }}>
                مشاهده جزئیات ←
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
