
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

const colors = {
  panel: '#10243a',
  card: '#142d46',
  border: '#31506b',
  text: '#eaf3ff',
  muted: '#a9bdd1',
  accent: '#66dfd0',
  warning: '#ffd28a',
  danger: '#ff9292',
  success: '#8ce3ad',
};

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

function StatCard({ label, value }) {
  return (
    <div
      style={{
        background: colors.card,
        border: `1px solid ${colors.border}`,
        borderRadius: 12,
        padding: 12,
        minWidth: 0,
      }}
    >
      <div style={{ color: colors.muted, fontSize: 12 }}>
        {label}
      </div>
      <div
        style={{
          color: colors.text,
          fontSize: 17,
          fontWeight: 800,
          marginTop: 7,
          overflowWrap: 'anywhere',
        }}
      >
        {value ?? '—'}
      </div>
    </div>
  );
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
  const [verifiedAt, setVerifiedAt] = useState(0);

  const {
    writeContractAsync,
    isPending: isSending,
    error: sendError,
  } = useWriteContract();

  const receipt = useWaitForTransactionReceipt({
    hash: txHash,
    chainId: CHAIN_ID,
    query: { enabled: Boolean(txHash) },
  });

  useEffect(() => {
    if (
      verifiedAt &&
      simulation.dataUpdatedAt !== verifiedAt
    ) {
      setVerifiedAt(0);
    }
  }, [simulation.dataUpdatedAt, verifiedAt]);

  const simulationAvailable = Boolean(
    simulation.data?.request &&
    !simulation.isError &&
    !simulation.isFetching &&
    !simulation.isPending
  );

  const simulationReady = Boolean(
    simulationAvailable &&
    verifiedAt &&
    verifiedAt === simulation.dataUpdatedAt
  );

  const busy = checking || simulation.isFetching || isSending;

  async function checkAgain() {
    if (
      !simulation.refetch ||
      checking ||
      simulation.isFetching
    ) return;

    try {
      setChecking(true);
      setVerifiedAt(0);

      const result = await simulation.refetch();

      if (
        result.data?.request &&
        !result.isError &&
        result.dataUpdatedAt
      ) {
        setVerifiedAt(result.dataUpdatedAt);
      }
    } catch {
      setVerifiedAt(0);
    } finally {
      setChecking(false);
    }
  }

  async function sendTransaction() {
    if (
      !canSend ||
      mode !== 'MANUAL' ||
      !simulationReady ||
      !simulation.data?.request ||
      gateOk !== true ||
      busy
    ) return;

    try {
      setTxHash(undefined);

      const hash = await writeContractAsync({
        ...simulation.data.request,
        chainId: CHAIN_ID,
      });

      setTxHash(hash);
    } catch {
      // خطا در sendError نمایش داده می‌شود.
    }
  }

  const box = {
    background: colors.card,
    border: `1px solid ${colors.border}`,
    borderRadius: 14,
    padding: 15,
    marginTop: 14,
  };

  return (
    <div style={box}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <h3 style={{ margin: 0, color: colors.text }}>
          {title}
        </h3>

        <span
          style={{
            background:
              mode === 'OFF'
                ? '#35485b'
                : mode === 'MANUAL'
                  ? '#285b78'
                  : '#285b4b',
            color: '#fff',
            padding: '6px 12px',
            borderRadius: 20,
            fontSize: 12,
            fontWeight: 800,
          }}
        >
          {mode}
        </span>
      </div>

      <p style={{ color: colors.muted, lineHeight: 1.8 }}>
        {description}
      </p>

      {mode === 'OFF' && (
        <div style={{ color: colors.muted, padding: 8 }}>
          این عملیات خاموش است.
        </div>
      )}

      {mode !== 'OFF' && (
        <>
          {simulation.isPending || simulation.isFetching ? (
            <div style={{ color: colors.warning }}>
              در حال بررسی شرایط قرارداد...
            </div>
          ) : simulation.isError ? (
            <div
              style={{
                color: colors.danger,
                overflowWrap: 'anywhere',
              }}
            >
              <b>بررسی قرارداد موفق نبود.</b>
              <p>{errorText(simulation.error)}</p>
            </div>
          ) : simulationAvailable ? (
            <div style={{ color: colors.success }}>
              شبیه‌سازی قرارداد موفق بود.
              <p style={{ color: colors.muted, fontSize: 12 }}>
                شبیه‌سازی، تضمین موفقیت تراکنش واقعی نیست.
              </p>
            </div>
          ) : (
            <div style={{ color: colors.muted }}>
              هنوز نتیجه قابل تأییدی دریافت نشده است.
            </div>
          )}

          {gateOk === false && (
            <div
              style={{
                background: '#493321',
                color: colors.warning,
                borderRadius: 10,
                padding: 11,
                marginTop: 10,
                lineHeight: 1.8,
              }}
            >
              {gateMessage}
            </div>
          )}

          {mode === 'MANUAL' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr',
                gap: 9,
                marginTop: 13,
              }}
            >
              <button
                type="button"
                disabled={busy}
                onClick={checkAgain}
              >
                {busy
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

              {!canSend && (
                <small style={{ color: colors.warning }}>
                  برای ارسال، کیف پول باید متصل و روی شبکه BNB Smart Chain باشد.
                </small>
              )}

              {simulationReady && gateOk && canSend && (
                <small style={{ color: colors.success }}>
                  بررسی دوباره موفق شد؛ برای ادامه باید تراکنش را در کیف پول خودت تأیید کنی.
                </small>
              )}
            </div>
          )}

          {mode === 'AUTO' && (
            <div
              style={{
                background: '#193c35',
                color: colors.success,
                padding: 11,
                borderRadius: 10,
                marginTop: 12,
                lineHeight: 1.8,
              }}
            >
              بررسی خودکار هر ۳۰ ثانیه انجام می‌شود.
              <b> در حالت AUTO هیچ تراکنزی ارسال نمی‌شود.</b>
            </div>
          )}
        </>
      )}

      {sendError && (
        <div
          style={{
            color: colors.danger,
            marginTop: 12,
            overflowWrap: 'anywhere',
          }}
        >
          خطای ارسال: {errorText(sendError)}
        </div>
      )}

      {txHash && (
        <div
          style={{
            background: '#193c35',
            borderRadius: 10,
            padding: 12,
            marginTop: 12,
            overflowWrap: 'anywhere',
          }}
        >
          <b style={{ color: colors.success }}>
            درخواست تراکنش به کیف پول فرستاده شد.
          </b>

          <p style={{ color: colors.muted }}>هش تراکنش:</p>
          <code style={{ color: colors.text }}>{txHash}</code>

          {receipt.isLoading && (
            <p>در انتظار تأیید شبکه...</p>
          )}

          {receipt.isSuccess &&
            receipt.data?.status === 'success' && (
              <p style={{ color: colors.success }}>
                تراکنش در شبکه تأیید شد.
              </p>
            )}

          {receipt.isSuccess &&
            receipt.data?.status === 'reverted' && (
              <p style={{ color: colors.danger }}>
                تراکنش ناموفق شد و برگشت خورد.
              </p>
            )}

          {receipt.isError && (
            <p style={{ color: colors.danger }}>
              دریافت رسید تراکنش با خطا روبه‌رو شد.
            </p>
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

  const blockchainTimeMs =
    block.data?.timestamp && blockUpdatedAt
      ? Number(block.data.timestamp) * 1000 +
        Math.max(0, clockTick - blockUpdatedAt)
      : null;

  const utcTime = blockchainTimeMs
    ? new Date(blockchainTimeMs).toISOString().slice(11, 19)
    : 'در حال دریافت...';

  const blockUtc = blockchainTimeMs
    ? new Date(blockchainTimeMs)
        .toISOString()
        .replace('T', ' ')
        .slice(0, 19) + ' UTC'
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

  // قانون اختصاصی Gift:
  // هر دو شاخه خالی باشند، یا فقط یک شاخه فعال باشد
  // و تعداد اعضای شاخه فعال حداکثر ۹ نفر باشد.
  // اگر هر دو شاخه فعال باشند، Gift غیرفعال است.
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

  const payGateOk =
    payStatusData === true &&
    points !== null &&
    points > 0n &&
    rewardHours !== null &&
    rewardHours > 24n;

  let payGateMessage = '';

  if (payStatusData !== true) {
    payGateMessage =
      'وضعیت ثبت حساب Pay تأیید نشده است؛ ارسال غیرفعال است.';
  } else if (points === null) {
    payGateMessage = 'امتیاز Pay هنوز دریافت نشده است.';
  } else if (points <= 0n) {
    payGateMessage = 'امتیاز قابل محاسبه بیشتر از صفر نیست.';
  } else if (rewardHours === null) {
    payGateMessage = 'زمان آخرین Reward هنوز دریافت نشده است.';
  } else if (rewardHours <= 24n) {
    payGateMessage =
      'برای Pay Reward باید بیش از ۲۴ ساعت از Reward قبلی گذشته باشد.';
  }

  const sectionStyle = {
    background: colors.panel,
    border: `1px solid ${colors.border}`,
    borderRadius: 16,
    padding: 14,
    margin: '16px 0',
    color: colors.text,
  };

  const infoStyle = {
    background: colors.card,
    border: `1px solid ${colors.border}`,
    borderRadius: 12,
    padding: 13,
    marginBottom: 12,
    lineHeight: 1.9,
  };

  return (
    <section style={sectionStyle}>
      <h2
        style={{
          color: colors.accent,
          marginTop: 3,
          fontSize: 20,
        }}
      >
        مدیریت SmartGlobal
      </h2>

      <p style={{ color: colors.muted, lineHeight: 1.8 }}>
        بررسی وضعیت حساب و اجرای عملیات Gift، Distribute و Pay Reward.
      </p>

      <div style={infoStyle}>
        <b style={{ color: colors.accent }}>
          وضعیت اتصال و امنیت
        </b>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 9,
            marginTop: 12,
          }}
        >
          <StatCard
            label="کیف پول"
            value={canSend ? 'متصل و آماده امضا' : 'فقط خواندن / غیرمتصل'}
          />
          <StatCard
            label="شبکه"
            value={correctNetwork ? 'BNB Smart Chain' : 'شبکه نادرست'}
          />
        </div>

        {!connected && (
          <p style={{ color: colors.warning }}>
            برای دریافت اطلاعات، یک آدرس کیف پول انتخاب کن.
          </p>
        )}

        {connected && !canSend && (
          <p style={{ color: colors.warning }}>
            برای ارسال واقعی، همین آدرس باید به کیف پول متصل باشد
            و شبکه BNB Smart Chain فعال باشد.
          </p>
        )}
      </div>

      <div style={infoStyle}>
        <b style={{ color: colors.accent }}>
          زمان بلاک‌چین
        </b>
        <p dir="ltr">UTC: {utcTime}</p>
        <p dir="ltr">آخرین زمان بلاک: {blockUtc}</p>
        {block.isError && (
          <p style={{ color: colors.warning }}>
            دریافت زمان بلاک‌چین با خطا روبه‌رو شد.
          </p>
        )}
        <small style={{ color: colors.muted }}>
          زمان برای نمایش است؛ شرایط واقعی عملیات را قرارداد بررسی می‌کند.
        </small>
      </div>

      <h3 style={{ color: colors.accent }}>
        اطلاعات حساب و موجودی
      </h3>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 9,
        }}
      >
        <StatCard label="SmartGlobal ID" value={id || '—'} />
        <StatCard
          label="وضعیت حساب Pay"
          value={
            payStatusData === true
              ? 'فعال'
              : payStatusData === false
                ? 'غیرفعال'
                : 'در حال دریافت'
          }
        />
        <StatCard label="اعضای کل شاخه چپ" value={numberText(totalLeft)} />
        <StatCard label="اعضای کل شاخه راست" value={numberText(totalRight)} />
        <StatCard label="امتیاز Pay" value={numberText(points)} />
        <StatCard label="ساعت از Reward" value={numberText(rewardHours)} />
        <StatCard label="Gift دریافتی USDT" value={tok(giftReceived)} />
        <StatCard label="روز از آخرین Gift" value={numberText(daysSinceGift)} />
        <StatCard label="Caller Reward USDT" value={tok(callerReward)} />
        <StatCard label="ساعت از آخرین Caller" value={numberText(hoursSinceCaller)} />
        <StatCard label="ساعت از آخرین خرید" value={numberText(hoursSinceBuy)} />
        <StatCard label="موجودی بانک USDT" value={tok(bankBalance)} />
        <StatCard label="اندازه فهرست Gift" value={numberText(giftListSize)} />
      </div>

      <div style={{ ...infoStyle, marginTop: 14 }}>
        <b style={{ color: colors.accent }}>
          قانون اختصاصی Gift در ORBITRA
        </b>
        <p>
          اگر هر دو شاخه خالی باشند، یا فقط یک شاخه فعال باشد
          و تعداد اعضای آن حداکثر ۹ نفر باشد، شرط شاخه‌ها برقرار است.
        </p>
        <p style={{ color: colors.warning }}>
          اگر هر دو شاخه فعال باشند، Gift در ORBITRA غیرفعال می‌ماند.
        </p>
        <small style={{ color: colors.muted }}>
          این قانون اختصاصی برنامه است و قانون قرارداد اصلی را تغییر نمی‌دهد.
        </small>
      </div>

      <ActionPanel
        title="🎁 Gift"
        mode={giftMode}
        simulation={giftSimulation}
        canSend={canSend}
        gateOk={giftDataReady ? giftBranchOk : false}
        gateMessage={
          !giftDataReady
            ? 'اطلاعات شاخه‌ها یا امتیاز هنوز کامل دریافت نشده است؛ ارسال غیرفعال است.'
            : 'طبق قانون اختصاصی ORBITRA، هر دو شاخه نباید هم‌زمان فعال باشند؛ شاخه فعال باید حداکثر ۹ نفر و امتیاز صفر باشد.'
        }
        description="بررسی شرایط و ثبت‌نام در فهرست Gift قرارداد SmartGlobalBank."
      />

      <ActionPanel
        title="🌐 Distribute"
        mode={distributeMode}
        simulation={distributeSimulation}
        canSend={canSend}
        description="شرایط موجودی بانک، زمان و محدودیت‌های قرارداد مستقیماً شبیه‌سازی می‌شود. اگر قرارداد اجازه ندهد، ارسال فعال نخواهد شد."
      />

      <ActionPanel
        title="💰 Pay Reward"
        mode={payMode}
        simulation={paySimulation}
        canSend={canSend}
        gateOk={payGateOk}
        gateMessage={payGateMessage}
        description="وضعیت ثبت حساب، امتیاز و زمان آخرین Reward بررسی می‌شود. شرایط نهایی را قرارداد تعیین می‌کند."
      />

      <div
        style={{
          ...infoStyle,
          marginTop: 16,
          borderColor: '#80623b',
        }}
      >
        <b style={{ color: colors.warning }}>
          نکات مهم پیش از تراکنش
        </b>
        <ul style={{ paddingRight: 20, lineHeight: 2 }}>
          <li>OFF: عملیات خاموش است.</li>
          <li>MANUAL: فقط پس از بررسی دوباره و تأیید کیف پول اجرا می‌شود.</li>
          <li>AUTO: فقط اطلاعات را بررسی می‌کند و هیچ تراکنزی نمی‌فرستد.</li>
          <li>هر تراکنش ممکن است کارمزد BNB داشته باشد.</li>
          <li>شبیه‌سازی موفق تضمین پرداخت یا موفقیت نهایی نیست.</li>
        </ul>
        <small style={{ color: colors.muted }}>
          آدرس قرارداد و جزئیات تراکنش را پیش از امضا در کیف پول بررسی کن.
        </small>
      </div>
    </section>
  );
}
