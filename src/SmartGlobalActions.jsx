
import React, { useEffect, useState } from 'react';
import {
  useBlock,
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
  const [verifiedDataUpdatedAt, setVerifiedDataUpdatedAt] = useState(0);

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

  useEffect(() => {
    if (
      verifiedDataUpdatedAt &&
      simulation.dataUpdatedAt !== verifiedDataUpdatedAt
    ) {
      setVerifiedDataUpdatedAt(0);
    }
  }, [simulation.dataUpdatedAt, verifiedDataUpdatedAt]);

  async function checkAgain() {
    if (!simulation.refetch || checking || simulation.isFetching) return;

    try {
      setChecking(true);
      setVerifiedDataUpdatedAt(0);

      const result = await simulation.refetch();

      if (
        result.data?.request &&
        !result.isError &&
        result.dataUpdatedAt
      ) {
        setVerifiedDataUpdatedAt(result.dataUpdatedAt);
      }
    } catch {
      setVerifiedDataUpdatedAt(0);
    } finally {
      setChecking(false);
    }
  }

  const simulationAvailable = Boolean(
    simulation.data?.request &&
    !simulation.isError &&
    !simulation.isFetching &&
    !simulation.isPending
  );

  const manuallyVerified = Boolean(
    verifiedDataUpdatedAt &&
    verifiedDataUpdatedAt === simulation.dataUpdatedAt
  );

  const simulationReady = simulationAvailable && manuallyVerified;
  const busy = checking || simulation.isFetching || isSending;

  async function sendTransaction() {
    if (
      !canSend ||
      mode !== 'MANUAL' ||
      !simulationReady ||
      !simulation.data?.request ||
      simulation.isError ||
      simulation.isFetching ||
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
    } catch {
      // خطای ارسال در بخش sendError نمایش داده می‌شود.
    }
  }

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
        <p className="muted">این عملیات خاموش است.</p>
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
          ) : simulationAvailable ? (
            <div className="notice">
              <b>شبیه‌سازی قرارداد موفق بود.</b>
              <p>
                این نتیجه تضمین‌کننده پرداخت یا موفقیت تراکنش نیست.
              </p>
              {mode === 'MANUAL' && !manuallyVerified && (
                <p>
                  برای فعال‌شدن ارسال، دکمه بررسی دوباره شرایط را بزن.
                </p>
              )}
            </div>
          ) : (
            <p className="muted">
              هنوز نتیجه قابل تأییدی دریافت نشده است.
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
                {busy ? 'در حال بررسی...' : 'بررسی دوباره شرایط'}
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
              در حالت AUTO هیچ تراکنزی ارسال نمی‌شود.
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

          {receipt.isSuccess &&
            receipt.data?.status === 'success' && (
              <p>تراکنش با موفقیت در شبکه تأیید شد.</p>
            )}

          {receipt.isSuccess &&
            receipt.data?.status === 'reverted' && (
              <p>تراکنش در شبکه ناموفق شد و برگشت خورد.</p>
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
  payStatusData,
  hoursData,
  modes,
}) {
  const [clockTick, setClockTick] = useState(Date.now());

  const block = useBlock({
    chainId: CHAIN_ID,
    query: {
      refetchInterval: 12000,
      retry: 1,
    },
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setClockTick(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const blockUpdatedAt = Number(block.dataUpdatedAt || 0);

  const blockchainTimeMs = block.data?.timestamp && blockUpdatedAt
    ? Number(block.data.timestamp) * 1000 +
      Math.max(0, clockTick - blockUpdatedAt)
    : null;

  const utcTime = blockchainTimeMs
    ? new Date(blockchainTimeMs).toISOString().slice(11, 19)
    : 'در حال دریافت...';

  const blockUtc = blockchainTimeMs
    ? new Date(blockchainTimeMs).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
    : 'هنوز دریافت نشده';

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
  const rewardHours = toBigInt(hoursData);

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

  const sameWallet = Boolean(
    connectedAddress &&
    address &&
    connectedAddress.toLowerCase() === address.toLowerCase()
  );

  const correctNetwork = Number(chainId) === CHAIN_ID;

  const canSend = Boolean(
    isConnected && sameWallet && correctNetwork
  );

  // قانون Gift:
  // هر دو شاخه خالی باشند، یا فقط یک شاخه فعال باشد
  // و تعداد اعضای آن شاخه حداکثر ۹ نفر باشد.
  // فعال بودن هم‌زمان هر دو شاخه، محرومیت از Gift است.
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

  // Pay Reward:
  // حساب باید ثبت‌شده باشد، امتیاز باید بیشتر از صفر باشد
  // و بیش از ۲۴ ساعت از Reward قبلی گذشته باشد.
  const payGateOk =
    payStatusData === true &&
    points !== null &&
    points > 0n &&
    rewardHours !== null &&
    rewardHours > 24n;

  let payGateMessage = '';

  if (payStatusData !== true) {
    payGateMessage = 'وضعیت ثبت حساب Pay تأیید نشده است؛ ارسال غیرفعال است.';
  } else if (points === null) {
    payGateMessage = 'امتیاز Pay هنوز دریافت نشده است.';
  } else if (points <= 0n) {
    payGateMessage = 'امتیاز قابل محاسبه بیشتر از صفر نیست.';
  } else if (rewardHours === null) {
    payGateMessage = 'زمان آخرین Reward هنوز دریافت نشده است.';
  } else if (rewardHours <= 24n) {
    payGateMessage = 'برای Pay Reward باید بیش از ۲۴ ساعت از Reward قبلی گذشته باشد.';
  }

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

      <div className="notice">
        <b>ساعت جهانی و زمان بلاک‌چین</b>
        <p dir="ltr">UTC: {utcTime}</p>
        <p dir="ltr">آخرین زمان بلاک BNB: {blockUtc}</p>
        {block.isError && (
          <p>دریافت زمان بلاک‌چین با خطا روبه‌رو شد.</p>
        )}
        <p>
          ساعت UTC برای نمایش است؛ شرایط واقعی ارسال را قرارداد تعیین می‌کند.
        </p>
      </div>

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
          <small>وضعیت حساب Pay</small>
          <b>
            {payStatusData === true
              ? 'فعال'
              : payStatusData === false
                ? 'غیرفعال'
                : 'در حال دریافت'}
          </b>
        </div>

        <div className="stat">
          <small>ساعت سپری‌شده از Reward</small>
          <b>{numberText(hoursData)}</b>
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
            : 'شرط Gift برقرار نیست: هر دو شاخه نباید هم‌زمان فعال باشند؛ شاخه فعال باید حداکثر ۹ نفر داشته باشد و امتیاز صفر باشد.'
        }
        description="بررسی و ثبت‌نام Gift در قرارداد SmartGlobalBank."
      />

      <ActionPanel
        title="Distribute"
        mode={distributeMode}
        simulation={distributeSimulation}
        canSend={canSend}
        description="شرایط Distribute مستقیماً از قرارداد شبیه‌سازی می‌شود. موجودی، زمان و محدودیت‌های قرارداد باید تأیید شوند."
      />

      <ActionPanel
        title="Pay Reward"
        mode={payMode}
        simulation={paySimulation}
        canSend={canSend}
        gateOk={payGateOk}
        gateMessage={payGateMessage}
        description="ثبت حساب، امتیاز و زمان Reward بررسی می‌شود. شرایط نهایی نیز باید توسط قرارداد تأیید شود."
      />

      <hr />

      <div className="notice">
        <b>نکات مهم</b>

        <p>
          حالت AUTO فقط بررسی می‌کند و هیچ تراکنزی ارسال نمی‌کند.
          هر تراکنش ممکن است کارمزد BNB داشته باشد.
        </p>

        <p>
          شرط شاخه‌های Gift در این قسمت کنترل برنامه است؛
          قرارداد مستقرشده را تغییر نمی‌دهد.
          شبیه‌سازی موفق نیز تضمین پرداخت یا موفقیت نهایی نیست.
        </p>

        <p>
          زمان دقیق آخرین Distribute در ABI فعلی به‌صورت یک تابع
          خواندنی موجود نیست؛ به همین دلیل شمارش معکوس ساختگی نمایش داده نمی‌شود.
        </p>

        <p>
          پیش از تأیید، نام تابع، آدرس قرارداد و جزئیات تراکنش
          را در کیف پول خودت بررسی کن.
        </p>
      </div>
    </section>
  );
}
