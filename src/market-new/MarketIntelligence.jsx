import React, { useEffect, useMemo, useState } from 'react';

const PERIODS = [
  { label: '۱ ساعت', key: '1h', days: '1', hours: 1 },
  { label: '۴ ساعت', key: '4h', days: '1', hours: 4 },
  { label: '۱ روز', key: '1d', days: '1' },
  { label: '۱ هفته', key: '1w', days: '7' },
  { label: '۱ ماه', key: '1m', days: '30' },
  { label: '۱ سال', key: '1y', days: '365' },
];

const BSC_RPC = 'https://bsc-dataseed.binance.org/';
const BINANCE_SYMBOLS = {
  bitcoin: 'BTCUSDT',
  ethereum: 'ETHUSDT',
  binancecoin: 'BNBUSDT',
  solana: 'SOLUSDT',
  ripple: 'XRPUSDT',
  tron: 'TRXUSDT',
};
const COINPAPRIKA_IDS = {
  bitcoin: 'btc-bitcoin',
  ethereum: 'eth-ethereum',
  binancecoin: 'bnb-binance-coin',
  solana: 'sol-solana',
  ripple: 'xrp-xrp',
  tron: 'trx-tron',
};
const BINANCE_INTERVALS = {
  '1h': { interval: '1m', limit: 60 },
  '4h': { interval: '5m', limit: 48 },
  '1d': { interval: '15m', limit: 96 },
  '1w': { interval: '1h', limit: 168 },
  '1m': { interval: '4h', limit: 180 },
  '1y': { interval: '1d', limit: 365 },
};

function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: n < 1 ? 8 : 2,
  }).format(n);
}

