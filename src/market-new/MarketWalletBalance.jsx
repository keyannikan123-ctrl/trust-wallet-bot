
import React from 'react';
import { useBalance, useReadContract } from 'wagmi';

const balanceAbi = [
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'decimals',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
];

export default function MarketWalletBalance({ coin, walletAddress }) {
  const tokenAddress =
    coin?.tokenAddress || coin?.contractAddress || '';

  const network = String(
    coin?.chainId || coin?.network || ''
  ).toLowerCase();

  const isBsc = [
    'bsc',
    '56',
    'binance-smart-chain',
    'bnb smart chain',
  ].includes(network);

  const rawCoinId = String(
    coin?.coinId || coin?.id || ''
  ).toLowerCase();

  const canonicalCoinId = rawCoinId
    .replace(/^cg:/, '')
    .replace(/^coingecko:/, '');

  const isNativeBnb =
    coin?.isNative === true &&
    canonicalCoinId === 'binancecoin' &&
    isBsc &&
    !tokenAddress;

  const native = useBalance({
    address: walletAddress || undefined,
    chainId: 56,
    query: {
      enabled: Boolean(walletAddress && isNativeBnb),
      refetchInterval: 30000,
    },
  });

  const decimals = useReadContract({
    address: isBsc && tokenAddress
      ? tokenAddress
      : undefined,
    abi: balanceAbi,
    functionName: 'decimals',
    chainId: 56,
    query: {
      enabled: Boolean(
        walletAddress && isBsc && tokenAddress
      ),
    },
  });

  const token = useReadContract({
    address: isBsc && tokenAddress
      ? tokenAddress
      : undefined,
    abi: balanceAbi,
    functionName: 'balanceOf',
    args:
      walletAddress && isBsc && tokenAddress
        ? [walletAddress]
        : undefined,
    chainId: 56,
    query: {
      enabled: Boolean(
        walletAddress && isBsc && tokenAddress
      ),
      refetchInterval: 30000,
    },
  });

  if (!coin) return null;

  let amount = null;
  let loading = false;
  let error = false;

  if (isNativeBnb) {
    loading = native.isLoading;
    error = native.isError;

    if (native.data?.formatted !== undefined) {
      amount = Number(native.data.formatted);
    }
  } else if (isBsc && tokenAddress) {
    loading = decimals.isLoading || token.isLoading;
    error = decimals.isError || token.isError;

    if (
      decimals.data !== undefined &&
      token.data !== undefined
    ) {
      amount =
        Number(token.data) /
        (10 ** Number(decimals.data));
    }
  }

  const price = Number(coin.current_price);

  const value =
    amount !== null && Number.isFinite(price)
      ? amount * price
      : null;

  const amountText =
    amount === null
      ? '—'
      : new Intl.NumberFormat('en-US', {
          maximumFractionDigits: 8,
        }).format(amount);

  const valueText =
    value === null
      ? '—'
      : new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: 2,
        }).format(value);

  return (
    <div className="mn-wallet-balance">
      <strong>موجودی این ارز در کیف پول</strong>

      {!walletAddress ? (
        <p>
          برای دیدن موجودی، ابتدا کیف پول را وصل کنید.
        </p>
      ) : !isNativeBnb && !(isBsc && tokenAddress) ? (
        <p>
          خواندن موجودی فعلاً برای BNB اصلی و توکن‌های
          دارای قرارداد در BNB Smart Chain فعال است.
        </p>
      ) : loading ? (
        <p>
          در حال خواندن موجودی از بلاک‌چین...
        </p>
      ) : error ? (
        <p>
          خواندن موجودی ناموفق بود؛ اتصال کیف پول و
          شبکه را بررسی کنید.
        </p>
      ) : (
        <div className="mn-wallet-values">
          <span>
            {amountText}{' '}
            {String(coin.symbol || '').toUpperCase()}
          </span>
          <b>{valueText}</b>
        </div>
      )}

      <small>
        فقط خواندن اطلاعات؛ هیچ تراکنشی ارسال نمی‌شود.
      </small>
    </div>
  );
}
