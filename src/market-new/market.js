
// src/market-new/market.js

const COINGECKO_API = 'https://api.coingecko.com/api/v3';
const DEXSCREENER_API = 'https://api.dexscreener.com/latest/dex';
const COINCAP_API = 'https://api.coincap.io/v2';

const CACHE_TIME = 60 * 1000;
const detailCache = new Map();

const NETWORKS = {
  ethereum: 'Ethereum',
  eth: 'Ethereum',
  bsc: 'BNB Smart Chain',
  'binance-smart-chain': 'BNB Smart Chain',
  polygon: 'Polygon',
  arbitrum: 'Arbitrum',
  optimism: 'Optimism',
  base: 'Base',
  avalanche: 'Avalanche',
  solana: 'Solana',
  fantom: 'Fantom',
  tron: 'TRON',
};

async function requestJSON(url) {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json();
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeCoin(coin, source = 'coingecko') {
  return {
    id: String(coin.id || coin.coinId || coin.symbol || ''),
    coinId: String(coin.id || coin.coinId || ''),
    name: coin.name || coin.symbol || 'Unknown',
    symbol: String(coin.symbol || '').toUpperCase(),
    image: coin.image || coin.icon || '',
    current_price: numberOrNull(
      coin.current_price ?? coin.priceUsd ?? coin.price
    ),
    market_cap: numberOrNull(
      coin.market_cap ?? coin.marketCap
    ),
    market_cap_rank: numberOrNull(
      coin.market_cap_rank ?? coin.rank
    ),
    total_volume: numberOrNull(
      coin.total_volume ?? coin.volumeUsd24Hr
    ),
    high_24h: numberOrNull(coin.high_24h),
    low_24h: numberOrNull(coin.low_24h),
    price_change_24h: numberOrNull(
      coin.price_change_24h ?? coin.changePercent24Hr
    ),
    price_change_percentage_24h: numberOrNull(
      coin.price_change_percentage_24h ??
      coin.changePercent24Hr
    ),
    circulating_supply: numberOrNull(
      coin.circulating_supply ?? coin.supply
    ),
    total_supply: numberOrNull(coin.total_supply),
    max_supply: numberOrNull(coin.max_supply),
    last_updated: coin.last_updated || new Date().toISOString(),
    source,
  };
}

async function fetchCoinGeckoMarkets(page = 1, perPage = 100) {
  const url = new URL(`${COINGECKO_API}/coins/markets`);

  url.search = new URLSearchParams({
    vs_currency: 'usd',
    order: 'market_cap_desc',
    per_page: String(perPage),
    page: String(page),
    sparkline: 'false',
    price_change_percentage: '24h',
  }).toString();

  const data = await requestJSON(url.toString());

  if (!Array.isArray(data)) {
    throw new Error('Invalid CoinGecko market response');
  }

  return data.map((coin) =>
    normalizeCoin(coin, 'coingecko')
  );
}

async function fetchCoinCapMarkets(limit = 100, offset = 0) {
  const url = new URL(`${COINCAP_API}/assets`);

  url.search = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  }).toString();

  const result = await requestJSON(url.toString());
  const data = Array.isArray(result?.data) ? result.data : [];

  return data.map((coin) =>
    normalizeCoin(
      {
        id: coin.id,
        coinId: coin.id,
        name: coin.name,
        symbol: coin.symbol,
        rank: coin.rank,
        priceUsd: coin.priceUsd,
        marketCap: coin.marketCapUsd,
        volumeUsd24Hr: coin.volumeUsd24Hr,
        changePercent24Hr: coin.changePercent24Hr,
        supply: coin.supply,
      },
      'coincap'
    )
  );
}

function removeDuplicates(coins) {
  const seen = new Set();

  return coins.filter((coin) => {
    const key = String(coin.id || '').toLowerCase();

    if (!key || seen.has(key)) return false;

    seen.add(key);
    return true;
  });
}

export async function fetchMarketCoins(page = 1, perPage = 100) {
  try {
    const coins = await fetchCoinGeckoMarkets(page, perPage);
    return removeDuplicates(coins);
  } catch (error) {
    console.warn('CoinGecko market unavailable:', error);

    if (page !== 1) {
      throw error;
    }

    const coins = await fetchCoinCapMarkets(perPage, 0);
    return removeDuplicates(coins);
  }
}

export async function fetchMoreMarketCoins(page = 2, perPage = 100) {
  return fetchMarketCoins(page, perPage);
}

