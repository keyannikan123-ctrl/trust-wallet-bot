import React, { useEffect, useMemo, useState } from 'react';
import {
  searchMarketAssets,
  fetchCoinMarket,
  sortMarketAssets,
  getNetworkName,
} from '../services/market';
import './market-new.css';
import MarketIntelligence from './MarketIntelligence';
import MarketWalletBalance from './MarketWalletBalance';

function formatPrice(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const number = Number(value);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: number < 1 ? 8 : 2,
  }).format(number);
}

function formatCompact(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatPercent(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const number = Number(value);
  return `${number > 0 ? '+' : ''}${number.toFixed(2)}%`;
}

function changeClass(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '';
  return Number(value) >= 0 ? 'mn-positive' : 'mn-negative';
}

function coinKey(coin) {
  if (!coin) return '';
  if (coin.kind === 'dex' && coin.tokenAddress) {
    return `dex:${String(coin.chainId || '').toLowerCase()}:${coin.tokenAddress.toLowerCase()}`;
  }
  return `coin:${String(coin.coinId || coin.id || '').toLowerCase()}`;
}

function readStored(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function getNetwork(coin) {
  const coinId = String(
    coin?.coinId || coin?.id || ''
  ).toLowerCase().replace(/^cg:/, '').replace(/^coingecko:/, '');

  if (
    coin?.isNative === true &&
    coinId === 'binancecoin'
  ) {
    return 'BNB Smart Chain';
  }

  if (coin?.kind === 'dex' || coin?.tokenAddress) {
    return getNetworkName(coin.chainId || coin.network);
  }

  if (coin?.kind === 'coingecko') return 'دارایی بازار جهانی';

  return coin?.network || coin?.dataSource || 'نامشخص';
}
}

function getSource(coin) {
  if (coin?.kind === 'dex') return 'توکن بازار غیرمتمرکز';
  if (coin?.kind === 'coingecko') return 'CoinGecko';
  return coin?.dataSource || coin?.source || 'منبع نامشخص';
}

function shortAddress(address) {
  if (!address) return '';
  const value = String(address);
  if (value.length < 16) return value;
  return `${value.slice(0, 8)}...${value.slice(-6)}`;
}

function getExplorerUrl(coin) {
  const address = coin?.tokenAddress || coin?.contractAddress;
  if (!address) return '';

  const network = String(coin.chainId || '').toLowerCase();
  const explorers = {
    ethereum: 'https://etherscan.io/token/',
    bsc: 'https://bscscan.com/token/',
    'binance-smart-chain': 'https://bscscan.com/token/',
    polygon: 'https://polygonscan.com/token/',
    arbitrum: 'https://arbiscan.io/token/',
    optimism: 'https://optimistic.etherscan.io/token/',
    base: 'https://basescan.org/token/',
    avalanche: 'https://snowtrace.io/token/',
    solana: 'https://solscan.io/token/',
    fantom: 'https://ftmscan.com/token/',
    tron: 'https://tronscan.org/#/token20/',
  };

  return explorers[network]
    ? explorers[network] + encodeURIComponent(address)
    : '';
}

function rankSearchResults(items, query) {
  const q = String(query || '').trim().toLowerCase();

  const canonicalIds = {
    bnb: 'binancecoin',
    binance: 'binancecoin',
    'binance coin': 'binancecoin',
    btc: 'bitcoin',
    bitcoin: 'bitcoin',
    eth: 'ethereum',
    ethereum: 'ethereum',
  };

  const canonicalId = canonicalIds[q];

  return [...items].sort((a, b) => {
    const aCanonical = Boolean(canonicalId) &&
      a.kind === 'coingecko' &&
      String(a.coinId || '').toLowerCase() === canonicalId;

    const bCanonical = Boolean(canonicalId) &&
      b.kind === 'coingecko' &&
      String(b.coinId || '').toLowerCase() === canonicalId;

    if (aCanonical !== bCanonical) return aCanonical ? -1 : 1;

    const aExact =
      String(a.name || '').toLowerCase() === q ||
      String(a.symbol || '').toLowerCase() === q;

    const bExact =
      String(b.name || '').toLowerCase() === q ||
      String(b.symbol || '').toLowerCase() === q;

    if (aExact !== bExact) return aExact ? -1 : 1;

    const aRank = Number(a.market_cap_rank) || Number.MAX_SAFE_INTEGER;
    const bRank = Number(b.market_cap_rank) || Number.MAX_SAFE_INTEGER;

    if (aRank !== bRank) return aRank - bRank;

    return (Number(b.liquidity) || 0) - (Number(a.liquidity) || 0);
  });
}

export default function MarketWorkspace({
  coins = [],
  loading = false,
  loadingMore = false,
  hasMore = true,
  marketError = '',
  onRefresh,
  onLoadMore,
  favorites = [],
  onToggleFavorite,
  onSetAlert,
  walletAddress = '',
}) {
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [sortBy, setSortBy] = useState('market_cap');
  const [category, setCategory] = useState('all');
  const [resultType, setResultType] = useState('all');
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [details, setDetails] = useState(null);
  const [searching, setSearching] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [history, setHistory] = useState(() =>
    readStored('ce-market-history', []).slice(0, 8)
  );
  const [compareCoins, setCompareCoins] = useState(() =>
    readStored('ce-market-compare', []).slice(0, 3)
  );

  const favoriteIds = Array.isArray(favorites)
    ? favorites.map((item) => String(typeof item === 'object' ? item.id : item))
    : [];  useEffect(() => {
    try {
      localStorage.setItem('ce-market-history', JSON.stringify(history.slice(0, 8)));
    } catch {}
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem('ce-market-compare', JSON.stringify(compareCoins.slice(0, 3)));
    } catch {}
  }, [compareCoins]);

  useEffect(() => {
    const query = search.trim();

    if (!query) {
      setSearchResults([]);
      setSearching(false);
      setSearchError('');
      setResultType('all');
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError('');

      try {
        const result = await searchMarketAssets(query);
        if (active) {
          const unique = new Map();
          (Array.isArray(result) ? result : []).forEach((coin) => {
            const key = coinKey(coin);
            if (key && !unique.has(key)) unique.set(key, coin);
          });

          setSearchResults(rankSearchResults([...unique.values()], query));
        }
      } catch (error) {
        if (active) {
          setSearchResults([]);
          setSearchError('جست‌وجو انجام نشد. اتصال اینترنت یا منبع داده را بررسی کنید.');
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
      .then((result) => {
        if (active) setDetails(result || selectedCoin);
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

  const sourceCoins = search.trim() ? searchResults : coins;

  const visibleCoins = useMemo(() => {
    let result = [...sourceCoins];

    if (search.trim() && resultType === 'ranked') {
      result = result.filter((coin) => coin.kind === 'coingecko');
    } else if (search.trim() && resultType === 'tokens') {
      result = result.filter((coin) => coin.kind === 'dex');
    }

    if (category === 'favorites') {
      result = result.filter((coin) =>
        favoriteIds.includes(String(coin.id))
      );
    } else if (category === 'gainers') {
      result = result.filter((coin) =>
        Number(coin.price_change_percentage_24h) > 0
      );
    } else if (category === 'losers') {
      result = result.filter((coin) =>
        Number(coin.price_change_percentage_24h) < 0
      );
    }

    const sorted = sortMarketAssets(result, sortBy);

    const canonicalIds = {
      bnb: 'binancecoin',
      binance: 'binancecoin',
      'binance coin': 'binancecoin',
      btc: 'bitcoin',
      bitcoin: 'bitcoin',
      eth: 'ethereum',
      ethereum: 'ethereum',
    };

    const canonicalId = canonicalIds[search.trim().toLowerCase()];

    if (search.trim() && canonicalId) {
      return sorted.sort((a, b) => {
        const aCanonical =
          a.kind === 'coingecko' &&
          String(a.coinId || '').toLowerCase() === canonicalId;

        const bCanonical =
          b.kind === 'coingecko' &&
          String(b.coinId || '').toLowerCase() === canonicalId;

        if (aCanonical !== bCanonical) return aCanonical ? -1 : 1;
        return 0;
      });
    }

    return sorted;
  }, [sourceCoins, resultType, category, favorites, sortBy, search]);

  const stats = useMemo(() => {
    const gainers = coins.filter((coin) =>
      Number(coin.price_change_percentage_24h) > 0
    ).length;
    const losers = coins.filter((coin) =>
      Number(coin.price_change_percentage_24h) < 0
    ).length;

    return { total: coins.length, gainers, losers };
  }, [coins]);

  const detailCoin = details || selectedCoin;
  const selectedNetwork = getNetwork(detailCoin);

  function selectCoin(coin) {
    setSelectedCoin(coin);
    const key = coinKey(coin);
    setHistory((old) => [
      coin,
      ...old.filter((item) => coinKey(item) !== key),
    ].slice(0, 8));
  }

  function toggleFavorite(coin) {
    if (coin && typeof onToggleFavorite === 'function') {
      onToggleFavorite(coin.id);
    }
  }

  function isFavorite(coin) {
    return favoriteIds.includes(String(coin?.id));
  }

  function isCompared(coin) {
    return compareCoins.some((item) => coinKey(item) === coinKey(coin));
  }

  function toggleCompare(coin) {
    setCompareCoins((old) => {
      const exists = old.some((item) => coinKey(item) === coinKey(coin));
      if (exists) return old.filter((item) => coinKey(item) !== coinKey(coin));
      if (old.length >= 3) return old;
      return [...old, coin];
    });
  }

  function clearCompare() {
    setCompareCoins([]);
  }

  function clearSearch() {
    setSearch('');
    setSearchResults([]);
    setSearchError('');
    setResultType('all');
  }

  return (
    <section className="mn-market" dir="rtl">
      <div className="mn-hero">
        <h2>ORBITRA | بازار هوشمند ارزهای دیجیتال</h2>
        <p>
          قیمت‌ها، ارزش بازار، حجم معاملات، دارایی‌های جهانی و توکن‌های شبکه‌های بلاک‌چین را بررسی کن.
          اطلاعات فقط از منابع عمومی دریافت می‌شود.
        </p>
      </div>

      <div className="mn-stats">
        <div className="mn-stat">
          <span>دارایی‌های بارگذاری‌شده</span>
          <strong>{stats.total}</strong>
        </div>
        <div className="mn-stat">
          <span>ارزهای صعودی</span>
          <strong className="mn-positive">{stats.gainers}</strong>
        </div>
        <div className="mn-stat">
          <span>ارزهای نزولی</span>
          <strong className="mn-negative">{stats.losers}</strong>
        </div>
      </div>

      <div className="mn-toolbar">
        <input
          className="mn-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="نام، نماد یا آدرس قرارداد را جست‌وجو کن..."
          aria-label="جست‌وجوی ارز"
        />

        {search && (
          <button type="button" className="mn-button secondary" onClick={clearSearch}>
            پاک‌کردن
          </button>
        )}

        <select
          className="mn-select"
          value={sortBy}
          onChange={(event) => setSortBy(event.target.value)}
          aria-label="مرتب‌سازی"
        >
          <option value="market_cap">بیشترین ارزش بازار</option>
          <option value="price">بیشترین قیمت</option>
          <option value="change">بیشترین تغییرات</option>
          <option value="volume">بیشترین حجم معاملات</option>
          <option value="name">ترتیب نام</option>
        </select>
      </div>

      {search.trim() && (
        <div className="mn-chips">
          <button
            type="button"
            className={`mn-chip ${resultType === 'all' ? 'active' : ''}`}
            onClick={() => setResultType('all')}
          >
            همه نتایج
          </button>
          <button
            type="button"
            className={`mn-chip ${resultType === 'ranked' ? 'active' : ''}`}
            onClick={() => setResultType('ranked')}
          >
            ارزهای بازار جهانی
          </button>
          <button
            type="button"
            className={`mn-chip ${resultType === 'tokens' ? 'active' : ''}`}
            onClick={() => setResultType('tokens')}
          >
            توکن‌های هم‌نماد
          </button>
        </div>
      )}

      <div className="mn-chips">
        <button type="button" className={`mn-chip ${category === 'all' ? 'active' : ''}`} onClick={() => setCategory('all')}>
          همه ارزها
        </button>
        <button type="button" className={`mn-chip ${category === 'favorites' ? 'active' : ''}`} onClick={() => setCategory('favorites')}>
          علاقه‌مندی‌ها
        </button>
        <button type="button" className={`mn-chip ${category === 'gainers' ? 'active' : ''}`} onClick={() => setCategory('gainers')}>
          صعودی‌ها
        </button>
        <button type="button" className={`mn-chip ${category === 'losers' ? 'active' : ''}`} onClick={() => setCategory('losers')}>
          نزولی‌ها
        </button>
      </div>

      <div className="mn-actions">
        <button
          type="button"
          className="mn-button secondary"
          onClick={() => onRefresh && onRefresh()}
          disabled={loading}
        >
          {loading ? 'در حال دریافت...' : 'تازه‌سازی بازار'}
        </button>
      </div>

      {loading && coins.length === 0 && (
        <div className="mn-message">در حال دریافت اطلاعات بازار...</div>
      )}

      {marketError && (
        <div className="mn-message mn-error">
          {marketError}
          <p>اگر اطلاعات قبلی نمایش داده می‌شود، ممکن است تازه نباشد.</p>
        </div>
      )}

      {searchError && <div className="mn-message mn-error">{searchError}</div>}
      {searching && <div className="mn-message">در حال جست‌وجوی منابع بازار...</div>}

      {!searching && !loading && visibleCoins.length === 0 && (
        <div className="mn-message">
          هیچ دارایی مطابق جست‌وجو یا دسته انتخاب‌شده پیدا نشد.
        </div>
      )}

      {visibleCoins.length > 0 && (
        <div className="mn-table-wrap">
          <table className="mn-table">
            <thead>
              <tr>
                <th>ارز / شبکه</th>
                <th>قیمت</th>
                <th>تغییر ۲۴ ساعته</th>
                <th>ارزش بازار</th>
                <th>حجم معاملات</th>
                <th>مقایسه</th>
                <th>علاقه‌مندی</th>
              </tr>
            </thead>
            <tbody>
              {visibleCoins.map((coin) => {
                const address = coin.tokenAddress || coin.contractAddress;
                const explorer = getExplorerUrl(coin);

                return (
                  <tr
                    key={coinKey(coin)}
                    onClick={() => selectCoin(coin)}
                    className={selectedCoin && coinKey(selectedCoin) === coinKey(coin) ? 'selected' : ''}
                  >
                    <td>
                      <div className="mn-asset">
                        {coin.image ? (
                          <img
                            src={coin.image}
                            alt=""
                            loading="lazy"
                            onError={(event) => { event.currentTarget.style.display = 'none'; }}
                          />
                        ) : <span>◈</span>}

                        <div className="mn-asset-name">
                          <strong>{coin.name}</strong>
                          <small>{String(coin.symbol || '').toUpperCase()}</small>
                          <small>{getNetwork(coin)}</small>
                          {coin.kind === 'dex' && (
                            <small className="mn-muted">
                              توکن هم‌نماد · {shortAddress(address)}
                              {explorer && (
                                <>
                                  {' · '}
                                  <a
                                    href={explorer}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    مرورگر قرارداد
                                  </a>
                                </>
                              )}
                            </small>
                          )}
                          <small className="mn-muted">{getSource(coin)}</small>
                        </div>
                      </div>
                    </td>

                    <td>{formatPrice(coin.current_price)}</td>
                    <td className={changeClass(coin.price_change_percentage_24h)}>
                      {formatPercent(coin.price_change_percentage_24h)}
                    </td>
                    <td>{formatCompact(coin.market_cap)}</td>
                    <td>{formatCompact(coin.total_volume)}</td>

                    <td>
                      <button
                        type="button"
                        className={`mn-compare-button ${isCompared(coin) ? 'active' : ''}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleCompare(coin);
                        }}
                      >
                        {isCompared(coin) ? 'انتخاب شد' : compareCoins.length >= 3 ? 'حداکثر ۳' : 'مقایسه'}
                      </button>
                    </td>

                    <td>
                      <button
                        type="button"
                        className={`mn-star ${isFavorite(coin) ? 'active' : ''}`}
                        aria-label="علاقه‌مندی"
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleFavorite(coin);
                        }}
                      >
                        {isFavorite(coin) ? '★' : '☆'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}                        {isFavorite(coin) ? '★' : '☆'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!search.trim() && category !== 'favorites' && hasMore && (
        <div className="mn-actions">
          <button
            type="button"
            className="mn-button"
            onClick={() => onLoadMore && onLoadMore()}
            disabled={loadingMore || loading}
          >
            {loadingMore ? 'در حال بارگذاری...' : 'بارگذاری ارزهای بیشتر'}
          </button>
        </div>
      )}

      <div className="mn-history">
        <div className="mn-section-head">
          <h3>آخرین بازدیدها</h3>
          <span>{history.length} ارز</span>
        </div>

        {history.length === 0 ? (
          <p className="mn-muted">با انتخاب یک ارز، تاریخچه بازدید در این بخش ثبت می‌شود.</p>
        ) : (
          <div className="mn-history-list">
            {history.map((coin) => (
              <button
                type="button"
                key={coinKey(coin)}
                className="mn-history-item"
                onClick={() => selectCoin(coin)}
              >
                <strong>{coin.name}</strong>
                <span>{String(coin.symbol || '').toUpperCase()}</span>
                <small>{formatPrice(coin.current_price)}</small>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mn-compare">
        <div className="mn-section-head">
          <h3>مقایسه ارزها</h3>
          <span>{compareCoins.length} از ۳</span>
        </div>
        <p className="mn-muted">حداکثر سه دارایی را از جدول انتخاب کن. هر توکن با شبکه و هویت مستقل خود مقایسه می‌شود.</p>

        {compareCoins.length > 0 && (
          <>
            <div className="mn-table-wrap">
              <table className="mn-table mn-compare-table">
                <thead>
                  <tr>
                    <th>مشخصات</th>
                    {compareCoins.map((coin) => (
                      <th key={coinKey(coin)}>{coin.symbol}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>نام</td>
                    {compareCoins.map((coin) => <td key={coinKey(coin)}>{coin.name}</td>)}
                  </tr>
                  <tr>
                    <td>شبکه / نوع</td>
                    {compareCoins.map((coin) => <td key={coinKey(coin)}>{getNetwork(coin)}</td>)}
                  </tr>
                  <tr>
                    <td>قیمت</td>
                    {compareCoins.map((coin) => <td key={coinKey(coin)}>{formatPrice(coin.current_price)}</td>)}
                  </tr>
                  <tr>
                    <td>تغییر ۲۴ ساعته</td>
                    {compareCoins.map((coin) => (
                      <td key={coinKey(coin)} className={changeClass(coin.price_change_percentage_24h)}>
                        {formatPercent(coin.price_change_percentage_24h)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td>ارزش بازار</td>
                    {compareCoins.map((coin) => <td key={coinKey(coin)}>{formatCompact(coin.market_cap)}</td>)}
                  </tr>
                  <tr>
                    <td>حجم معاملات</td>
                    {compareCoins.map((coin) => <td key={coinKey(coin)}>{formatCompact(coin.total_volume)}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mn-actions">
              <button type="button" className="mn-button secondary" onClick={clearCompare}>
                پاک‌کردن مقایسه
              </button>
            </div>
          </>
        )}
      </div>

      {selectedCoin && (
        <div className="mn-detail">
          <div className="mn-detail-head">
            {detailCoin?.image && <img src={detailCoin.image} alt="" />}
            <div>
              <h3>{detailCoin?.name || selectedCoin.name} ({String(detailCoin?.symbol || selectedCoin.symbol).toUpperCase()})</h3>
              <p>{selectedNetwork} · {getSource(detailCoin)}</p>
            </div>
          </div>

          {detailLoading ? (
            <div className="mn-message">در حال دریافت جزئیات دارایی...</div>
          ) : (
            <>
              <div className="mn-detail-grid">
                <div className="mn-detail-item">
                  <span>قیمت فعلی</span>
                  <strong>{formatPrice(detailCoin?.current_price)}</strong>
                </div>
                <div className="mn-detail-item">
                  <span>ارزش بازار</span>
                  <strong>{formatPrice(detailCoin?.market_cap)}</strong>
                </div>
                <div className="mn-detail-item">
                  <span>حجم معاملات ۲۴ ساعته</span>
                  <strong>{formatPrice(detailCoin?.total_volume)}</strong>
                </div>
                <div className="mn-detail-item">
                  <span>تغییرات ۲۴ ساعته</span>
                  <strong className={changeClass(detailCoin?.price_change_percentage_24h)}>
                    {formatPercent(detailCoin?.price_change_percentage_24h)}
                  </strong>
                </div>
                <div className="mn-detail-item">
                  <span>بالاترین قیمت ۲۴ ساعت</span>
                  <strong>{formatPrice(detailCoin?.high_24h)}</strong>
                </div>
                <div className="mn-detail-item">
                  <span>پایین‌ترین قیمت ۲۴ ساعت</span>
                  <strong>{formatPrice(detailCoin?.low_24h)}</strong>
                </div>
                <div className="mn-detail-item">
                  <span>عرضه در گردش</span>
                  <strong>{formatCompact(detailCoin?.circulating_supply)}</strong>
                </div>
                <div className="mn-detail-item">
                  <span>حداکثر عرضه</span>
                  <strong>{formatCompact(detailCoin?.max_supply)}</strong>
                </div>
              </div>

              {(detailCoin?.tokenAddress || detailCoin?.contractAddress) && (
                <div className="mn-detail-item">
                  <span>آدرس قرارداد</span>
                  <strong dir="ltr">{detailCoin.tokenAddress || detailCoin.contractAddress}</strong>
                </div>
              )}

              {getExplorerUrl(detailCoin) && (
                <p>
                  <a href={getExplorerUrl(detailCoin)} target="_blank" rel="noreferrer">
                    مشاهده قرارداد در مرورگر بلاک‌چین
                  </a>
                </p>
              )}

              <MarketWalletBalance
                coin={detailCoin}
                walletAddress={walletAddress}
              />

              <div className="mn-actions">
                <button type="button" className="mn-button" onClick={() => onSetAlert && onSetAlert(detailCoin)}>
                  ساخت هشدار قیمت
                </button>
                <button type="button" className="mn-button secondary" onClick={() => setSelectedCoin(null)}>
                  بستن جزئیات
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <MarketIntelligence coin={detailCoin || null} />

      <p className="mn-muted">
        اطلاعات بازار ممکن است با تأخیر یا محدودیت منبع نمایش داده شود.
        این ابزار برای بررسی اطلاعات است و توصیه خرید یا فروش نیست.
      </p>
    </section>
  );
}
