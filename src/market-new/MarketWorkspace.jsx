// src/market-new/MarketWorkspace.jsx

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchMarketCoins,
  fetchMoreMarketCoins,
  searchMarketAssets,
  fetchCoinMarket,
  sortMarketAssets,
  getNetworkName,
  getExplorerUrl,
} from './market';
import './market-new.css';

function formatPrice(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '—';
  }

  const number = Number(value);

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: number < 1 ? 8 : 2,
  }).format(number);
}

function formatCompact(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '—';
  }

  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatPercent(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '—';
  }

  const number = Number(value);
  return `${number > 0 ? '+' : ''}${number.toFixed(2)}%`;
}

function changeClass(value) {
  return Number(value || 0) >= 0 ? 'mn-positive' : 'mn-negative';
}

function MarketWorkspace({
  favorites,
  onToggleFavorite,
  onSetAlert,
}) {
  const [coins, setCoins] = useState([]);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [sortBy, setSortBy] = useState('market_cap');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searching, setSearching] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [localFavorites, setLocalFavorites] = useState([]);

  const favoriteIds = Array.isArray(favorites)
    ? favorites.map((item) =>
        String(typeof item === 'object' ? item.id : item)
      )
    : localFavorites;

  const isFavorite = useCallback(
    (coin) => favoriteIds.includes(String(coin.id)),
    [favoriteIds]
  );

  const toggleFavorite = useCallback(
    (coin) => {
      if (typeof onToggleFavorite === 'function') {
        onToggleFavorite(coin.id);
        return;
      }

      setLocalFavorites((current) =>
        current.includes(String(coin.id))
          ? current.filter((id) => id !== String(coin.id))
          : [...current, String(coin.id)]
      );
    },
    [onToggleFavorite]
  );

  const loadMarket = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await fetchMarketCoins(1, 100);
      setCoins(result);
      setPage(1);
    } catch (err) {
      console.error(err);
      setError('بارگذاری بازار موفق نشد. اتصال اینترنت را بررسی کنید.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMarket();
  }, [loadMarket]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!search.trim()) {
        fetchMarketCoins(1, 100)
          .then((result) => setCoins(result))
          .catch((err) => console.warn('Market refresh failed:', err));
      }
    }, 60000);

    return () => clearInterval(timer);
  }, [search]);

  useEffect(() => {
    const query = search.trim();

    if (!query) {
      setSearchResults([]);
      setSearching(false);
      return undefined;
    }

    let active = true;

    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const result = await searchMarketAssets(query);

        if (active) {
          setSearchResults(result);
        }
      } catch (err) {
        console.warn('Search failed:', err);

        if (active) {
          setSearchResults([]);
        }
      } finally {
        if (active) {
          setSearching(false);
        }
      }
    }, 450);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    if (!selectedCoin) {
      setDetails(null);
      return undefined;
    }

    let active = true;

    setDetailLoading(true);
    setDetails(null);

    fetchCoinMarket(selectedCoin)
      .then((result) => {
        if (active) setDetails(result);
      })
      .catch((err) => {
        console.warn('Detail loading failed:', err);

        if (active) {
          setDetails(selectedCoin);
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCoin]);

  const sourceCoins = search.trim() ? searchResults : coins;

  const displayedCoins = useMemo(() => {
    let result = [...sourceCoins];

    if (category === 'favorites') {
      result = result.filter((coin) => favoriteIds.includes(String(coin.id)));
    } else if (category === 'gainers') {
      result = result.filter(
        (coin) => Number(coin.price_change_percentage_24h || 0) > 0
      );
    } else if (category === 'losers') {
      result = result.filter(
        (coin) => Number(coin.price_change_percentage_24h || 0) < 0
      );
    }

    return sortMarketAssets(result, sortBy);
  }, [sourceCoins, category, favoriteIds, sortBy]);

  const marketStats = useMemo(() => {
    const total = coins.length;

    const gainers = coins.filter(
      (coin) => Number(coin.price_change_percentage_24h || 0) > 0
    ).length;

    const losers = coins.filter(
      (coin) => Number(coin.price_change_percentage_24h || 0) < 0
    ).length;

    return { total, gainers, losers };
  }, [coins]);

  async function loadMore() {
    if (loadingMore || search.trim()) return;

    setLoadingMore(true);
    setError('');

    try {
      const nextPage = page + 1;
      const result = await fetchMoreMarketCoins(nextPage, 100);

      if (!result.length) {
        setError('دارایی بیشتری پیدا نشد.');
        return;
      }

      setCoins((current) => {
        const known = new Set(current.map((coin) => String(coin.id)));
        const additional = result.filter(
          (coin) => !known.has(String(coin.id))
        );

        return [...current, ...additional];
      });

      setPage(nextPage);
    } catch (err) {
      console.error(err);
      setError('بارگذاری دارایی‌های بیشتر موفق نشد.');
    } finally {
      setLoadingMore(false);
    }
  }

  function selectCoin(coin) {
    setSelectedCoin(coin);
  }

  function closeDetails() {
    setSelectedCoin(null);
    setDetails(null);
  }

  function handleAlert() {
    if (!selectedCoin) return;

    if (typeof onSetAlert === 'function') {
      onSetAlert(selectedCoin);
    } else {
      window.alert('بخش ثبت هشدار قیمت هنوز به برنامه اصلی وصل نشده است.');
    }
  }

  const detailCoin = details || selectedCoin;
  const explorerUrl = detailCoin
    ? getExplorerUrl(
        detailCoin.chainId || detailCoin.network,
        detailCoin.contractAddress
      )
    : '';

  return (
    <section className="mn-market" dir="rtl">
      <div className="mn-hero">
        <h2>بازار جهانی ارزهای دیجیتال</h2>
        <p>
          بررسی قیمت‌ها، ارزش بازار، حجم معاملات و تغییرات ۲۴ ساعته.
          اطلاعات بازار از منابع عمومی دریافت می‌شود.
        </p>
      </div>

      <div className="mn-stats">
        <div className="mn-stat">
          <span>دارایی‌های بارگذاری‌شده</span>
          <strong>{marketStats.total}</strong>
        </div>

        <div className="mn-stat">
          <span>ارزهای صعودی</span>
          <strong className="mn-positive">{marketStats.gainers}</strong>
        </div>

        <div className="mn-stat">
          <span>ارزهای نزولی</span>
          <strong className="mn-negative">{marketStats.losers}</strong>
        </div>
      </div>

      <div className="mn-toolbar">
        <input
          className="mn-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="نام یا نماد ارز را جستجو کنید..."
        />

        <select
          className="mn-select"
          value={sortBy}
          onChange={(event) => setSortBy(event.target.value)}
        >
          <option value="market_cap">بیشترین ارزش بازار</option>
          <option value="price">بیشترین قیمت</option>
          <option value="change">بیشترین تغییرات</option>
          <option value="volume">بیشترین حجم معاملات</option>
          <option value="name">ترتیب نام</option>
        </select>
      </div>

      <div className="mn-chips">
        <button
          type="button"
          className={`mn-chip ${category === 'all' ? 'active' : ''}`}
          onClick={() => setCategory('all')}
        >
          همه ارزها
        </button>

        <button
          type="button"
          className={`mn-chip ${category === 'favorites' ? 'active' : ''}`}
          onClick={() => setCategory('favorites')}
        >
          علاقه‌مندی‌ها
        </button>

        <button
          type="button"
          className={`mn-chip ${category === 'gainers' ? 'active' : ''}`}
          onClick={() => setCategory('gainers')}
        >
          صعودی‌ها
        </button>

        <button
          type="button"
          className={`mn-chip ${category === 'losers' ? 'active' : ''}`}
          onClick={() => setCategory('losers')}
        >
          نزولی‌ها
        </button>
      </div>

      <div className="mn-actions">
        <button
          type="button"
          className="mn-button secondary"
          onClick={loadMarket}
          disabled={loading}
        >
          {loading ? 'در حال دریافت...' : 'تازه‌سازی بازار'}
        </button>
      </div>

      {loading && coins.length === 0 && (
        <div className="mn-message">در حال دریافت اطلاعات بازار...</div>
      )}

      {error && <div className="mn-message mn-error">{error}</div>}

      {searching && (
        <div className="mn-message">در حال جستجوی ارزها...</div>
      )}

      {!loading && !searching && displayedCoins.length === 0 && (
        <div className="mn-message">
          هیچ دارایی مطابق جستجو یا دسته انتخاب‌شده پیدا نشد.
        </div>
      )}

      {displayedCoins.length > 0 && (
        <div className="mn-table-wrap">
          <table className="mn-table">
            <thead>
              <tr>
                <th>ارز</th>
                <th>قیمت</th>
                <th>تغییر ۲۴ ساعته</th>
                <th>ارزش بازار</th>
                <th>حجم معاملات</th>
                <th>علاقه‌مندی</th>
              </tr>
            </thead>

            <tbody>
              {displayedCoins.map((coin) => (
                <tr
                  key={`${coin.id}-${coin.contractAddress || ''}`}
                  onClick={() => selectCoin(coin)}
                >
                  <td>
                    <div className="mn-asset">
                      {coin.image ? (
                        <img
                          src={coin.image}
                          alt=""
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.style.display = 'none';
                          }}
                        />
                      ) : (
                        <span>🪙</span>
                      )}

                      <div className="mn-asset-name">
                        <strong>{coin.name}</strong>
                        <small>{coin.symbol}</small>
                      </div>
                    </div>
                  </td>

                  <td>{formatPrice(coin.current_price)}</td>

                  <td
                    className={changeClass(
                      coin.price_change_percentage_24h
                    )}
                  >
                    {formatPercent(coin.price_change_percentage_24h)}
                  </td>

                  <td>{formatCompact(coin.market_cap)}</td>

                  <td>{formatCompact(coin.total_volume)}</td>

                  <td>
                    <button
                      type="button"
                      className={`mn-star ${
                        isFavorite(coin) ? 'active' : ''
                      }`}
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
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!search.trim() && category !== 'favorites' && (
        <div className="mn-actions">
          <button
            type="button"
            className="mn-button"
            onClick={loadMore}
            disabled={loadingMore || loading}
          >
            {loadingMore ? 'در حال بارگذاری...' : 'بارگذاری ۱۰۰ ارز دیگر'}
          </button>
        </div>
      )}

      {selectedCoin && (
        <div className="mn-detail">
          <div className="mn-detail-head">
            {detailCoin?.image && (
              <img src={detailCoin.image} alt="" />
            )}

            <div>
              <h3>
                {detailCoin?.name || selectedCoin.name}
                {' '}
                ({detailCoin?.symbol || selectedCoin.symbol})
              </h3>

              <p>جزئیات دارایی انتخاب‌شده</p>
            </div>
          </div>

          {detailLoading ? (
            <div className="mn-message">در حال دریافت جزئیات...</div>
          ) : (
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
                <strong
                  className={changeClass(
                    detailCoin?.price_change_percentage_24h
                  )}
                >
                  {formatPercent(
                    detailCoin?.price_change_percentage_24h
                  )}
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

              <div className="mn-detail-item">
                <span>بالاترین قیمت تاریخی</span>
                <strong>{formatPrice(detailCoin?.ath)}</strong>
              </div>

              <div className="mn-detail-item">
                <span>پایین‌ترین قیمت تاریخی</span>
                <strong>{formatPrice(detailCoin?.atl)}</strong>
              </div>

              {detailCoin?.chainId && (
                <div className="mn-detail-item">
                  <span>شبکه</span>
                  <strong>{getNetworkName(detailCoin.chainId)}</strong>
                </div>
              )}

              {detailCoin?.contractAddress && (
                <div className="mn-detail-item">
                  <span>آدرس قرارداد</span>
                  <strong>{detailCoin.contractAddress}</strong>
                </div>
              )}
            </div>
          )}

          {detailCoin?.description && (
            <div className="mn-description">
              {detailCoin.description.slice(0, 900)}
            </div>
          )}

          <div className="mn-actions">
            <button
              type="button"
              className="mn-button"
              onClick={handleAlert}
            >
              هشدار قیمت
            </button>

            <button
              type="button"
              className="mn-button secondary"
              onClick={() => toggleFavorite(selectedCoin)}
            >
              {isFavorite(selectedCoin)
                ? 'حذف از علاقه‌مندی‌ها'
                : 'افزودن به علاقه‌مندی‌ها'}
            </button>

            <button
              type="button"
              className="mn-button secondary"
              onClick={closeDetails}
            >
              بستن جزئیات
            </button>
          </div>

          {explorerUrl && (
            <a
              className="mn-link"
              href={explorerUrl}
              target="_blank"
              rel="noreferrer"
            >
              مشاهده قرارداد در مرورگر بلاک‌چین
            </a>
          )}

          {detailCoin?.homepage && (
            <a
              className="mn-link"
              href={detailCoin.homepage}
              target="_blank"
              rel="noreferrer"
            >
              وب‌سایت رسمی پروژه
            </a>
          )}

          {detailCoin?.pairUrl && (
            <a
              className="mn-link"
              href={detailCoin.pairUrl}
              target="_blank"
              rel="noreferrer"
            >
              مشاهده جفت معاملاتی
            </a>
          )}
        </div>
      )}

      <div className="mn-footer">
        اطلاعات قیمت ممکن است با تأخیر یا محدودیت منبع داده نمایش داده شود.
        این بخش ابزار بررسی بازار است و توصیه خرید یا فروش نیست.
      </div>
    </section>
  );
}

export default MarketWorkspace;