function normalizeDexPair(pair) {
  const base = pair.baseToken || {};
  const quote = pair.quoteToken || {};
  const chain = String(pair.chainId || '').toLowerCase();

  return {
    id: `${chain}-${String(base.address || '').toLowerCase()}`,
    coinId: '',
    name: base.name || base.symbol || 'Unknown token',
    symbol: String(base.symbol || '').toUpperCase(),
    image: pair.info?.imageUrl || '',
    current_price: numberOrNull(pair.priceUsd),
    market_cap: numberOrNull(pair.marketCap ?? pair.fdv),
    market_cap_rank: null,
    total_volume: numberOrNull(pair.volume?.h24),
    high_24h: null,
    low_24h: null,
    price_change_24h: numberOrNull(pair.priceChange?.h24),
    price_change_percentage_24h: numberOrNull(
      pair.priceChange?.h24
    ),
    circulating_supply: null,
    total_supply: null,
    max_supply: null,
    chainId: chain,
    network: getNetworkName(chain),
    contractAddress: base.address || '',
    pairAddress: pair.pairAddress || '',
    pairUrl: pair.url || '',
    dexId: pair.dexId || '',
    liquidity: numberOrNull(pair.liquidity?.usd),
    source: 'dexscreener',
    quoteSymbol: quote.symbol || '',
  };
}

function isContractAddress(value) {
  const text = String(value || '').trim();

  const isEvmAddress = /^0x[a-f0-9]{40}$/i.test(text);

  const isSolanaAddress =
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text);

  return isEvmAddress || isSolanaAddress;
}

export async function searchMarketAssets(query) {
  const search = String(query || '').trim();

  if (!search) return [];

  // جستجوی آدرس قرارداد: فقط تطبیق دقیق آدرس توکن
  if (isContractAddress(search)) {
    try {
      const result = await requestJSON(
        `${DEXSCREENER_API}/search?q=${encodeURIComponent(search)}`
      );

      const pairs = Array.isArray(result?.pairs)
        ? result.pairs
        : [];

      const exact = pairs.filter((pair) => {
        const baseAddress = String(
          pair.baseToken?.address || ''
        ).toLowerCase();

        return baseAddress === search.toLowerCase();
      });

      return exact
        .sort(
          (a, b) =>
            Number(b.liquidity?.usd || 0) -
            Number(a.liquidity?.usd || 0)
        )
        .slice(0, 20)
        .map(normalizeDexPair);
    } catch (error) {
      console.warn('Token address search unavailable:', error);
      return [];
    }
  }

  // جستجوی نام و نماد فقط از CoinGecko
  try {
    const result = await requestJSON(
      `${COINGECKO_API}/search?query=${encodeURIComponent(search)}`
    );

    const coins = Array.isArray(result?.coins)
      ? result.coins
      : [];

    const normalized = coins.map((coin) =>
      normalizeCoin(
        {
          id: coin.id,
          name: coin.name,
          symbol: coin.symbol,
          image: coin.large || coin.thumb,
          market_cap_rank: coin.market_cap_rank,
        },
        'coingecko-search'
      )
    );

    const q = search.toLowerCase();

    normalized.sort((a, b) => {
      const aExact =
        a.symbol.toLowerCase() === q ||
        a.name.toLowerCase() === q;

      const bExact =
        b.symbol.toLowerCase() === q ||
        b.name.toLowerCase() === q;

      if (aExact !== bExact) {
        return aExact ? -1 : 1;
      }

      const aRank =
        a.market_cap_rank || Number.MAX_SAFE_INTEGER;

      const bRank =
        b.market_cap_rank || Number.MAX_SAFE_INTEGER;

      return aRank - bRank;
    });

    return normalized.slice(0, 20);
  } catch (error) {
    console.warn('CoinGecko asset search unavailable:', error);
    return [];
  }
}

