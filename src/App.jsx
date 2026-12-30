
import React, { useEffect, useMemo, useState } from 'react';
import { useAppKit, useAppKitAccount, useAppKitNetwork } from '@reown/appkit/react';
import { useBalance, useReadContract } from 'wagmi';

import SmartGlobalActions from './SmartGlobalActions';
import MultiWallet from './MultiWallet';
import MarketWorkspace from './market-new/MarketWorkspace';
import { CHAIN_ID, CONTRACTS } from './contracts/addresses';
import { erc20Abi, bankAbi, payAbi } from './contracts/abi';
import { num, usd, tok, field, pct } from './utils/format';

import {
  fetchMarketCoins,
  fetchMoreMarketCoins,
  searchMarketAssets,
  fetchCoinMarket,
  sortMarketAssets,
} from './services/market';

const REFRESH_MS = 30000;

const Panel = ({ title, children }) => (
  <section className="panel">
    <h2>{title}</h2>
    {children}
  </section>
);

const Stat = ({ label, value }) => (
  <div className="stat">
    <small>{label}</small>
    <b>{value ?? '—'}</b>
  </div>
);

const Row = ({ label, value }) => (
  <div className="row">
    <span>{label}</span>
    <b>{value ?? '—'}</b>
  </div>
);

export default function App() {
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();
  const { chainId } = useAppKitNetwork();

  const [activeAddress, setActiveAddress] = useState(() => {
    try {
      return localStorage.getItem('ce-active-wallet') || '';
    } catch {
      return '';
    }
  });

  const selectedAddress = activeAddress || address || '';

  useEffect(() => {
    if (!activeAddress && address) {
      setActiveAddress(address);
    }
  }, [address, activeAddress]);

  useEffect(() => {
    try {
      if (selectedAddress) {
        localStorage.setItem('ce-active-wallet', selectedAddress);
      } else {
        localStorage.removeItem('ce-active-wallet');
      }
    } catch {}
  }, [selectedAddress]);

  const enabled = Boolean(selectedAddress);

  const [tab, setTab] = useState('market');
  const [lang, setLang] = useState('fa');

  const [coins, setCoins] = useState([]);
  const [marketPage, setMarketPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [sortBy, setSortBy] = useState('market_cap');

  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [picked, setPicked] = useState(null);

  const [loading, setLoading] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [lastMarketUpdate, setLastMarketUpdate] = useState('');

  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ce-favorites') || '[]');
    } catch {
      return [];
    }
  });

  const [alerts, setAlerts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ce-alerts') || '[]');
    } catch {
      return [];
    }
  });

  const [triggeredAlerts, setTriggeredAlerts] = useState([]);
  const [alertCoin, setAlertCoin] = useState('bitcoin');
  const [alertPrice, setAlertPrice] = useState('');

  const [modes, setModes] = useState(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem('smartglobal-modes') || '{}'
      );

      const valid = (key) =>
        ['OFF', 'MANUAL', 'AUTO'].includes(saved[key])
          ? saved[key]
          : 'OFF';

      return {
        gift: valid('gift'),
        distribute: valid('distribute'),
        pay: valid('pay'),
      };
    } catch {
      return { gift: 'OFF', distribute: 'OFF', pay: 'OFF' };
    }
  });

  const [lastRefresh, setLastRefresh] = useState('');
  const [notice, setNotice] = useState('');

  const fa = lang === 'fa';

  const t = fa
    ? {
        title: 'کاوشگر ارز دیجیتال',
        subtitle: 'قیمت ارزها، بررسی بازار و کیف پول',
        market: 'بازار',
        favorites: 'علاقه‌مندی‌ها',
        wallet: 'کیف پول',
        smart: 'SmartGlobal',
        search: 'جستجوی نام، نماد یا آدرس قرارداد ارز...',
        refresh: 'تازه‌سازی',
        price: 'قیمت',
        change: 'تغییر ۲۴ ساعته',
        cap: 'ارزش بازار',
        alerts: 'هشدار قیمت',
        premium: 'امکانات ویژه',
        assistant: 'دستیار هوشمند',
        target: 'قیمت هدف به دالر',
        add: 'افزودن',
        connect: 'اتصال کیف پول',
        account: 'اطلاعات حساب',
        gift: 'اطلاعات Gift',
        pay: 'اطلاعات Pay Reward',
        modes: 'حالت‌های SmartGlobal',
        safe: 'این برنامه اطلاعات را می‌خواند و هیچ تراکنشی را خودکار ارسال نمی‌کند.',
        loading: 'در حال دریافت اطلاعات...',
        noResults: 'نتیجه‌ای پیدا نشد.',
        network: 'شبکه',
        address: 'آدرس کیف پول',
        close: 'بستن جزئیات',
        liquidity: 'نقدینگی',
        update: 'آخرین به‌روزرسانی',
        alertNote: 'هشدارها در داخل برنامه بررسی می‌شوند؛ اعلان بیرونی در این نسخه فعال نیست.',
      }
    : {
        title: 'Crypto Explorer',
        subtitle: 'Prices, market research and wallet',
        market: 'Market',
        favorites: 'Favorites',
        wallet: 'Wallet',
        smart: 'SmartGlobal',
        search: 'Search by name, symbol or contract address...',
        refresh: 'Refresh',
        price: 'Price',
        change: '24h change',
        cap: 'Market cap',
        alerts: 'Price alerts',
        premium: 'Premium features',
        assistant: 'AI Assistant',
        target: 'Target price USD',
        add: 'Add',
        connect: 'Connect wallet',
        account: 'Account information',
        gift: 'Gift information',
        pay: 'Pay Reward information',
        modes: 'SmartGlobal modes',
        safe: 'This app reads information and does not automatically send transactions.',
        loading: 'Loading information...',
        noResults: 'No results found.',
        network: 'Network',
        address: 'Wallet address',
        close: 'Close details',
        liquidity: 'Liquidity',
        update: 'Last update',
        alertNote: 'Alerts are checked inside the app; external notifications are not enabled in this version.',
      };

  const bnb = useBalance({
    address: selectedAddress,
    chainId: CHAIN_ID,
    query: { enabled, refetchInterval: REFRESH_MS },
  });

  const usdt = useReadContract({
    address: CONTRACTS.USDT,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: selectedAddress ? [selectedAddress] : undefined,
    chainId: CHAIN_ID,
    query: { enabled, refetchInterval: REFRESH_MS },
  });

  const sgt = useReadContract({
    address: CONTRACTS.SGT,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: selectedAddress ? [selectedAddress] : undefined,
    chainId: CHAIN_ID,
    query: { enabled, refetchInterval: REFRESH_MS },
  });

  const readOptions = {
    refetchInterval: REFRESH_MS,
    retry: 1,
  };

  const round = useReadContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: '_currentGiftRound',
    chainId: CHAIN_ID,
    query: readOptions,
  });

  const size = useReadContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: 'giftListSize',
    chainId: CHAIN_ID,
    query: readOptions,
  });

  const global = useReadContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: 'globalTokenBalance',
    chainId: CHAIN_ID,
    query: readOptions,
  });

  const bankUSD = useReadContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: 'usdtBalance',
    chainId: CHAIN_ID,
    query: readOptions,
  });

  const owner = useReadContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: 'ownerInfo',
    account: selectedAddress,
    args: selectedAddress ? [selectedAddress] : undefined,
    chainId: CHAIN_ID,
    query: { ...readOptions, enabled },
  });

  const accountId = field(owner.data, 'ID', 0);

  const gift = useReadContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: 'ownerBankInfo',
    args: accountId !== undefined ? [accountId] : undefined,
    account: selectedAddress,
    chainId: CHAIN_ID,
    query: {
      ...readOptions,
      enabled: enabled && accountId !== undefined && BigInt(accountId) > 0n,
    },
  });

  const status = useReadContract({
    address: CONTRACTS.PAY,
    abi: payAbi,
    functionName: 'ownerStatus',
    args: selectedAddress ? [selectedAddress] : undefined,
    chainId: CHAIN_ID,
    query: { ...readOptions, enabled },
  });

  const points = useReadContract({
    address: CONTRACTS.PAY,
    abi: payAbi,
    functionName: 'ownerAllPoint',
    args: selectedAddress ? [selectedAddress] : undefined,
    chainId: CHAIN_ID,
    query: { ...readOptions, enabled },
  });

  const hours = useReadContract({
    address: CONTRACTS.PAY,
    abi: payAbi,
    functionName: 'lastRewardTimePassed',
    args: selectedAddress ? [selectedAddress] : undefined,
    chainId: CHAIN_ID,
    query: { ...readOptions, enabled },
  });

  const payUSD = useReadContract({
    address: CONTRACTS.PAY,
    abi: payAbi,
    functionName: 'justContractBalance',
    chainId: CHAIN_ID,
    query: readOptions,
  });

  const proposal = useReadContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: 'currentProposalStatus',
    chainId: CHAIN_ID,
    query: readOptions,
  });

  async function loadMarket(resetPages = true) {
    setLoading(true);
    setMarketError('');

    try {
      const data = await fetchMarketCoins();

      if (resetPages) {
        setCoins(data);
        setMarketPage(1);
        setHasMore(true);
      } else {
        setCoins((old) => {
          const refreshedIds = new Set(data.map((coin) => coin.id));
          const olderPages = old.filter(
            (coin) => !refreshedIds.has(coin.id)
          );

          return [...data, ...olderPages];
        });
      }

      setLastMarketUpdate(new Date().toLocaleTimeString());
    } catch (error) {
      setMarketError(
        'دریافت اطلاعات بازار ناموفق شد: ' +
          (error?.message || 'خطای شبکه')
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadMoreMarket() {
    if (loadingMore || !hasMore || search.trim()) return;

    setLoadingMore(true);
    setMarketError('');

    try {
      const nextPage = marketPage + 1;
      const data = await fetchMoreMarketCoins(nextPage);

      if (!Array.isArray(data) || data.length === 0) {
        setHasMore(false);
        return;
      }

      setCoins((old) => {
        const existing = new Set(old.map((coin) => coin.id));
        const newCoins = data.filter(
          (coin) => !existing.has(coin.id)
        );

        return [...old, ...newCoins];
      });

      setMarketPage(nextPage);

      if (data.length < 100) {
        setHasMore(false);
      }
    } catch (error) {
      setMarketError(
        'دریافت ارزهای بیشتر ناموفق شد: ' +
          (error?.message || 'خطای شبکه')
      );
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    loadMarket();

    const timer = setInterval(
      () => loadMarket(false),
      REFRESH_MS
    );

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setSearch('');
        setSearchResults([]);
        setSearchError('');
        setPicked(null);
        loadMarket(false);
      }
    };

    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    const query = search.trim();
    let active = true;

    if (!query) {
      setSearchResults([]);
      setSearchError('');
      setSearchLoading(false);

      return () => {
        active = false;
      };
    }

    setSearchLoading(true);
    setSearchError('');

    const timer = setTimeout(async () => {
      try {
        const results = await searchMarketAssets(query);
        if (active) setSearchResults(results);
      } catch (error) {
        if (active) {
          setSearchResults([]);
          setSearchError(
            'جستجو ناموفق شد: ' + (error?.message || 'خطای شبکه')
          );
        }
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 450);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    localStorage.setItem('ce-favorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('ce-alerts', JSON.stringify(alerts));
  }, [alerts]);

  useEffect(() => {
    localStorage.setItem('smartglobal-modes', JSON.stringify(modes));
  }, [modes]);

  useEffect(() => {
    if (!coins.length || !alerts.length) return;

    const newlyTriggered = alerts.filter((alert) => {
      const coin = coins.find((item) => item.id === alert.coin);
      if (!coin) return false;

      const currentPrice = Number(coin.current_price);
const targetPrice = Number(alert.price);

const crossed =
  alert.direction === 'below'
    ? currentPrice <= targetPrice
    : currentPrice >= targetPrice;

      return crossed && !triggeredAlerts.includes(alert.id);
    });

    if (newlyTriggered.length) {
      setTriggeredAlerts((old) => [
        ...old,
        ...newlyTriggered.map((item) => item.id),
      ]);
    }
  }, [coins, alerts, triggeredAlerts]);

  const shown = useMemo(() => {
    let items;

    if (search.trim()) {
      items = searchResults;
    } else if (tab === 'favorites') {
      items = coins.filter((coin) => favorites.includes(coin.id));
    } else {
      items = coins;
    }

    return sortMarketAssets(items, sortBy);
  }, [coins, favorites, search, searchResults, tab, sortBy]);

  async function selectAsset(asset) {
    try {
      setPicked(null);

      const details = await fetchCoinMarket(asset);

      if (details) {
        setPicked(details);
        setSearch('');
        setSearchResults([]);
        setSearchError('');
      }
    } catch (error) {
      setSearchError(
        'دریافت جزئیات ارز ناموفق شد: ' +
          (error?.message || 'خطا')
      );
    }
  }

  function changeMode(key, value) {
    setModes((old) => ({ ...old, [key]: value }));
  }

  async function refreshAll() {
    await loadMarket(true);

    const queries = [
      round, size, global, bankUSD, owner, gift,
      status, points, hours, payUSD, proposal,
      bnb, usdt, sgt,
    ];

    await Promise.allSettled(
      queries.map((item) => item.refetch?.())
    );

    setLastRefresh(new Date().toLocaleString());
    setNotice('به‌روزرسانی انجام شد.');
  }

  const ownerError =
    owner.error?.shortMessage ||
    owner.error?.cause?.shortMessage ||
    owner.error?.message ||
    'خطایی گزارش نشده است';

  const ownerDataText = owner.data
    ? JSON.stringify(
        owner.data,
        (_, value) =>
          typeof value === 'bigint' ? value.toString() : value,
        2
      )
    : 'داده‌ای دریافت نشده است';

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <h1>🌐 کاوشگر ارز دیجیتال</h1>
          <p>قیمت ارزها، بررسی بازار و کیف پول · BNB Smart Chain</p>
        </div>

        <button onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')}>
          {lang === 'fa' ? 'English' : 'فارسی'}
        </button>
      </header>

      <nav className="tabs">
        {[
          ['market', t.market],
          ['favorites', t.favorites],
          ['wallet', t.wallet],
          ['smart', t.smart],
          ['alerts', t.alerts],
          ['premium', t.premium],
          ['assistant', t.assistant],
        ].map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? 'active' : ''}
            onClick={() => {
              setTab(key);
              setSearch('');
              setSearchResults([]);
              setPicked(null);
              setSearchError('');
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      
      <section className="market-ticker">
        <strong>قیمت زنده</strong>
        {[
          { id: 'bitcoin', symbol: 'BTC' },
          { id: 'ethereum', symbol: 'ETH' },
          { id: 'tether', symbol: 'USDT' },
          { id: 'binancecoin', symbol: 'BNB' },
          { id: 'solana', symbol: 'SOL' },
        ].map((asset) => {
          const coin = coins.find(
            (item) =>
              String(item.coinId || item.id || '').toLowerCase() === asset.id
          );

          if (!coin) return null;

          return (
            <span className="ticker-item" key={asset.id}>
              <b>{asset.symbol}</b>
              <span>
                ${Number(coin.current_price || 0).toLocaleString('en-US', {
                  maximumSignificantDigits: 7,
                })}
              </span>
              <small
                className={
                  Number(coin.price_change_percentage_24h) >= 0
                    ? 'positive'
                    : 'negative'
                }
              >
                {coin.price_change_percentage_24h == null
                  ? '—'
                  : `${Number(coin.price_change_percentage_24h).toFixed(2)}%`}
              </small>
            </span>
          );
        })}
      </section>


      <section className="ad-slot">
        <div>
          <strong>فضای تبلیغاتی</strong>
          <p>برای همکاری تجاری و معرفی خدمات معتبر</p>
        </div>
        <span>تبلیغ واقعی هنوز وصل نشده است</span>
      </section>

      {tab === 'market-old' && (
        <Panel title={t.market}>
          <div className="search-row">
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPicked(null);
              }}
              placeholder={t.search}
            />

            <button onClick={() => loadMarket(true)}>
              {t.refresh}
            </button>

            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              aria-label="مرتب‌سازی بازار"
            >
              <option value="market_cap">مرتب‌سازی: ارزش بازار</option>
              <option value="price">مرتب‌سازی: قیمت</option>
              <option value="change">مرتب‌سازی: تغییر ۲۴ ساعته</option>
              <option value="volume">مرتب‌سازی: حجم معاملات</option>
              <option value="liquidity">مرتب‌سازی: نقدینگی</option>
            </select>
          </div>

          {searchLoading && (
            <p className="muted">در حال جستجو...</p>
          )}

          {searchError && (
            <p className="notice">{searchError}</p>
          )}

          {picked && (
            <div className="detail panel">
              <h3>{picked.name || picked.symbol}</h3>

              <p>
                نماد: {picked.symbol?.toUpperCase() || '—'} |
                منبع اطلاعات: {picked.dataSource || picked.source || '—'}
              </p>

              <div className="stats">
                {[
                  ['قیمت فعلی', picked.current_price, true],
                  ['بالاترین قیمت ۲۴ ساعت', picked.high_24h, true],
                  ['پایین‌ترین قیمت ۲۴ ساعت', picked.low_24h, true],
                  ['ارزش بازار', picked.market_cap, true],
                  ['حجم معاملات ۲۴ ساعت', picked.total_volume, true],
                  ['ارزش رقیق‌شده', picked.fully_diluted_valuation, true],
                  ['عرضه در گردش', picked.circulating_supply, false],
                  ['عرضه کل', picked.total_supply, false],
                  ['حداکثر عرضه', picked.max_supply, false],
                  ['بالاترین قیمت تاریخی', picked.ath, true],
                  ['پایین‌ترین قیمت تاریخی', picked.atl, true],
                  ['نقدینگی', picked.liquidity, true],
                ].map(([label, value, isPrice]) => (
                  <div className="stat" key={label}>
                    <small>{label}</small>
                    <b>
                      {value == null
                        ? '—'
                        : isPrice
                          ? `$${Number(value).toLocaleString('en-US', {
                              maximumSignificantDigits: 8,
                            })}`
                          : Number(value).toLocaleString('en-US', {
                              maximumSignificantDigits: 8,
                            })}
                    </b>
                  </div>
                ))}

                <div className="stat">
                  <small>تغییر قیمت ۲۴ ساعته</small>
                  <b>
                    {picked.price_change_percentage_24h == null
                      ? '—'
                      : `${Number(picked.price_change_percentage_24h).toFixed(2)}%`}
                  </b>
                </div>

                <div className="stat">
                  <small>رتبه بازار</small>
                  <b>{picked.market_cap_rank ?? '—'}</b>
                </div>

                <div className="stat">
                  <small>شبکه</small>
                  <b>{picked.network || '—'}</b>
                </div>
              </div>

              {picked.tokenAddress && (
                <p>آدرس قرارداد: {picked.tokenAddress}</p>
              )}

              {picked.explorerUrl && (
                <p>
                  <a href={picked.explorerUrl} target="_blank" rel="noreferrer">
                    مشاهده در کاوشگر بلاک‌چین
                  </a>
                </p>
              )}

              {picked.dexUrl && (
                <p>
                  <a href={picked.dexUrl} target="_blank" rel="noreferrer">
                    مشاهده جفت معاملاتی
                  </a>
                </p>
              )}

              {picked.homepage && (
                <p>
                  <a href={picked.homepage} target="_blank" rel="noreferrer">
                    وب‌سایت رسمی
                  </a>
                </p>
              )}

              <p className="muted">
                اطلاعات موجود بر اساس داده‌های منبع نمایش داده می‌شود و توصیه خرید یا فروش نیست.
              </p>

              <button onClick={() => setPicked(null)}>
                بستن جزئیات
              </button>
            </div>
          )}

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Coin / Token</th>
                  <th>قیمت</th>
                  <th>تغییر ۲۴ ساعته</th>
                  <th>ارزش بازار</th>
                  <th>★</th>
                </tr>
              </thead>

              <tbody>
                {shown.map((coin, index) => (
                  <tr key={coin.id}>
                    <td>{index + 1}</td>

                    <td>
                      <button
                        className="coin-name"
                        onClick={() => selectAsset(coin)}
                      >
                        {coin.name} ({coin.symbol?.toUpperCase()})
                      </button>
                    </td>

                    <td>
                      ${Number(coin.current_price || 0).toLocaleString('en-US', {
                        maximumSignificantDigits: 8,
                      })}
                    </td>

                    <td>
                      {coin.price_change_percentage_24h == null
                        ? '—'
                        : `${Number(coin.price_change_percentage_24h).toFixed(2)}%`}
                    </td>

                    <td>
                      {coin.market_cap == null
                        ? '—'
                        : `$${Number(coin.market_cap).toLocaleString()}`}
                    </td>

                    <td>
                      <button
                        onClick={() =>
                          setFavorites((old) =>
                            old.includes(coin.id)
                              ? old.filter((id) => id !== coin.id)
                              : [...old, coin.id]
                          )
                        }
                      >
                        {favorites.includes(coin.id) ? '★' : '☆'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {loading && (
            <p className="muted">{t.loading}</p>
          )}

          {marketError && (
            <p className="notice">{marketError}</p>
          )}

          {!loading && shown.length === 0 && (
            <p className="muted">{t.noResults}</p>
          )}

          {!search.trim() && (
            <div className="load-more">
              <button
                onClick={loadMoreMarket}
                disabled={loadingMore || !hasMore}
              >
                {loadingMore
                  ? 'در حال دریافت...'
                  : hasMore
                    ? 'نمایش ارزهای بیشتر'
                    : 'ارز بیشتری موجود نیست'}
              </button>
            </div>
          )}
        </Panel>
      )}

   {tab === 'market' && (
  <MarketWorkspace
    coins={coins}
    loading={loading}
    loadingMore={loadingMore}
    hasMore={hasMore}
    marketError={marketError}
    walletAddress={selectedAddress}
    onRefresh={() => loadMarket(true)}
    onLoadMore={loadMoreMarket}
    favorites={favorites}
    onToggleFavorite={(id) =>
      setFavorites((old) =>
        old.includes(id)
          ? old.filter((item) => item !== id)
          : [...old, id]
      )
    }
    onSetAlert={(coin) => {
      setAlertCoin(coin.id);
      setTab('alerts');
      setNotice('ارز انتخاب شد؛ قیمت هدف را وارد کنید.');
    }}
  />
)}

      {tab === 'favorites' && (
        <Panel title={t.favorites}>
          {coins
            .filter((coin) => favorites.includes(coin.id))
            .map((coin) => (
              <Row
                key={coin.id}
                label={`${coin.name} (${coin.symbol?.toUpperCase()})`}
                value={`$${Number(coin.current_price || 0).toLocaleString()}`}
              />
            ))}

          {favorites.length === 0 && (
            <p className="muted">
              هنوز ارزی به علاقه‌مندی‌ها اضافه نشده است.
            </p>
          )}
        </Panel>
      )}

      {tab === 'favorites' && (
        <section className="ad-slot">
          <div>
            <strong>تبلیغات ویژه علاقه‌مندی‌ها</strong>
            <p>معرفی خدمات و ابزارهای معتبر ارز دیجیتال</p>
          </div>
          <span>جایگاه تبلیغاتی برای همکاری</span>
        </section>
      )}

      {tab === 'alerts' && (
        <Panel title={t.alerts}>
          <select
            value={alertCoin}
            onChange={(event) => setAlertCoin(event.target.value)}
          >
            <option value="">انتخاب ارز</option>
            {coins.map((coin) => (
              <option key={coin.id} value={coin.id}>
                {coin.name} ({coin.symbol?.toUpperCase()})
              </option>
            ))}
          </select>

          <input
            type="number"
            value={alertPrice}
            onChange={(event) => setAlertPrice(event.target.value)}
            placeholder={t.target}
          />

          <button
            className="primary"
            onClick={() => {
              if (!alertCoin || !alertPrice || Number(alertPrice) <= 0) {
                setNotice('لطفاً ارز و قیمت معتبر انتخاب کنید.');
                return;
              }

              const newAlert = {
                id: Date.now(),
                coin: alertCoin,
                price: Number(alertPrice),
              };

              setAlerts((old) => [...old, newAlert]);
              setAlertPrice('');
              setNotice('هشدار قیمت اضافه شد.');
            }}
          >
            {t.add} هشدار
          </button>

          {alerts.map((alert) => {
            const coin = coins.find((item) => item.id === alert.coin);

            return (
              <Row
                key={alert.id}
                label={`${coin?.name || alert.coin} — هدف $${alert.price}`}
                value={
                  <button
                    onClick={() => {
                      setAlerts((old) =>
                        old.filter((item) => item.id !== alert.id)
                      );

                      setTriggeredAlerts((old) =>
                        old.filter((id) => id !== alert.id)
                      );
                    }}
                  >
                    حذف
                  </button>
                }
              />
            );
          })}

          <p className="muted">{t.alertNote}</p>
        </Panel>
      )}

      {tab === 'premium' && (
        <Panel title={t.premium}>
          <h3>امکانات ویژه کاوشگر ارز دیجیتال</h3>
          <p>امکانات پیشرفته برای بررسی بازار و مدیریت ارزها.</p>

          <ul>
            <li>هشدارهای پیشرفته قیمت</li>
            <li>تحلیل پیشرفته سبد ارزها</li>
            <li>ابزارهای بیشتر بررسی بازار</li>
            <li>نمایش بدون تبلیغات</li>
          </ul>

          <p className="notice">
            این امکانات هنوز فعال نشده‌اند. فعلاً هیچ اشتراک یا پرداختی وجود ندارد و هیچ پولی از کاربران گرفته نمی‌شود.
          </p>
        </Panel>
      )}

      {tab === 'assistant' && (
        <Panel title={t.assistant}>
          <h3>دستیار هوشمند کاوشگر</h3>
          <p>سوالت را درباره ارزهای دیجیتال بنویس.</p>

          <p className="notice">
            این نسخه آزمایشی است و هنوز به هوش مصنوعی واقعی وصل نشده است.
          </p>
        </Panel>
      )}

      {tab === 'wallet' && (
        <Panel title={t.wallet}>
          {!isConnected ? (
            <button
              className="primary"
              onClick={() => open({ view: 'Connect' })}
            >
              {t.connect}
            </button>
          ) : (
            <>
              <Row
                label={t.network}
                value={`${Number(chainId) === CHAIN_ID ? 'BNB Smart Chain' : 'Other'} (${chainId})`}
              />

              <Row label={t.address} value={address} />

              <div className="stats">
                <Stat label="BNB" value={bnb.data ? bnb.data.formatted : '—'} />
                <Stat label="USDT" value={tok(usdt.data)} />
                <Stat label="SGT" value={tok(sgt.data)} />
              </div>
            </>
          )}

          <MultiWallet
            connectedAddress={address}
            activeAddress={selectedAddress}
            onSelect={(nextAddress) => setActiveAddress(nextAddress)}
          />

          <div className="notice">{t.safe}</div>
        </Panel>
      )}

      {tab === 'smart' && (
        <>
          <Panel title={t.smart}>
            <div className="stats">
              <Stat label="Gift Round" value={round.data?.toString()} />
              <Stat label="Gift List Size" value={size.data?.toString()} />
              <Stat label="Global Token Balance" value={tok(global.data)} />
              <Stat label="Bank USDT" value={tok(bankUSD.data)} />
            </div>
          </Panel>

          <Panel title={t.account}>
            {!isConnected ? (
              <button
                className="primary"
                onClick={() => open({ view: 'Connect' })}
              >
                {t.connect}
              </button>
            ) : (
              <>
                <Row label="Account ID" value={accountId?.toString()} />

                <div className="stats">
                  <Stat label="Total Left" value={field(owner.data, 'Total_Left', 1)?.toString()} />
                  <Stat label="Total Right" value={field(owner.data, 'Total_Right', 2)?.toString()} />
                  <Stat label="Current Left" value={field(owner.data, 'Current_Left', 3)?.toString()} />
                  <Stat label="Current Right" value={field(owner.data, 'Current_Right', 4)?.toString()} />
                  <Stat label="Directs" value={field(owner.data, 'Directs_Count', 5)?.toString()} />
                </div>
              </>
            )}
          </Panel>

          <Panel title="بررسی فنی اطلاعات حساب">
            <Row label="Wallet connected" value={isConnected ? 'Yes' : 'No'} />
            <Row label="BNB Smart Chain" value={Number(chainId) === CHAIN_ID ? 'Yes' : 'No'} />
            <Row label="Read enabled" value={enabled ? 'Yes' : 'No'} />
            <Row label="Owner loading" value={owner.isLoading ? 'Yes' : 'No'} />
            <Row label="Owner error" value={owner.isError ? 'Yes' : 'No'} />

            <p className="muted">پیام خطا:</p>
            <pre className="diagnostic">{ownerError}</pre>

            <p className="muted">داده خام برگشتی از قرارداد:</p>
            <pre className="diagnostic">{ownerDataText}</pre>
          </Panel>

          <Panel title={t.gift}>
            <div className="stats">
              <Stat label="Gift received USDT" value={tok(gift.data?.[0])} />
              <Stat label="Days since Gift" value={gift.data?.[1]?.toString()} />
              <Stat label="Free Token" value={pct(gift.data?.[2])} />
              <Stat label="Caller reward USDT" value={tok(gift.data?.[3])} />
              <Stat label="Hours since Caller" value={gift.data?.[4]?.toString()} />
              <Stat label="Hours since buy" value={gift.data?.[5]?.toString()} />

              {[6, 7, 8, 9].map((index) => (
                <Stat
                  key={index}
                  label={`Tier ${index - 5}`}
                  value={pct(gift.data?.[index])}
                />
              ))}
            </div>
          </Panel>

          <SmartGlobalActions
            address={selectedAddress}
            connectedAddress={address}
            isConnected={isConnected}
            chainId={chainId}
            enabled={enabled}
            accountId={accountId}
            ownerData={owner.data}
            giftData={gift.data}
            pointsData={points.data}
            bankBalance={bankUSD.data}
            giftListSize={size.data}
            payStatusData={status.data}
            hoursData={hours.data}
            modes={modes}
          />

          <Panel title={t.pay}>
            <div className="stats">
              <Stat label="Pay status" value={pct(status.data)} />
              <Stat label="Points" value={points.data?.toString()} />
              <Stat label="Hours since Reward" value={hours.data?.toString()} />
              <Stat label="Pay contract balance" value={tok(payUSD.data)} />
            </div>

            <p className="notice">
              ABI و داده‌های قرارداد Pay هنوز مستقل تأیید نشده‌اند؛
              ارقام این بخش را قطعی در نظر نگیرید.
            </p>
          </Panel>

          <Panel title={t.modes}>
            {[
              ['gift', 'Gift'],
              ['distribute', 'Distribute'],
              ['pay', 'Pay Reward'],
            ].map(([key, label]) => (
              <div className="mode" key={key}>
                <b>{label}</b>

                <div className="modes">
                  {['OFF', 'MANUAL', 'AUTO'].map((mode) => (
                    <button
                      key={mode}
                      className={modes[key] === mode ? 'primary' : ''}
                      onClick={() => changeMode(key, mode)}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <p className="notice">
              اطلاعات SmartGlobal هر ۳۰ ثانیه تازه می‌شود.
              حالت AUTO فقط برای تازه‌سازی و بررسی اطلاعات است.
              هیچ تراکنشی خودکار ارسال نمی‌شود.
            </p>

            <Row
              label="Proposal target"
              value={field(proposal.data, 'target', 0)}
            />

            <Row
              label="Proposal type / stage"
              value={`${field(proposal.data, 'pType', 1) ?? '—'} / ${field(proposal.data, 'stage', 4) ?? '—'}`}
            />

            <button className="primary" onClick={refreshAll}>
              {t.refresh}
            </button>

            <p className="muted">
              Last refresh: {lastRefresh || 'Automatic'}
            </p>

            {notice && <p className="notice">{notice}</p>}
          </Panel>

          <p className="notice">{t.safe}</p>
        </>
      )}

            <footer>
        <div>ORBITRA · بازار اطلاعات ارزهای دیجیتال · BNB Smart Chain</div>
        <nav aria-label="لینک‌های قانونی و همکاری">
          <a href="/advertise.html">همکاری تبلیغاتی</a>
          {' · '}
          <a href="/privacy.html">حریم خصوصی</a>
          {' · '}
          <a href="https://github.com/keyannikan123-ctrl/trust-wallet-bot" target="_blank" rel="noopener noreferrer">مخزن پروژه</a>
        </nav>
        <small>اطلاعات بازار برای آگاهی عمومی است و توصیهٔ خرید یا فروش نیست.</small>
      </footer>
    </main>
  );
}
