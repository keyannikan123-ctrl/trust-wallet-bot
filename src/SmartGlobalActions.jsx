
import React, { useState } from 'react';
import {
  useSimulateContract,
  useWriteContract,
  useWaitForTransactionReceipt,
} from 'wagmi';

import { CHAIN_ID, CONTRACTS } from './contracts/addresses';
import { bankAbi, payAbi } from './contracts/abi';
import { tok } from './utils/format';

function errorText(error) {
  if (!error) return '';
  return (
    error.shortMessage ||
    error.cause?.shortMessage ||
    error.message ||
    'خطای نامشخص'
  );
}

function toBigInt(value) {
  if (value === undefined || value === null) return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

function ActionPanel({
  title,
  mode,
  simulation,
  description,
  canSend,
  gateOk = true,
  gateMessage = '',
}) {
  const [checking, setChecking] = useState(false);
  const [txHash, setTxHash] = useState(undefined);

  const {
    writeContractAsync,
    isPending: isSending,
    error: sendError,
  } = useWriteContract();

  const receipt = useWaitForTransactionReceipt({
    hash: txHash,
    chainId: CHAIN_ID,
    query: {
      enabled: Boolean(txHash),
    },
  });

  async function checkAgain() {
    if (!simulation.refetch || checking) return;

    try {
      setChecking(true);
      await simulation.refetch();
    } finally {
      setChecking(false);
    }
  }

  async function sendTransaction() {
    if (
      !canSend ||
      mode !== 'MANUAL' ||
      !simulation.data?.request ||
      gateOk !== true ||
      isSending
    ) {
      return;
    }

    try {
      setTxHash(undefined);
      const hash = await writeContractAsync({
        ...simulation.data.request,
        chainId: CHAIN_ID,
      });
      setTxHash(hash);
    } catch (error) {
      // Wagmi displays the wallet or transaction error below.
    }
  }

  const simulationReady = Boolean(simulation.data?.request);
  const busy = checking || simulation.isFetching || isSending;

  return (
    <div
      style={{
        border: '1px solid #8885',
        borderRadius: 12,
        padding: 14,
        margin: '14px 0',
      }}
    >
      <h4>{title}</h4>
      <p>{description}</p>
      <p>
        حالت فعلی: <b>{mode}</b>
      </p>

      {mode === 'OFF' ? (
        <p className="muted">
          این عملیات خاموش است.
        </p>
      ) : (
        <>
          {simulation.isFetching || simulation.isPending ? (
            <p className="muted">
              در حال بررسی شرایط قرارداد...
            </p>
          ) : simulation.isError ? (
            <div className="notice" style={{ overflowWrap: 'anywhere' }}>
              <b>بررسی قرارداد موفق نبود.</b>
              <p>{errorText(simulation.error)}</p>
            </div>
          ) : simulationReady ? (
            <div className="notice">
              <b>شبیه‌سازی موفق بود.</b>
              <p>
                این نتیجه فقط بررسی اولیه است و تضمین‌کنندهٔ موفقیت
                تراکنش یا دریافت پاداش نیست.
              </p>
            </div>
          ) : (
            <p className="muted">
              هنوز نتیجهٔ قابل تأییدی دریافت نشده است.
            </p>
          )}

          {gateOk === false && gateMessage && (
            <div className="notice">{gateMessage}</div>
          )}

          {mode === 'MANUAL' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={checkAgain}
              >
                {checking || simulation.isFetching
                  ? 'در حال بررسی...'
                  : 'بررسی دوباره شرایط'}
              </button>

              <button
                type="button"
                className="primary"
                disabled={
                  !canSend ||
                  !simulationReady ||
                  gateOk !== true ||
                  busy
                }
                onClick={sendTransaction}
              >
                {isSending
                  ? 'در انتظار تأیید کیف پول...'
                  : 'ارسال تراکنش و تأیید در کیف پول'}
              </button>
            </>
          )}

          {mode === 'AUTO' && (
            <p className="muted">
              بررسی خودکار هر ۳۰ ثانیه انجام می‌شود.
              در این حالت هیچ تراکنشی ارسال نمی‌شود.
            </p>
          )}
        </>
      )}

      {sendError && (
        <div className="notice" style={{ overflowWrap: 'anywhere' }}>
          خطای ارسال: {errorText(sendError)}
        </div>
      )}

      {txHash && (
        <div className="notice" style={{ overflowWrap: 'anywhere' }}>
          <b>تراکنش به کیف پول فرستاده شد.</b>
          <p>هش تراکنش:</p>
          <code>{txHash}</code>
          {receipt.isLoading && (
            <p>در انتظار تأیید شبکه...</p>
          )}
          {receipt.isSuccess && (
            <p>تراکنش در شبکه تأیید شد.</p>
          )}
          {receipt.isError && (
            <p>دریافت رسید تراکنش با خطا روبه‌رو شد.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function SmartGlobalActions({
  address,
  connectedAddress,
  isConnected,
  chainId,
  enabled,
  accountId,
  ownerData,
  giftData,
  pointsData,
  bankBalance,
  giftListSize,
  modes,
}) {
  const id = Number(accountId || 0);
  const connected = Boolean(enabled && address);

  const giftMode = modes?.gift || 'OFF';
  const distributeMode = modes?.distribute || 'OFF';
  const payMode = modes?.pay || 'OFF';

  const totalLeft = toBigInt(
    ownerData?.Total_Left ?? ownerData?.[1]
  );
  const totalRight = toBigInt(
    ownerData?.Total_Right ?? ownerData?.[2]
  );
  const points = toBigInt(pointsData);

  const giftReceived =
    giftData?.Total_Gift_Received_USDT ?? giftData?.[0];

  const daysSinceGift =
    giftData?.Days_Passed_Since_Last_Gift ?? giftData?.[1];

  const callerReward =
    giftData?.Caller_Reward_Total_USDT ?? giftData?.[3];

  const hoursSinceCaller =
    giftData?.Hours_Passed_Since_Last_Caller ?? giftData?.[4];

  const hoursSinceBuy =
    giftData?.Hours_Passed_Since_Last_Buy ?? giftData?.[5];

  const sameWallet =
    Boolean(
      connectedAddress &&
      address &&
      connectedAddress.toLowerCase() === address.toLowerCase()
    );

  const correctNetwork = Number(chainId) === CHAIN_ID;
  const canSend = Boolean(isConnected && sameWallet && correctNetwork);

  const giftDataReady =
    totalLeft !== null &&
    totalRight !== null &&
    points !== null;

  const giftBranchOk =
    giftDataReady &&
    (totalLeft === 0n || totalRight === 0n) &&
    totalLeft + totalRight <= 9n &&
    points === 0n;

  const giftSimulation = useSimulateContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: 'registerForGift',
    args: [],
    account: address,
    chainId: CHAIN_ID,
    query: {
      enabled: Boolean(
        connected && id > 0 && giftMode !== 'OFF'
      ),
      refetchInterval:
        giftMode === 'AUTO' ? 30000 : false,
      retry: 1,
    },
  });

  const distributeSimulation = useSimulateContract({
    address: CONTRACTS.BANK,
    abi: bankAbi,
    functionName: 'distributeBank',
    args: [],
    account: address,
    chainId: CHAIN_ID,
    query: {
      enabled: Boolean(
        connected && id > 0 && distributeMode !== 'OFF'
      ),
      refetchInterval:
        distributeMode === 'AUTO' ? 30000 : false,
      retry: 1,
    },
  });

  const paySimulation = useSimulateContract({
    address: CONTRACTS.PAY,
    abi: payAbi,
    functionName: 'payReward',
    args: [],
    account: address,
    chainId: CHAIN_ID,
    query: {
      enabled: Boolean(
        connected && payMode !== 'OFF'
      ),
      refetchInterval:
        payMode === 'AUTO' ? 30000 : false,
      retry: 1,
    },
  });

  const numberText = (value) => {
    if (value === undefined || value === null) return '—';
    try {
      return BigInt(value).toString();
    } catch {
      return String(value);
    }
  };

  return (
    <section
      style={{
        border: '1px solid #8885',
        borderRadius: 12,
        padding: 14,
        margin: '16px 0',
      }}
    >
      <h3>بررسی و اجرای عملیات SmartGlobal</h3>

      <p>
        هر عملیات جداگانه بررسی می‌شود. ارسال فقط با تأیید
        مستقیم خودت در کیف پول انجام می‌شود.
      </p>

      {!connected && (
        <div className="notice">
          برای بررسی، یک آدرس کیف پول انتخاب کن.
        </div>
      )}

      {connected && !canSend && (
        <div className="notice">
          برای ارسال واقعی، باید همین آدرس انتخاب‌شده را به کیف پول
          وصل کنی و شبکه BNB Smart Chain فعال باشد.
          آدرس‌های فقط‌جهت‌مشاهده امکان امضا ندارند.
        </div>
      )}

      <div className="stats">
        <div className="stat">
          <small>SmartGlobal ID</small>
          <b>{id || '—'}</b>
        </div>
        <div className="stat">
          <small>مجموع امتیاز Pay</small>
          <b>{numberText(pointsData)}</b>
        </div>
        <div className="stat">
          <small>چپ کل</small>
          <b>{numberText(totalLeft)}</b>
        </div>
        <div className="stat">
          <small>راست کل</small>
          <b>{numberText(totalRight)}</b>
        </div>
        <div className="stat">
          <small>Gift دریافتی USDT</small>
          <b>{tok(giftReceived)}</b>
        </div>
        <div className="stat">
          <small>روز از آخرین Gift</small>
          <b>{numberText(daysSinceGift)}</b>
        </div>
        <div className="stat">
          <small>Caller Reward USDT</small>
          <b>{tok(callerReward)}</b>
        </div>
        <div className="stat">
          <small>ساعت از آخرین Caller</small>
          <b>{numberText(hoursSinceCaller)}</b>
        </div>
        <div className="stat">
          <small>ساعت از آخرین خرید</small>
          <b>{numberText(hoursSinceBuy)}</b>
        </div>
        <div className="stat">
          <small>موجودی بانک USDT</small>
          <b>{tok(bankBalance)}</b>
        </div>
        <div className="stat">
          <small>اندازه فهرست Gift</small>
          <b>{numberText(giftListSize)}</b>
        </div>
      </div>

      <hr />

      <ActionPanel
        title="Gift"
        mode={giftMode}
        simulation={giftSimulation}
        canSend={canSend}
        gateOk={giftDataReady ? giftBranchOk : false}
        gateMessage={
          !giftDataReady
            ? 'اطلاعات شاخه‌ها یا امتیاز هنوز کامل دریافت نشده است؛ ارسال غیرفعال است.'
            : 'شرط شاخه‌ها یا امتیاز Gift برقرار نیست. طبق شرط برنامه، باید یکی از شاخه‌ها خالی، مجموع اعضا حداکثر ۹ و امتیاز صفر باشد.'
        }
        description="بررسی و ثبت‌نام Gift در قرارداد SmartGlobalBank."
      />

      <ActionPanel
        title="Distribute"
        mode={distributeMode}
        simulation={distributeSimulation}
        canSend={canSend}
        description="بررسی و اجرای تابع distributeBank در قرارداد SmartGlobalBank."
      />

      <ActionPanel
        title="Pay Reward"
        mode={payMode}
        simulation={paySimulation}
        canSend={canSend}
        description="بررسی و اجرای تابع payReward در قرارداد SmartGlobalPay."
      />

      <hr />

      <div className="notice">
        <b>نکات مهم</b>
        <p>
          حالت AUTO فقط بررسی می‌کند و هرگز تراکنش نمی‌فرستد.
          هر تراکنش ممکن است کارمزد BNB داشته باشد.
        </p>
        <p>
          شرط شاخه‌های Gift در این قسمت فقط کنترل برنامه است؛
          قرارداد مستقرشده را تغییر نمی‌دهد. شبیه‌سازی موفق نیز
          تضمین پرداخت یا موفقیت نهایی نیست.
        </p>
        <p>
          پیش از تأیید، نام تابع، آدرس قرارداد و جزئیات تراکنش
          را در کیف پول خودت بررسی کن.
        </p>
      </div>
    </section>
  );
}
