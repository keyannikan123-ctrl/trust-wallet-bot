
import React, { useEffect, useMemo, useState } from 'react';

const PERIODS = [
  { label: '۲۴ ساعت', days: '1' },
  { label: '۷ روز', days: '7' },
  { label: '۳۰ روز', days: '30' },
  { label: '۹۰ روز', days: '90' },
];

const BSC_RPC = 'https://bsc-dataseed.binance.org/';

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
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function rpcRequest(method, params = []) {
  const response = await fetch(BSC_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params,
    }),
  });

  if (!response.ok) {
    throw new Error('BSC RPC unavailable');
  }

  const data = await response.json();

  if (data.error || data.result === undefined) {
    throw new Error('Invalid RPC response');
  }

  return data.result;
}

function PriceChart({ coin }) {
  const [days, setDays] = useState('1');
  const [points, setPoints] = useState([]);
  const [status, setStatus] = useState('idle');

  const coinName = coin?.name || coin?.symbol || 'ارز انتخاب‌شده';

  const coinId = useMemo(() => {
    if (!coin) return '';

    if (coin.coinId) {
      return String(coin.coinId);
    }

    const source = String(coin.source || '').toLowerCase();
    const kind = String(coin.kind || '').toLowerCase();

    if (
      source.includes('coingecko') ||
      kind === 'coingecko'
    ) {
      return String(coin.id || '');
    }

    return '';
  }, [coin]);

  const supported = Boolean(coin && coinId);

  useEffect(() => {
    let active = true;

    setPoints([]);

    if (!coin) {
      setStatus('idle');
      return () => {
        active = false;
      };
    }

    if (!supported) {
      setStatus('unsupported');
      return () => {
        active = false;
      };
    }

    setStatus('loading');

    const url =
      `https://api.coingecko.com/api/v3/coins/` +
      `${encodeURIComponent(coinId)}/market_chart` +
      `?vs_currency=usd&days=${days}`;

    fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error('Chart unavailable');
        }
        return response.json();
      })
      .then((data) => {
        if (!active) return;

        const rows = Array.isArray(data?.prices)
          ? data.prices
          : [];

        const validRows = rows.filter((row) =>
          Array.isArray(row) &&
          Number.isFinite(Number(row[0])) &&
          Number.isFinite(Number(row[1])) &&
          Number(row[1]) > 0
        );

        setPoints(validRows);
        setStatus(validRows.length >= 2 ? 'ready' : 'empty');
      })
      .catch(() => {
        if (active) {
          setPoints([]);
          setStatus('error');
        }
      });

    return () => {
      active = false;
    };
  }, [coinId, supported, days, coin]);

  const chart = useMemo(() => {
    if (points.length < 2) return null;

    const values = points.map((point) => Number(point[1]));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || Math.max(max * 0.001, 0.00000001);

    const width = 720;
    const height = 220;

    const coordinates = values.map((value, index) => ({
      x: (index / (values.length - 1)) * width,
      y: height - ((value - min) / range) * (height - 24) - 12,
    }));

    return {
      min,
      max,
      first: values[0],
      last: values[values.length - 1],
      path: coordinates
        .map((point, index) =>
          `${index ? 'L' : 'M'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`
        )
        .join(' '),
    };
  }, [points]);

  const sourceLabel = supported
    ? 'CoinGecko'
    : coin
      ? 'تاریخچه در دسترس نیست'
      : 'منتظر انتخاب دارایی';

  return (
    <section className="mi-card">
      <div className="mi-head">
        <div>
          <h3>نمودار و عملکرد قیمت</h3>
          <p>
            {coinName}
            {' · '}
            منبع تاریخچه: {sourceLabel}
          </p>
        </div>

        <select
          value={days}
          onChange={(event) => setDays(event.target.value)}
          aria-label="دوره نمودار"
          disabled={!supported}
        >
          {PERIODS.map((period) => (
            <option key={period.days} value={period.days}>
              {period.label}
            </option>
          ))}
        </select>
      </div>

      {status === 'idle' && (
        <p className="mi-note">
          برای مشاهده نمودار، یک دارایی را از جدول بازار انتخاب کنید.
        </p>
      )}

      {status === 'loading' && (
        <p className="mi-note">
          در حال دریافت تاریخچه قیمت {coinName}...
        </p>
      )}

      {status === 'unsupported' && (
        <p className="mi-note">
          تاریخچه قیمت این دارایی از منبع CoinGecko در دسترس نیست.
          ممکن است دارایی از DexScreener یا منبع دیگری دریافت شده باشد.
          برای جلوگیری از نمایش اطلاعات نادرست، نمودار ساختگی نشان داده نمی‌شود.
        </p>
      )}

      {status === 'error' && (
        <p className="mi-note mi-error">
          دریافت نمودار ناموفق بود. ممکن است منبع محدودیت درخواست داشته باشد
          یا اتصال اینترنت موقتاً قطع شده باشد. بعداً دوباره تلاش کنید.
        </p>
      )}

      {status === 'empty' && (
        <p className="mi-note">
          برای این دوره داده تاریخی کافی دریافت نشد.
        </p>
      )}

      {status === 'ready' && chart && (
        <>
          <div className="mi-chart-stats">
            <span>کمترین: <b>{money(chart.min)}</b></span>
            <span>بیشترین: <b>{money(chart.max)}</b></span>
            <span>ابتدا: <b>{money(chart.first)}</b></span>
            <span>آخرین داده: <b>{money(chart.last)}</b></span>
          </div>

          <div className="mi-chart">
            <svg
              viewBox="0 0 720 220"
              role="img"
              aria-label={`نمودار تاریخی ${coinName}`}
            >
              <line
                x1="0"
                y1="55"
                x2="720"
                y2="55"
                stroke="#33445c"
                strokeWidth="1"
              />
              <line
                x1="0"
                y1="110"
                x2="720"
                y2="110"
                stroke="#33445c"
                strokeWidth="1"
              />
              <line
                x1="0"
                y1="165"
                x2="720"
                y2="165"
                stroke="#33445c"
                strokeWidth="1"
              />

              <path
                d={chart.path}
                fill="none"
                stroke="#36a3ff"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <p className="mi-note">
            نمودار بر اساس داده‌های تاریخی منبع است و قیمت آینده را تضمین نمی‌کند.
          </p>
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

      if (limit > 0n) {
        const percentage = Number(used * 10000n / limit) / 100;
        setBlockUsage(percentage);
      } else {
        setBlockUsage(null);
      }

      setUpdated(new Date().toLocaleTimeString('fa-AF'));
    } catch {
      setFeeError(
        'اطلاعات شبکه دریافت نشد. اتصال اینترنت یا RPC را بررسی کنید.'
      );
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    refreshGas();
  }, []);

  const transferFee =
    gas === null ? null : (21000 * gas) / 1e9;

  let congestionLabel = 'نامشخص';

  if (blockUsage !== null) {
    if (blockUsage < 40) congestionLabel = 'مصرف پایین بلاک';
    else if (blockUsage < 75) congestionLabel = 'مصرف متوسط بلاک';
    else congestionLabel = 'مصرف بالای بلاک';
  }

  return (
    <section className="mi-card">
      <div className="mi-head">
        <div>
          <h3>کارمزد و وضعیت شبکه</h3>
          <p>BNB Smart Chain · اطلاعات از RPC عمومی</p>
        </div>

        <button
          type="button"
          className="mi-button"
          onClick={refreshGas}
          disabled={refreshing}
        >
          {refreshing ? 'در حال بررسی...' : 'تازه‌سازی'}
        </button>
      </div>

      {feeError && (
        <p className="mi-note mi-error">{feeError}</p>
      )}

      <div className="mi-fee-grid">
        <div>
          <span>قیمت گاز</span>
          <b>{gas === null ? '—' : `${gas.toFixed(3)} Gwei`}</b>
        </div>

        <div>
          <span>تخمین انتقال ساده BNB</span>
          <b>
            {transferFee === null
              ? '—'
              : `${transferFee.toFixed(8)} BNB`}
          </b>
        </div>

        <div>
          <span>مصرف گاز آخرین بلاک</span>
          <b>
            {blockUsage === null
              ? '—'
              : `${blockUsage.toFixed(2)}٪`}
          </b>
        </div>

        <div>
          <span>شاخص وضعیت بلاک</span>
          <b>{congestionLabel}</b>
        </div>

        <div>
          <span>آخرین بررسی</span>
          <b>{updated || '—'}</b>
        </div>
      </div>

      <p className="mi-note">
        مصرف گاز آخرین بلاک فقط یک شاخص تقریبی از میزان استفاده همان بلاک است،
        نه اندازه‌گیری قطعی شلوغی کل شبکه. تخمین کارمزد ۲۱٬۰۰۰ گاز فقط برای
        انتقال ساده BNB است. انتقال توکن و اجرای قرارداد هوشمند کارمزد متفاوت دارد.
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
    const url =
      `https://api.rss2json.com/v1/api.json?rss_url=` +
      encodeURIComponent(feed);

    fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error('News unavailable');
        }
        return response.json();
      })
      .then((data) => {
        if (!active) return;

        const rows = Array.isArray(data?.items)
          ? data.items
          : [];

        setItems(rows.slice(0, 6));
        setNewsStatus(rows.length ? 'ready' : 'empty');
      })
      .catch(() => {
        if (active) setNewsStatus('error');
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="mi-card">
      <div className="mi-head">
        <div>
          <h3>اخبار بازار و تقویم اقتصادی</h3>
          <p>اخبار با ذکر منبع و پیوندهای تقویم رسمی</p>
        </div>
      </div>

      <h4 className="mi-subtitle">آخرین خبرها · CoinDesk</h4>

      {newsStatus === 'loading' && (
        <p className="mi-note">در حال دریافت خبرها...</p>
      )}

      {newsStatus === 'error' && (
        <p className="mi-note mi-error">
          خبرها فعلاً بارگذاری نشدند. اتصال یا محدودیت منبع را بررسی کنید.
        </p>
      )}

      {newsStatus === 'empty' && (
        <p className="mi-note">خبر تازه‌ای از منبع دریافت نشد.</p>
      )}

      {items.map((item, index) => (
        <a
          className="mi-news"
          href={item.link}
          target="_blank"
          rel="noreferrer"
          key={item.guid || item.link || index}
        >
          <strong>{item.title}</strong>
          <small>
            {item.pubDate
              ? shortDate(new Date(item.pubDate).getTime())
              : 'زمان نامشخص'} · CoinDesk
          </small>
        </a>
      ))}

      <h4 className="mi-subtitle">تقویم اقتصادی رسمی</h4>

      <p className="mi-note">
        برای جلوگیری از نمایش رویدادهای ساختگی، زمان رویدادها را از
        تقویم رسمی بررسی کنید:
      </p>

      <div className="mi-links">
        <a
          href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"
          target="_blank"
          rel="noreferrer"
        >
          جلسات فدرال رزرو آمریکا
        </a>

        <a
          href="https://www.bls.gov/schedule/"
          target="_blank"
          rel="noreferrer"
        >
          تقویم اداره آمار کار آمریکا
        </a>

        <a
          href="https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html"
          target="_blank"
          rel="noreferrer"
        >
          تقویم بانک مرکزی اروپا
        </a>
      </div>

      <p className="mi-note">
        خبرها ممکن است به دلیل محدودیت اینترنت یا منبع موقتاً در دسترس نباشند.
      </p>
    </section>
  );
}

export default function MarketIntelligence({ coin }) {
  return (
    <div className="mi-workspace">
      <PriceChart coin={coin} />
      <NetworkFees />
      <NewsAndCalendar />
    </div>
  );
}