function shortDate(timestamp) {
  return new Date(timestamp).toLocaleString('fa-AF', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function normalizeNetwork(value) {
  return String(value || '').toLowerCase().replace(/[\s_-]/g, '');
}

function getDexNetwork(coin) {
  const network = normalizeNetwork(coin?.chainId || coin?.network || coin?.chain);
  const map = {
    bsc: 'bsc',
    bnb: 'bsc',
    bnbsmartchain: 'bsc',
    binancesmartchain: 'bsc',
    bnbchain: 'bsc',
    '56': 'bsc',
    ethereum: 'eth',
    eth: 'eth',
    '1': 'eth',
    polygon: 'polygon_pos',
    polygonpos: 'polygon_pos',
    '137': 'polygon_pos',
    arbitrum: 'arbitrum',
    arbitrumone: 'arbitrum',
    '42161': 'arbitrum',
    base: 'base',
    '8453': 'base',
    optimism: 'optimism',
    '10': 'optimism',
  };
  return map[network] || '';
}

function isBscCoin(coin) {
  if (!coin) return false;
  const network = normalizeNetwork(coin.chainId || coin.network || coin.chain);
  const id = String(coin.coinId || coin.id || '').toLowerCase();
  const symbol = String(coin.symbol || '').toLowerCase();
  return ['bsc', 'bnb', 'bnbsmartchain', '56'].includes(network) ||
    id === 'binancecoin' || (symbol === 'bnb' && !network);
}

async function rpcRequest(method, params = []) {
  const response = await fetch(BSC_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!response.ok) throw new Error('BSC RPC unavailable');
  const data = await response.json();
  if (data.error || data.result === undefined) throw new Error('Invalid RPC response');
  return data.result;
}

function PriceChart({ coin }) {
  const [period, setPeriod] = useState('1d');
  const [points, setPoints] = useState([]);
  const [status, setStatus] = useState('idle');
  const [historyLimited, setHistoryLimited] = useState(false);
  const coinName = coin?.name || coin?.symbol || 'ارز انتخاب‌شده';

  const coinId = useMemo(() => {
    if (!coin) return '';
    if (coin.coinId) return String(coin.coinId);
    const source = String(coin.source || '').toLowerCase();
    const kind = String(coin.kind || '').toLowerCase();
    return source.includes('coingecko') || kind === 'coingecko'
      ? String(coin.id || '') : '';
  }, [coin]);

  const dexNetwork = getDexNetwork(coin);
  const tokenAddress = String(coin?.tokenAddress || coin?.contractAddress || '').trim();
  // توکن‌های دارای آدرس قرارداد نیز بررسی می‌شوند؛ لازم نیست kind حتماً dex باشد.
  const isDexChart = Boolean(tokenAddress && dexNetwork);
  const symbolKey = String(coin?.symbol || '').toLowerCase();
  const supported = Boolean(coin && (
    coinId || isDexChart || BINANCE_SYMBOLS[symbolKey]
  ));
  const currentPrice = Number(coin?.current_price);
  const dailyChange = Number(coin?.price_change_percentage_24h);
  const hasDailyChange = Number.isFinite(dailyChange);
  const selectedPeriod = PERIODS.find((item) => item.key === period) || PERIODS[2];

  useEffect(() => {
    let active = true;
    setPoints([]);
    setHistoryLimited(false);

    if (!coin) {
      setStatus('idle');
      return () => { active = false; };
    }
    if (!supported) {
      setStatus('unsupported');
      return () => { active = false; };
    }

    setStatus('loading');

    async function resolveDexPair() {
      // از آدرس جفت موجود استفاده می‌کنیم؛ در غیر آن جفت را از DexScreener پیدا می‌کنیم.
      if (coin?.pairAddress) return String(coin.pairAddress);
      if (!tokenAddress) return '';
      const response = await fetch(
        `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(tokenAddress)}`
      );
      if (!response.ok) throw new Error('DEX pair lookup unavailable');
      const data = await response.json();
      const wanted = tokenAddress.toLowerCase();
      const pairs = (Array.isArray(data?.pairs) ? data.pairs : [])
        .filter((pair) => String(pair?.chainId || '').toLowerCase() === dexNetwork)
        .filter((pair) => {
          const base = String(pair?.baseToken?.address || '').toLowerCase();
          const quote = String(pair?.quoteToken?.address || '').toLowerCase();
          return base === wanted || quote === wanted;
        })
        .sort((a, b) =>
          Number(b?.liquidity?.usd || 0) - Number(a?.liquidity?.usd || 0)
        );
      return String(pairs[0]?.pairAddress || '');
    }

    async function getDexRows(pairAddress) {
      if (!pairAddress) return [];
      const configs = {
        '1h': { timeframe: 'minute', aggregate: 1, limit: 60 },
        '4h': { timeframe: 'minute', aggregate: 1, limit: 240 },
        '1d': { timeframe: 'hour', aggregate: 1, limit: 24 },
        '1w': { timeframe: 'hour', aggregate: 1, limit: 168 },
        '1m': { timeframe: 'hour', aggregate: 4, limit: 180 },
        '1y': { timeframe: 'day', aggregate: 1, limit: 1000 },
      };
      const config = configs[period];
      const url = `https://api.geckoterminal.com/api/v2/networks/${dexNetwork}/pools/${encodeURIComponent(pairAddress)}/ohlcv/${config.timeframe}?aggregate=${config.aggregate}&limit=${config.limit}&currency=usd&token=${encodeURIComponent(tokenAddress)}`;
      const response = await fetch(url, {
        headers: { accept: 'application/json;version=20230302' },
      });
      if (!response.ok) throw new Error('DEX chart unavailable');
      const data = await response.json();
      let rows = Array.isArray(data?.data?.attributes?.ohlcv_list)
        ? data.data.attributes.ohlcv_list.map((v) => [Number(v[0]) * 1000, Number(v[4])])
        : [];
      rows = rows.filter((v) => Number.isFinite(v[0]) && Number.isFinite(v[1]) && v[1] > 0);
      rows.sort((a, b) => a[0] - b[0]);
      if (period === '1y' && rows.length &&
          Math.min(...rows.map((v) => v[0])) > Date.now() - 350 * 86400000) {
        if (active) setHistoryLimited(true);
        return [];
      }
      return rows;
    }

    async function getCoinGeckoRows() {
      const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=${selectedPeriod.days}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('CoinGecko chart unavailable');
      const data = await response.json();
      let rows = Array.isArray(data?.prices) ? data.prices : [];
      rows = rows.filter((v) => Array.isArray(v) &&
        Number.isFinite(Number(v[0])) && Number.isFinite(Number(v[1])) && Number(v[1]) > 0
      ).map((v) => [Number(v[0]), Number(v[1])]);
      rows.sort((a, b) => a[0] - b[0]);
      if (selectedPeriod.hours) {
        const cutoff = Date.now() - selectedPeriod.hours * 3600000;
        rows = rows.filter((v) => v[0] >= cutoff);
      }
      return rows;
    }

    async function getBinanceRows() {
      const symbol = BINANCE_SYMBOLS[String(coinId || '').toLowerCase()] || BINANCE_SYMBOLS[symbolKey];
      if (!symbol) return [];
      const config = BINANCE_INTERVALS[period];
      let candles = null;
      for (const host of ['https://api.binance.com', 'https://data-api.binance.vision']) {
        try {
          const response = await fetch(
            `${host}/api/v3/klines?symbol=${symbol}&interval=${config.interval}&limit=${config.limit}`
          );
          if (!response.ok) continue;
          const data = await response.json();
          if (Array.isArray(data)) {
            candles = data;
            break;
          }
        } catch {
          // میزبان جایگزین امتحان می‌شود.
        }
      }
      if (!Array.isArray(candles)) throw new Error('Binance chart unavailable');
      let rows = candles.map((v) => [Number(v[0]), Number(v[4])]);
      rows = rows.filter((v) => Number.isFinite(v[0]) && Number.isFinite(v[1]) && v[1] > 0);
      rows.sort((a, b) => a[0] - b[0]);
      if (selectedPeriod.hours) {
        const cutoff = Date.now() - selectedPeriod.hours * 3600000;
        rows = rows.filter((v) => v[0] >= cutoff);
      }
      return rows;
    }

    async function getCoinPaprikaRows() {
      const canonicalId = String(coinId || coin?.id || '')
        .toLowerCase()
        .replace(/^(cg:|coingecko:)/, '');
      const paprikaId = COINPAPRIKA_IDS[canonicalId] || COINPAPRIKA_IDS[symbolKey];
      if (!paprikaId) return [];
      const isDaily = period === '1m' || period === '1y';
      const interval = isDaily ? '1d' : '1h';
      const days = Number(selectedPeriod.days) || 1;
      const requestDays = selectedPeriod.hours ? 1 : days;
      const start = new Date(Date.now() - (requestDays + (isDaily ? 0 : 1)) * 86400000).toISOString();
      const url = `https://api.coinpaprika.com/v1/tickers/${paprikaId}/historical?start=${encodeURIComponent(start)}&interval=${interval}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('CoinPaprika chart unavailable');
      const data = await response.json();
      const cutoff = Date.now() - (selectedPeriod.hours || days * 24) * 3600000;
      return (Array.isArray(data) ? data : [])
        .map((item) => [Date.parse(item.timestamp), Number(item.price)])
        .filter((item) => Number.isFinite(item[0]) && Number.isFinite(item[1]) &&
          item[1] > 0 && item[0] >= cutoff)
        .sort((a, b) => a[0] - b[0]);
    }

    async function loadChart() {
      let rows = [];
      if (isDexChart) {
        try {
          const pairAddress = await resolveDexPair();
          if (pairAddress) rows = await getDexRows(pairAddress);
        } catch {
          rows = [];
        }
      } else {
        try {
          rows = await getCoinGeckoRows();
        } catch {
          rows = [];
        }
      }

      // پشتیبان‌ها فقط برای ارزهایی استفاده می‌شوند که نمودار DEX نیستند.
      if (rows.length < 2 && !isDexChart) {
        try {
          const backup = await getBinanceRows();
          if (backup.length >= 2) rows = backup;
        } catch {
          // پشتیبان بعدی CoinPaprika است.
        }
      }
      if (rows.length < 2 && !isDexChart) {
        try {
          const backup = await getCoinPaprikaRows();
          if (backup.length >= 2) rows = backup;
        } catch {
          // بدون داده واقعی، نمودار خالی می‌ماند.
        }
      }

      if (!active) return;
      setPoints(rows);
      setStatus(rows.length >= 2 ? 'ready' : 'empty');
    }

    loadChart().catch(() => {
      if (active) {
        setPoints([]);
        setStatus('error');
      }
    });

    return () => { active = false; };
  }, [coinId, supported, selectedPeriod.days, selectedPeriod.hours, coin, period, isDexChart, dexNetwork, symbolKey, tokenAddress]);

  const chart = useMemo(() => {
    if (points.length < 2) return null;
    const values = points.map((v) => Number(v[1]));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || Math.max(Math.abs(max) * 0.001, 0.00000001);
    const width = 720;
    const height = 220;
    const coordinates = values.map((value, index) => ({
      x: (index / (values.length - 1)) * width,
      y: height - ((value - min) / range) * (height - 24) - 12,
    }));
    const first = values[0];
    const last = values[values.length - 1];
    return {
      min, max, first, last,
      change: first ? ((last - first) / first) * 100 : 0,
      path: coordinates.map((p, i) =>
        `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
      ).join(' '),
    };
  }, [points]);

  const lineColor = chart && chart.last >= chart.first ? '#20c997' : '#ff6678';

  return (
    <section className="mi-card mi-asset-card">
      <div className="mi-asset-top">
        <div className="mi-asset-identity">
          {coin?.image ? <img src={coin.image} alt="" /> : <span className="mi-coin-placeholder">◈</span>}
          <div>
            <h3>{coinName}</h3>
            <p>{coin?.symbol || '—'} · {coin?.network || 'بازار جهانی'}</p>
          </div>
        </div>
        <div className="mi-asset-price">
          <strong>{Number.isFinite(currentPrice) ? money(currentPrice) : '—'}</strong>
          <span className={hasDailyChange ? (dailyChange >= 0 ? 'mi-up' : 'mi-down') : ''}>
            {hasDailyChange ? `${dailyChange >= 0 ? '+' : ''}${dailyChange.toFixed(2)}٪ در ۲۴ ساعت` : 'تغییر روزانه ناموجود'}
          </span>
        </div>
      </div>

      <div className="mi-head mi-chart-heading">
        <div>
          <h3>نمودار قیمت</h3>
          <p>تاریخچه قیمت · CoinGecko، GeckoTerminal، Binance و CoinPaprika</p>
        </div>
      </div>

      <div className="mi-periods" role="group" aria-label="بازه زمانی نمودار">
        {PERIODS.map((item) => (
          <button key={item.key} type="button"
            className={period === item.key ? 'active' : ''}
            onClick={() => setPeriod(item.key)} disabled={!supported}>
            {item.label}
          </button>
        ))}
      </div>

      {!coin && <p className="mi-note">برای دیدن نمودار، یک ارز را از جدول بازار انتخاب کنید.</p>}
      {coin && status === 'loading' && <p className="mi-note">در حال دریافت نمودار {coinName}...</p>}
      {status === 'unsupported' && <p className="mi-note">تاریخچه این توکن از منبع فعلی پشتیبانی نمی‌شود. برای جلوگیری از اطلاعات ساختگی، نمودار نمایش داده نمی‌شود.</p>}
      {status === 'error' && <p className="mi-note mi-error">دریافت نمودار ناموفق بود؛ ممکن است منبع محدودیت درخواست داشته باشد یا اینترنت قطع باشد.</p>}
      {status === 'empty' && !historyLimited && <p className="mi-note">برای این بازه داده تاریخی کافی دریافت نشد. ممکن است جفت معاملاتی یا تاریخچه این توکن در منابع عمومی موجود نباشد.</p>}
      {historyLimited && <p className="mi-note">منبع عمومی برای این توکن تاریخچه یک‌ساله کامل ارائه نمی‌کند؛ نمودار یک‌ساله نمایش داده نمی‌شود تا اطلاعات ناقص به‌عنوان یک سال کامل نشان داده نشود.</p>}

      {status === 'ready' && chart && (
        <>
          <div className="mi-current-line">
            <span>آخرین قیمت ثبت‌شده</span>
            <strong>{money(chart.last)}</strong>
            <b className={chart.change >= 0 ? 'mi-up' : 'mi-down'}>
              {chart.change >= 0 ? '+' : ''}{chart.change.toFixed(2)}٪
            </b>
          </div>
          <div className="mi-chart-stats">
            <span>کمترین <b>{money(chart.min)}</b></span>
            <span>بیشترین <b>{money(chart.max)}</b></span>
          </div>
          <div className="mi-chart">
            <svg viewBox="0 0 720 220" role="img" aria-label={`نمودار تاریخی ${coinName}`}>
              {[55, 110, 165].map((y) => (
                <line key={y} x1="0" y1={y} x2="720" y2={y} stroke="#33445c" strokeWidth="1" />
              ))}
              <path d={chart.path} fill="none" stroke={lineColor}
                strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <p className="mi-note">نمودار بر اساس داده‌های تاریخی منبع است؛ تضمینی برای قیمت آینده نیست.</p>
        </>
      )}
    </section>
  );
}

function NetworkFees() {
  const [gas, setGas] = useState(null);
  const [blockUsage, setBlockUsage] = useState(null);
  const [feeError, setFeeError] = useState('');
  const [updated, setUpdated] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  async function refreshGas() {
    setFeeError('');
    setRefreshing(true);
    try {
      const [gasPrice, latestBlock] = await Promise.all([
        rpcRequest('eth_gasPrice'),
        rpcRequest('eth_getBlockByNumber', ['latest', false]),
      ]);
      const wei = Number(BigInt(gasPrice));
      const gwei = wei / 1e9;
      setGas(gwei);
      const used = BigInt(latestBlock.gasUsed);
      const limit = BigInt(latestBlock.gasLimit);
      setBlockUsage(limit > 0n ? Number(used * 10000n / limit) / 100 : null);
      setUpdated(new Date().toLocaleTimeString('fa-AF'));
    } catch {
      setFeeError('اطلاعات شبکه دریافت نشد. اتصال اینترنت یا RPC را بررسی کنید.');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => { refreshGas(); }, []);

  const transferFee = gas === null ? null : (21000 * gas) / 1e9;
  let congestionLabel = 'نامشخص';
  if (blockUsage !== null) {
    if (blockUsage < 40) congestionLabel = 'مصرف پایین بلاک';
    else if (blockUsage < 75) congestionLabel = 'مصرف متوسط بلاک';
    else congestionLabel = 'مصرف بالای بلاک';
  }

  return (
    <section className="mi-card">
      <div className="mi-head">
        <div><h3>کارمزد و وضعیت شبکه</h3><p>BNB Smart Chain · اطلاعات از RPC عمومی</p></div>
        <button type="button" className="mi-button" onClick={refreshGas} disabled={refreshing}>
          {refreshing ? 'در حال بررسی...' : 'تازه‌سازی'}
        </button>
      </div>
      {feeError && <p className="mi-note mi-error">{feeError}</p>}
      <div className="mi-fee-grid">
        <div><span>قیمت گاز</span><b>{gas === null ? '—' : `${gas.toFixed(3)} Gwei`}</b></div>
        <div><span>تخمین انتقال ساده BNB</span><b>{transferFee === null ? '—' : `${transferFee.toFixed(8)} BNB`}</b></div>
        <div><span>مصرف گاز آخرین بلاک</span><b>{blockUsage === null ? '—' : `${blockUsage.toFixed(2)}٪`}</b></div>
        <div><span>شاخص وضعیت بلاک</span><b>{congestionLabel}</b></div>
        <div><span>آخرین بررسی</span><b>{updated || '—'}</b></div>
      </div>
      <p className="mi-note">
        مصرف گاز آخرین بلاک فقط یک شاخص تقریبی از میزان استفاده همان بلاک است، نه اندازه‌گیری قطعی شلوغی کل شبکه. تخمین کارمزد ۲۱٬۰۰۰ گاز فقط برای انتقال ساده BNB است. انتقال توکن و اجرای قرارداد هوشمند کارمزد متفاوت دارد.
      </p>
    </section>
  );
}

function NewsAndCalendar() {
  const [items, setItems] = useState([]);
  const [newsStatus, setNewsStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    const feed = 'https://www.coindesk.com/arc/outboundfeeds/rss/';
    const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed)}`;
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error('News unavailable');
        return response.json();
      })
      .then((data) => {
        if (!active) return;
        const rows = Array.isArray(data?.items) ? data.items : [];
        setItems(rows.slice(0, 6));
        setNewsStatus(rows.length ? 'ready' : 'empty');
      })
      .catch(() => { if (active) setNewsStatus('error'); });
    return () => { active = false; };
  }, []);

  return (
    <section className="mi-card">
      <div className="mi-head">
        <div><h3>اخبار بازار و تقویم اقتصادی</h3><p>اخبار با ذکر منبع و پیوندهای تقویم رسمی</p></div>
      </div>
      <h4 className="mi-subtitle">آخرین خبرها · CoinDesk</h4>
      {newsStatus === 'loading' && <p className="mi-note">در حال دریافت خبرها...</p>}
      {newsStatus === 'error' && <p className="mi-note mi-error">خبرها فعلاً بارگذاری نشدند. اتصال یا محدودیت منبع را بررسی کنید.</p>}
      {newsStatus === 'empty' && <p className="mi-note">خبر تازه‌ای از منبع دریافت نشد.</p>}
      {items.map((item, index) => (
        <a className="mi-news" href={item.link} target="_blank" rel="noreferrer"
          key={item.guid || item.link || index}>
          <strong>{item.title}</strong>
          <small>{item.pubDate ? shortDate(new Date(item.pubDate).getTime()) : 'زمان نامشخص'} · CoinDesk</small>
        </a>
      ))}
      <h4 className="mi-subtitle">تقویم اقتصادی رسمی</h4>
      <p className="mi-note">برای جلوگیری از نمایش رویدادهای ساختگی، زمان رویدادها را از تقویم رسمی بررسی کنید:</p>
      <div className="mi-links">
        <a href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" target="_blank" rel="noreferrer">جلسات فدرال رزرو آمریکا</a>
        <a href="https://www.bls.gov/schedule/" target="_blank" rel="noreferrer">تقویم اداره آمار کار آمریکا</a>
        <a href="https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html" target="_blank" rel="noreferrer">تقویم بانک مرکزی اروپا</a>
      </div>
      <p className="mi-note">خبرها ممکن است به دلیل محدودیت اینترنت یا منبع موقتاً در دسترس نباشند.</p>
    </section>
  );
}

export default function MarketIntelligence({ coin }) {
  return (
    <div className="mi-workspace">
      <PriceChart coin={coin} />
      {isBscCoin(coin) && <NetworkFees />}
      <NewsAndCalendar />
    </div>
  );
}
