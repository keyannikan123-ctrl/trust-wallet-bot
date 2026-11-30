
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
    maximumFractionDigits: n < 1 ? 6 : 2,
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

function PriceChart({ coin }) {
  const [days, setDays] = useState('1');
  const [points, setPoints] = useState([]);
  const [status, setStatus] = useState('idle');

  useEffect(() => {
    if (!coin?.id || coin.source === 'dexscreener') {
      setPoints([]);
      setStatus('unsupported');
      return undefined;
    }

    let active = true;
    setStatus('loading');

    const url =
      `https://api.coingecko.com/api/v3/coins/` +
      `${encodeURIComponent(coin.id)}/market_chart` +
      `?vs_currency=usd&days=${days}`;

    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error('Chart unavailable');
        return response.json();
      })
      .then((data) => {
        if (!active) return;

        const rows = Array.isArray(data?.prices)
          ? data.prices
          : [];

        setPoints(rows.filter((row) =>
          Array.isArray(row) &&
          Number.isFinite(Number(row[0])) &&
          Number.isFinite(Number(row[1]))
        ));

        setStatus(rows.length ? 'ready' : 'empty');
      })
      .catch(() => {
        if (active) setStatus('error');
      });

    return () => {
      active = false;
    };
  }, [coin?.id, coin?.source, days]);

  const chart = useMemo(() => {
    if (points.length < 2) return null;

    const values = points.map((p) => Number(p[1]));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const width = 720;
    const height = 220;

    const coords = values.map((value, index) => ({
      x: (index / (values.length - 1)) * width,
      y: height - ((value - min) / range) * (height - 24) - 12,
    }));

    return {
      min,
      max,
      first: values[0],
      last: values[values.length - 1],
      path: coords.map((p, i) =>
        `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
      ).join(' '),
    };
  }, [points]);

  return (
    <section className="mi-card">
      <div className="mi-head">
        <div>
          <h3>نمودار و عملکرد قیمت</h3>
          <p>{coin?.name || ''} · منبع: CoinGecko</p>
        </div>

        <select
          value={days}
          onChange={(event) => setDays(event.target.value)}
          aria-label="دوره نمودار"
        >
          {PERIODS.map((period) => (
            <option key={period.days} value={period.days}>
              {period.label}
            </option>
          ))}
        </select>
      </div>

      {status === 'loading' && (
        <p className="mi-note">در حال دریافت تاریخچه قیمت...</p>
      )}

      {status === 'unsupported' && (
        <p className="mi-note">
          برای این توکن، تاریخچه قیمت از منبع فعلی موجود نیست.
        </p>
      )}

      {status === 'error' && (
        <p className="mi-note mi-error">
          دریافت نمودار ناموفق بود؛ ممکن است منبع محدودیت درخواست داشته باشد.
        </p>
      )}

      {status === 'empty' && (
        <p className="mi-note">داده تاریخی برای این دوره موجود نیست.</p>
      )}

      {chart && (
        <>
          <div className="mi-chart-stats">
            <span>کمترین: <b>{money(chart.min)}</b></span>
            <span>بیشترین: <b>{money(chart.max)}</b></span>
            <span>ابتدا: <b>{money(chart.first)}</b></span>
            <span>اکنون: <b>{money(chart.last)}</b></span>
          </div>

          <div className="mi-chart">
            <svg
              viewBox="0 0 720 220"
              role="img"
              aria-label="نمودار تاریخی قیمت"
            >
              <line x1="0" y1="55" x2="720" y2="55"
                stroke="#33445c" strokeWidth="1" />
              <line x1="0" y1="110" x2="720" y2="110"
                stroke="#33445c" strokeWidth="1" />
              <line x1="0" y1="165" x2="720" y2="165"
                stroke="#33445c" strokeWidth="1" />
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
            نمودار بر اساس قیمت‌های تاریخی است و قیمت آینده را تضمین نمی‌کند.
          </p>
        </>
      )}
    </section>
  );
}

function NetworkFees() {
  const [gas, setGas] = useState(null);
  const [feeError, setFeeError] = useState('');
  const [updated, setUpdated] = useState('');

  async function refreshGas() {
    setFeeError('');

    try {
      const response = await fetch(BSC_RPC, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'eth_gasPrice',
          params: [],
        }),
      });

      if (!response.ok) throw new Error('RPC error');

      const result = await response.json();
      if (!result?.result) throw new Error('No gas data');

      const wei = Number(BigInt(result.result));
      const gwei = wei / 1e9;

      setGas(gwei);
      setUpdated(new Date().toLocaleTimeString('fa-AF'));
    } catch {
      setFeeError(
        'اطلاعات کارمزد BNB Smart Chain دریافت نشد. بعداً دوباره تلاش کن.'
      );
    }
  }

  useEffect(() => {
    refreshGas();
  }, []);

  const transferFee =
    gas === null ? null : (21000 * gas) / 1e9;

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
        >
          تازه‌سازی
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
          <span>آخرین بررسی</span>
          <b>{updated || '—'}</b>
        </div>
      </div>

      <p className="mi-note">
        این تخمین فقط برای انتقال ساده ارز بومی با ۲۱٬۰۰۰ واحد گاز است.
        کارمزد انتقال توکن و تعامل با قرارداد هوشمند متفاوت است.
        شلوغی شبکه را نمی‌توان فقط از روی قیمت گاز قطعی تعیین کرد.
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
        if (!response.ok) throw new Error('News unavailable');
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
          خبرها فعلاً بارگذاری نشدند. اتصال یا محدودیت منبع را بررسی کن.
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
        تقویم رسمی بررسی کن:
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
