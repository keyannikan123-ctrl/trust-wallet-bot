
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
  const id = String(
    asset.coinId ||
    asset.id ||
    asset.apiId ||
    ''
  ).toLowerCase();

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
    asset?.coinId ||
    asset?.id ||
    asset?.pairAddress ||
    asset?.address ||
    ''
  ).toLowerCase();
}

function getAssetNetwork(asset) {
  if (!asset) return 'شبکه نامشخص';

  if (asset.chainId) {
    return getNetworkName(asset.chainId) || asset.chainId;
  }

  if (asset.chain) {
    return getNetworkName(asset.chain) || asset.chain;
  }

  if (asset.kind === 'coingecko') return 'بازار اصلی';
  if (asset.kind === 'coincap') return 'بازار اصلی';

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
                coin?.coinId ||
                coin?.id ||
                coin?.apiId ||
                ''
              ).toLowerCase();

              return id === canonicalId &&
                Number(coin?.current_price) > 0;
            })
          : null;

        const combined = uniqueAssets([
          ...(localCanonical ? [localCanonical] : []),
          ...(Array.isArray(onlineResults) ? onlineResults : [])
        ]);

        combined.sort((a, b) => {
          const aCanonical = isCanonicalAsset(a, symbol) ? 1 : 0;
          const bCanonical = isCanonicalAsset(b, symbol) ? 1 : 0;

          if (aCanonical !== bCanonical) {
            return bCanonical - aCanonical;
          }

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

        if (active) {
          setDetailCoin(data || selectedCoin);
        }
      } catch (error) {
        if (active) {
          setDetailCoin(selectedCoin);
        }
      } finally {
        if (active) setDetailLoading(false);
      }
    }

    loadDetails();

    return () => {
      active = false;
    };
  }, [selectedCoin]);

  if (selectedCoin) {
    return (
      <div style={{ width: '100%' }}>
        <button
          onClick={() => {
            setSelectedCoin(null);
            setDetailCoin(null);
          }}
          style={{
            padding: '10px 16px',
            marginBottom: 14,
            borderRadius: 12,
            border: '1px solid #334155',
            background: '#172033',
            color: '#fff',
            cursor: 'pointer'
          }}
        >
          ← بازگشت به جست‌وجو
        </button>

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
            onToggleFavorite={onToggleFavorite}
            onSetAlert={onSetAlert}
          />
        )}
      </div>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: 850, margin: '0 auto' }}>
      <div
        style={{
          padding: 16,
          borderRadius: 18,
          background: 'var(--card, #111827)',
          border: '1px solid var(--border, #263244)'
        }}
      >
        <h2 style={{ margin: '0 0 8px', fontSize: 21 }}>
          جست‌وجوی ارز دیجیتال
        </h2>

        <p style={{ margin: '0 0 14px', opacity: 0.7, fontSize: 13 }}>
          نام یا نماد ارز مورد نظر را وارد کنید.
        </p>

        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="مثلاً BNB، BTC، ETH یا Bitcoin"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '15px 16px',
            borderRadius: 13,
            border: '1px solid #475569',
            outline: 'none',
            background: '#0b1220',
            color: '#fff',
            fontSize: 16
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
      </div>

      {!search.trim() && (
        <div style={{ padding: 25, textAlign: 'center', opacity: 0.7 }}>
          برای دیدن یک ارز، نام یا نماد آن را جست‌وجو کنید.
        </div>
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

      {results.map((coin, index) => {
        const symbol = normalizeSymbol(coin.symbol);
        const canonical = isCanonicalAsset(coin, search);
        const address = coin.contractAddress || coin.address || coin.pairAddress;
        const price = Number(
          coin.current_price ??
          coin.price ??
          coin.priceUsd ??
          0
        );

        return (
          <button
            key={`${getAssetId(coin)}-${coin.chainId || coin.chain || index}`}
            onClick={() => setSelectedCoin(coin)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: 15,
              marginTop: 10,
              borderRadius: 15,
              border: canonical
                ? '1px solid #16a34a'
                : '1px solid #334155',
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
                {price > 0
                  ? `$${price.toLocaleString('en-US', {
                      maximumFractionDigits: 8
                    })}`
                  : 'قیمت موجود نیست'}
              </div>

              <div style={{ opacity: 0.65, fontSize: 11, marginTop: 5 }}>
                مشاهده جزئیات ←
              </div>
            </div>
          </button>
        );
      })}

      {!search.trim() && (
        <div style={{ marginTop: 18, textAlign: 'center' }}>
          <button
            onClick={onRefresh}
            disabled={loading}
            style={{
              padding: '11px 18px',
              borderRadius: 12,
              border: '1px solid #334155',
              background: '#172033',
              color: '#fff'
            }}
          >
            {loading ? 'در حال بارگذاری...' : 'تازه‌سازی بازار'}
          </button>
        </div>
      )}
    </div>
  );
}