export async function fetchCoinMarket(coin) {
  if (!coin) {
    throw new Error('Coin is required');
  }

  const cacheKey =
    coin.source === 'dexscreener' && coin.contractAddress
      ? `${String(coin.chainId || '').toLowerCase()}:${String(
          coin.contractAddress
        ).toLowerCase()}`
      : String(coin.coinId || coin.id || coin.symbol).toLowerCase();

  const cached = detailCache.get(cacheKey);

  if (cached && Date.now() - cached.time < CACHE_TIME) {
    return cached.data;
  }

  let details = { ...coin };

  if (coin.source === 'dexscreener' && coin.contractAddress) {
    const chain = String(coin.chainId || '').toLowerCase();

    const url =
      `${DEXSCREENER_API}/tokens/` +
      `${encodeURIComponent(coin.contractAddress)}`;

    try {
      const result = await requestJSON(url);

      const pairs = Array.isArray(result?.pairs)
        ? result.pairs
        : [];

      const pair = pairs
        .filter((item) => {
          const sameChain =
            String(item.chainId || '').toLowerCase() === chain;

          const sameToken =
            String(item.baseToken?.address || '').toLowerCase() ===
            String(coin.contractAddress).toLowerCase();

          return sameChain && sameToken;
        })
        .sort(
          (a, b) =>
            Number(b.liquidity?.usd || 0) -
            Number(a.liquidity?.usd || 0)
        )[0];

      if (pair) {
        details = {
          ...details,
          ...normalizeDexPair(pair),
          name: pair.baseToken?.name || details.name,
          symbol: String(
            pair.baseToken?.symbol || details.symbol
          ).toUpperCase(),
          contractAddress:
            pair.baseToken?.address || details.contractAddress,
        };
      }
    } catch (error) {
      console.warn('Token details unavailable:', error);
    }
  } else if (coin.coinId || coin.id) {
    const id = coin.coinId || coin.id;

    try {
      const url =
        `${COINGECKO_API}/coins/${encodeURIComponent(id)}` +
        '?localization=false&tickers=false&market_data=true' +
        '&community_data=false&developer_data=false';

      const result = await requestJSON(url);
      const market = result.market_data || {};

      details = {
        ...details,
        name: result.name || details.name,
        symbol: String(
          result.symbol || details.symbol
        ).toUpperCase(),
        image: result.image?.large || details.image,

        current_price:
          numberOrNull(market.current_price?.usd) ??
          details.current_price,

        market_cap:
          numberOrNull(market.market_cap?.usd) ??
          details.market_cap,

        total_volume:
          numberOrNull(market.total_volume?.usd) ??
          details.total_volume,

        high_24h:
          numberOrNull(market.high_24h?.usd) ??
          details.high_24h,

        low_24h:
          numberOrNull(market.low_24h?.usd) ??
          details.low_24h,

        price_change_percentage_24h:
          numberOrNull(
            market.price_change_percentage_24h
          ) ?? details.price_change_percentage_24h,

        circulating_supply:
          numberOrNull(market.circulating_supply) ??
          details.circulating_supply,

        total_supply:
          numberOrNull(market.total_supply) ??
          details.total_supply,

        max_supply:
          numberOrNull(market.max_supply) ??
          details.max_supply,

        ath: numberOrNull(market.ath?.usd),
        atl: numberOrNull(market.atl?.usd),

        ath_change_percentage:
          numberOrNull(
            market.ath_change_percentage?.usd
          ),

        atl_change_percentage:
          numberOrNull(
            market.atl_change_percentage?.usd
          ),

        homepage:
          result.links?.homepage?.find(Boolean) || '',

        blockchain_sites:
          result.links?.blockchain_site || [],

        description:
          result.description?.en ||
          result.description?.fa ||
          '',

        last_updated:
          result.last_updated || details.last_updated,
      };
    } catch (error) {
      console.warn('CoinGecko details unavailable:', error);
    }
  }

  detailCache.set(cacheKey, {
    time: Date.now(),
    data: details,
  });

  return details;
}

export function sortMarketAssets(
  coins = [],
  sortBy = 'market_cap'
) {
  const list = [...coins];

  const sorters = {
    market_cap: (a, b) =>
      (b.market_cap || 0) - (a.market_cap || 0),

    price: (a, b) =>
      (b.current_price || 0) - (a.current_price || 0),

    change: (a, b) =>
      (b.price_change_percentage_24h || 0) -
      (a.price_change_percentage_24h || 0),

    volume: (a, b) =>
      (b.total_volume || 0) - (a.total_volume || 0),

    name: (a, b) =>
      String(a.name || '').localeCompare(
        String(b.name || '')
      ),
  };

  return list.sort(
    sorters[sortBy] || sorters.market_cap
  );
}

export function getNetworkName(network) {
  const key = String(network || '').toLowerCase();

  return NETWORKS[key] || key.toUpperCase() || 'Unknown';
}

export function getExplorerUrl(network, address) {
  if (!address) return '';

  const explorers = {
    ethereum: 'https://etherscan.io/address/',
    eth: 'https://etherscan.io/address/',
    bsc: 'https://bscscan.com/address/',
    'binance-smart-chain': 'https://bscscan.com/address/',
    polygon: 'https://polygonscan.com/address/',
    arbitrum: 'https://arbiscan.io/address/',
    optimism: 'https://optimistic.etherscan.io/address/',
    base: 'https://basescan.org/address/',
    avalanche: 'https://snowtrace.io/address/',
    fantom: 'https://ftmscan.com/address/',
    tron: 'https://tronscan.org/#/address/',
    solana: 'https://solscan.io/account/',
  };

  const key = String(network || '').toLowerCase();
  const base = explorers[key];

  return base
    ? `${base}${encodeURIComponent(address)}`
    : '';
}
