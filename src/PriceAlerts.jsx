
import React, { useState } from 'react';

export default function PriceAlerts({
  coins = [],
  alerts = [],
  setAlerts,
  triggeredAlerts = [],
  onDelete,
}) {
  const [alertCoin, setAlertCoin] = useState('bitcoin');
  const [alertPrice, setAlertPrice] = useState('');
  const [direction, setDirection] = useState('above');
  const [message, setMessage] = useState('');

  const formatPrice = (value) => {
    const number = Number(value);

    if (!Number.isFinite(number)) return '—';

    return number.toLocaleString('en-US', {
      maximumSignificantDigits: 9,
    });
  };

  function addAlert() {
    const price = Number(alertPrice);

    if (!alertCoin || !alertPrice || !Number.isFinite(price) || price <= 0) {
      setMessage('لطفاً ارز و قیمت معتبر انتخاب کنید.');
      return;
    }

    const newAlert = {
      id: Date.now(),
      coin: alertCoin,
      price,
      direction,
    };

    setAlerts((old) => [...old, newAlert]);
    setAlertPrice('');
    setMessage('هشدار قیمت اضافه شد.');
  }

  return (
    <section className="panel">
      <h2>هشدار قیمت</h2>

      <label htmlFor="alert-coin">انتخاب ارز</label>
      <select
        id="alert-coin"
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

      <label htmlFor="alert-direction">نوع هشدار</label>
      <select
        id="alert-direction"
        value={direction}
        onChange={(event) => setDirection(event.target.value)}
      >
        <option value="above">افزایش قیمت</option>
        <option value="below">کاهش قیمت</option>
      </select>

      <label htmlFor="alert-price">قیمت هدف به دالر</label>
      <input
        id="alert-price"
        type="number"
        min="0"
        step="any"
        value={alertPrice}
        onChange={(event) => setAlertPrice(event.target.value)}
        placeholder="مثلاً 90000"
      />

      <button className="primary" onClick={addAlert}>
        افزودن هشدار
      </button>

      {message && <p className="notice">{message}</p>}

      <h3>هشدارهای ثبت‌شده ({alerts.length})</h3>

      {alerts.length === 0 && (
        <p className="muted">هنوز هشداری ثبت نشده است.</p>
      )}

      {alerts.map((alert) => {
        const coin = coins.find((item) => item.id === alert.coin);
        const currentPrice = coin?.current_price;
        const isBelow = alert.direction === 'below';
        const isTriggered = triggeredAlerts.includes(alert.id);

        return (
          <div className="panel" key={alert.id}>
            <h3>
              {coin?.name || alert.coin}
              {' '}
              ({coin?.symbol?.toUpperCase() || '—'})
            </h3>

            <div className="row">
              <span>نوع هشدار</span>
              <b>{isBelow ? 'کاهش قیمت' : 'افزایش قیمت'}</b>
            </div>

            <div className="row">
              <span>قیمت هدف</span>
              <b>${formatPrice(alert.price)}</b>
            </div>

            <div className="row">
              <span>قیمت فعلی</span>
              <b>
                {currentPrice == null
                  ? 'در انتظار اطلاعات'
                  : `$${formatPrice(currentPrice)}`}
              </b>
            </div>

            <div className="row">
              <span>وضعیت</span>
              <b>
                {isTriggered
                  ? 'هشدار فعال شد'
                  : 'در انتظار رسیدن قیمت'}
              </b>
            </div>

            <button
              onClick={() => {
                if (onDelete) {
                  onDelete(alert.id);
                } else {
                  setAlerts((old) =>
                    old.filter((item) => item.id !== alert.id)
                  );
                }
              }}
            >
              حذف هشدار
            </button>
          </div>
        );
      })}

      <p className="muted">
        هشدارها هنگام باز بودن برنامه و دریافت اطلاعات بازار بررسی می‌شوند.
        اعلان بیرونی گوشی در این نسخه فعال نیست.
      </p>
    </section>
  );
}
