import React from 'react';
import { useBalance, useReadContract } from 'wagmi';
import { formatUnits } from 'viem';
import { CONTRACTS } from '../contracts/addresses';

const BSC_CHAIN_ID = 56;

const TOKEN_ABI = [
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

function isAddress(value) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(value || ''));
}

function money(value) {
  if (!Number.isFinite(value)) return '—';

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value < 1 ? 8 : 2,
  }).format(value);
}

function number(value) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 8,
  }).format(value);
}

export default function MarketWalletBalance({
  coin,
  walletAddress,
}) {
  const walletValid = isAddress(walletAddress);

  const symbol = String(coin?.symbol || '').toUpperCase();

  const chain = String(
    coin?.chainId || coin?.network || ''
  ).toLowerCase();

  const isBsc =
    chain === 'bsc' ||
    chain === '56' ||
    chain === 'binance-smart-chain' ||
    chain === 'bnb smart chain' ||
    symbol === 'SGT';

  const isNativeBnb =
    symbol === 'BNB' &&
    !coin?.tokenAddress &&
    !coin?.contractAddress;

  const tokenAddress =
    coin?.tokenAddress ||
    coin?.contractAddress ||
    (symbol === 'SGT' ? CONTRACTS.SGT : '');

  const validToken =
    isBsc &&
    !isNativeBnb &&
    isAddress(tokenAddress);

  const bnb = useBalance({
    address: walletValid ? walletAddress : undefined,
    chainId: BSC_CHAIN_ID,
    query: {
      enabled: walletValid && isNativeBnb,
      refetchInterval: 30000,
    },
  });

  const decimals = useReadContract({
    address: validToken ? tokenAddress : undefined,
    abi: TOKEN_ABI,
    functionName: 'decimals',
    chainId: BSC_CHAIN_ID,
    query: {
      enabled: walletValid && validToken,
      refetchInterval: 60000,
    },
  });

  const balance = useReadContract({
    address: validToken ? tokenAddress : undefined,
    abi: TOKEN_ABI,
    functionName: 'balanceOf',
    args: walletValid ? [walletAddress] : undefined,
    chainId: BSC_CHAIN_ID,
    query: {
      enabled: walletValid && validToken,
      refetchInterval: 30000,
    },
  });

  if (!coin) return null;

  let amount = null;

  if (isNativeBnb && bnb.data) {
    amount = Number(bnb.data.formatted);
  } else if (
    validToken &&
    balance.data !== undefined &&
    decimals.data !== undefined
  ) {
    amount = Number(
      formatUnits(
        balance.data,
        Number(decimals.data)
      )
    );
  }

  const price = Number(coin.current_price);

  const totalValue =
    amount !== null &&
    Number.isFinite(price)
      ? amount * price
      : null;

  return (
    <section className="mi-card">
      <div className="mi-head">
        <div>
          <h3>موجودی و ارزش دارایی من</h3>
          <p>بررسی فقط خواندنی کیف پول در BNB Smart Chain</p>
        </div>
      </div>

      {!walletValid ? (
        <p className="mi-note">
          برای مشاهده موجودی، ابتدا کیف پول را متصل کن.
        </p>
      ) : !isNativeBnb && !validToken ? (
        <p className="mi-note">
          آدرس قرارداد معتبر این ارز در شبکه BNB Smart Chain
          موجود نیست؛ بنابراین موجودی آن قابل بررسی نیست.
        </p>
      ) : (
        <>
          {(bnb.isLoading || balance.isLoading || decimals.isLoading) &&
            amount === null && (
              <p className="mi-note">
                در حال دریافت موجودی کیف پول...
              </p>
            )}

          <div className="mi-fee-grid">
            <div>
              <span>ارز انتخاب‌شده</span>
              <b>{symbol}</b>
            </div>

            <div>
              <span>موجودی</span>
              <b>
                {amount === null ? '—' : number(amount)}
              </b>
            </div>

            <div>
              <span>قیمت هر واحد</span>
              <b>{money(price)}</b>
            </div>

            <div>
              <span>ارزش مجموع دارایی</span>
              <b>
                {totalValue === null
                  ? '—'
                  : money(totalValue)}
              </b>
            </div>
          </div>

          {(balance.isError || decimals.isError || bnb.isError) && (
            <p className="mi-note mi-error">
              دریافت موجودی ناموفق شد. شبکه یا دسترسی RPC را بررسی کن.
            </p>
          )}
        </>
      )}

      <p className="mi-note">
        این بخش فقط موجودی را می‌خواند. هیچ انتقال، خرید یا فروش
        خودکاری انجام نمی‌دهد.
      </p>
    </section>
  );
}
