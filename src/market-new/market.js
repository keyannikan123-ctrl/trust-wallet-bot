
// ORBITRA — Crypto Intelligence
// Market data, search, asset details, network information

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
    coinId: String(coin.coinId || coin.id || ''),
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

    last_updated: coin.last_updated || null,
    source,
    dataSource:
      source === 'coincap' ? 'CoinCap' : 'CoinGecko',
  };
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

function isContractAddress(value) {
  const text = String(value || '').trim();

  const isEvmAddress = /^0x[a-f0-9]{40}$/i.test(text);

  const isSolanaAddress =
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text);

  return isEvmAddress || isSolanaAddress;
}

function normalizeDexPair(pair) {
  const base = pair.baseToken || {};
  const quote = pair.quoteToken || {};
  const chain = String(pair.chainId || '').toLowerCase();
  const address = String(base.address || '');

  return {
    id: `${chain}-${address.toLowerCase()}`,
    coinId: '',
    name: base.name || base.symbol || 'Unknown token',
    symbol: String(base.symbol || '').toUpperCase(),
    image: pair.info?.imageUrl || '',

    current_price: numberOrNull(pair.priceUsd),
        market_cap: numberOrNull(pair.marketCap ?? pair.fdv),
    fully_diluted_valuation: numberOrNull(pair.fdv),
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

    contractAddress: address,
    tokenAddress: address,

    pairAddress: pair.pairAddress || '',
    pairUrl: pair.url || '',
    dexId: pair.dexId || '',

    liquidity: numberOrNull(pair.liquidity?.usd),
    pairCreatedAt: numberOrNull(pair.pairCreatedAt),

    source: 'dexscreener',
    dataSource: 'DexScreener',
    quoteSymbol: quote.symbol || '',
  };
}

function sortByLiquidity(pairs) {
  return [...pairs].sort((a, b) => {
    return (
      (Number(b.liquidity?.usd) || 0) -
      (Number(a.liquidity?.usd) || 0)
    );
  });
}

function sortSearchResults(items, query) {
  const q = String(query || '').trim().toLowerCase();

  return [...items].sort((a, b) => {
    const aExact =
      String(a.symbol || '').toLowerCase() === q ||
      String(a.name || '').toLowerCase() === q;

    const bExact =
      String(b.symbol || '').toLowerCase() === q ||
      String(b.name || '').toLowerCase() === q;

    if (aExact !== bExact) {
      return aExact ? -1 : 1;
    }

    const aLiquidity = Number(a.liquidity) || 0;
    const bLiquidity = Number(b.liquidity) || 0;

    if (aLiquidity !== bLiquidity) {
      return bLiquidity - aLiquidity;
    }

    const aRank =
      Number(a.market_cap_rank) || Number.MAX_SAFE_INTEGER;

    const bRank =
      Number(b.market_cap_rank) || Number.MAX_SAFE_INTEGER;

    return aRank - bRank;
  });
}

// دریافت بازار از CoinGecko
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

// دریافت بازار از CoinCap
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

// دریافت بازار با منبع جایگزین
export async function fetchMarketCoins(page = 1, perPage = 100) {
  try {
    const coins = await fetchCoinGeckoMarkets(page, perPage);
    return removeDuplicates(coins);
  } catch (error) {
    console.warn('CoinGecko market unavailable:', error);

    const offset = Math.max(0, (page - 1) * perPage);
    const coins = await fetchCoinCapMarkets(perPage, offset);

    if (!coins.length) {
      throw new Error('No market data source is available');
    }

    return removeDuplicates(coins);
  }
}

export async function fetchMoreMarketCoins(page = 2, perPage = 100) {
  return fetchMarketCoins(page, perPage);
}

// جستجو در DexScreener
async function searchDexScreener(query) {
  const result = await requestJSON(
    `${DEXSCREENER_API}/search?q=${encodeURIComponent(query)}`
  );

  const pairs = Array.isArray(result?.pairs)
    ? result.pairs
    : [];

  const q = String(query).trim().toLowerCase();

  const filtered = pairs.filter((pair) => {
    const symbol = String(
      pair.baseToken?.symbol || ''
    ).toLowerCase();

    const name = String(
      pair.baseToken?.name || ''
    ).toLowerCase();

    const address = String(
      pair.baseToken?.address || ''
    ).toLowerCase();

    return (
      symbol.includes(q) ||
      name.includes(q) ||
      address === q
    );
  });

  return sortByLiquidity(filtered)
    .slice(0, 30)
    .map(normalizeDexPair)
    .filter((coin) => coin.contractAddress);
}

// جستجو در CoinGecko
async function searchCoinGecko(query) {
  const result = await requestJSON(
    `${COINGECKO_API}/search?query=${encodeURIComponent(query)}`
  );

  const searchCoins = Array.isArray(result?.coins)
    ? result.coins
    : [];

  if (!searchCoins.length) return [];

  const ids = searchCoins
    .slice(0, 30)
    .map((coin) => coin.id)
    .filter(Boolean);

  if (!ids.length) return [];

  const marketUrl =
    `${COINGECKO_API}/coins/markets` +
    `?vs_currency=usd` +
    `&ids=${encodeURIComponent(ids.join(','))}` +
    `&order=market_cap_desc` +
    `&per_page=100` +
    `&page=1` +
    `&sparkline=false` +
    `&price_change_percentage=24h`;

  const markets = await requestJSON(marketUrl);

  if (!Array.isArray(markets)) return [];

  return markets
    .filter((coin) =>
      numberOrNull(coin.current_price) !== null
    )
    .map((coin) => normalizeCoin(coin, 'coingecko'));
}

// جستجوی ارز بر اساس نام، نماد و آدرس
export async function searchMarketAssets(query) {
  const search = String(query || '').trim();

  if (!search) return [];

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

      return sortByLiquidity(exact)
        .slice(0, 20)
        .map(normalizeDexPair);
    } catch (error) {
      console.warn('Contract search unavailable:', error);
      return [];
    }
  }

  const results = await Promise.allSettled([
    searchCoinGecko(search),
    searchDexScreener(search),
  ]);

  const geckoCoins =
    results[0].status === 'fulfilled'
      ? results[0].value
      : [];

  const dexCoins =
    results[1].status === 'fulfilled'
      ? results[1].value
      : [];

  if (results.every((item) => item.status === 'rejected')) {
    throw new Error('Search services unavailable');
  }

  const combined = removeDuplicates([
    ...geckoCoins,
    ...dexCoins,
  ]);

  return sortSearchResults(combined, search).slice(0, 50);
}

// جزئیات توکن از DexScreener
async function fetchDexDetails(coin) {
  const address = coin.contractAddress || coin.tokenAddress;

  if (!address) return coin;

  const url =
    `${DEXSCREENER_API}/tokens/` +
    `${encodeURIComponent(address)}`;

  const result = await requestJSON(url);

  const pairs = Array.isArray(result?.pairs)
    ? result.pairs
    : [];

  const chain = String(coin.chainId || '').toLowerCase();
  const tokenAddress = String(address).toLowerCase();

  const matchingPairs = pairs.filter((pair) => {
    const sameChain =
      !chain ||
      String(pair.chainId || '').toLowerCase() === chain;

    const sameToken =
      String(pair.baseToken?.address || '').toLowerCase() ===
      tokenAddress;

    return sameChain && sameToken;
  });

  const pair = sortByLiquidity(matchingPairs)[0];

  if (!pair) return coin;

    const normalized = normalizeDexPair(pair);

  const isSmartGlobalSgt =
    String(pair.chainId || '').toLowerCase() === 'bsc' &&
    String(pair.baseToken?.address || address).toLowerCase() ===
      '0x227c706300ad4df617358e51de443c6dc466353e';

  return {
    ...coin,
    ...normalized,

    name: pair.baseToken?.name || coin.name,

    symbol: String(
      pair.baseToken?.symbol || coin.symbol
    ).toUpperCase(),

    contractAddress:
      pair.baseToken?.address || address,

    tokenAddress:
      pair.baseToken?.address || address,

    ...(isSmartGlobalSgt ? {
      total_supply: 20000000,
      max_supply: 20000000,
      description:
        'SmartGlobalToken (SGT) توکن اکوسیستم Smart Global روی شبکه BNB Smart Chain است. حداکثر عرضه ثابت اعلام‌شده برای این قرارداد ۲۰٬۰۰۰٬۰۰۰ SGT است.',
    } : {}),

    high_24h: coin.high_24h ?? null,
    low_24h: coin.low_24h ?? null,
  };
}

// جزئیات ارز از CoinGecko
async function fetchCoinGeckoDetails(coin) {
  const id = coin.coinId || coin.id;

  if (!id) return coin;

  const url =
    `${COINGECKO_API}/coins/${encodeURIComponent(id)}` +
    '?localization=false' +
    '&tickers=false' +
    '&market_data=true' +
    '&community_data=false' +
    '&developer_data=false';

  const result = await requestJSON(url);
  const market = result.market_data || {};
  const links = result.links || {};

  const platformEntry = Object.entries(
    result.platforms || {}
  ).find(([, address]) =>
    typeof address === 'string' && address.trim()
  );

  const chainId = platformEntry?.[0] || '';
  const contractAddress = platformEntry?.[1] || '';

  return {
    ...coin,

    name: result.name || coin.name,

    symbol: String(
      result.symbol || coin.symbol
    ).toUpperCase(),

    image: result.image?.large || coin.image,

    current_price:
      numberOrNull(market.current_price?.usd) ??
      coin.current_price,

    market_cap:
      numberOrNull(market.market_cap?.usd) ??
      coin.market_cap,

    fully_diluted_valuation:
      numberOrNull(market.fully_diluted_valuation?.usd) ??
      coin.fully_diluted_valuation,

    total_volume:
      numberOrNull(market.total_volume?.usd) ??
      coin.total_volume,

    high_24h:
      numberOrNull(market.high_24h?.usd) ??
      coin.high_24h,

    low_24h:
      numberOrNull(market.low_24h?.usd) ??
      coin.low_24h,

    price_change_percentage_24h:
      numberOrNull(market.price_change_percentage_24h) ??
      coin.price_change_percentage_24h,

    circulating_supply:
      numberOrNull(market.circulating_supply) ??
      coin.circulating_supply,

    total_supply:
      numberOrNull(market.total_supply) ??
      coin.total_supply,

    max_supply:
      numberOrNull(market.max_supply) ??
      coin.max_supply,

    ath: numberOrNull(market.ath?.usd),
    atl: numberOrNull(market.atl?.usd),

    ath_change_percentage:
      numberOrNull(market.ath_change_percentage?.usd),

    atl_change_percentage:
      numberOrNull(market.atl_change_percentage?.usd),

    homepage:
      Array.isArray(links.homepage)
        ? links.homepage.find(Boolean) || ''
        : '',

    blockchain_sites:
      Array.isArray(links.blockchain_site)
        ? links.blockchain_site
        : [],

    description:
      result.description?.en ||
      result.description?.fa ||
      '',

    chainId: chainId || coin.chainId || '',
    network: getNetworkName(chainId || coin.chainId),

    contractAddress:
      contractAddress || coin.contractAddress || '',

    tokenAddress:
      contractAddress || coin.tokenAddress || '',

    explorerUrl:
      links.blockchain_site?.find(Boolean) || '',

    last_updated:
      result.last_updated || coin.last_updated,

    source: 'coingecko',
    dataSource: 'CoinGecko',
  };
}

// جزئیات ارز از CoinCap
async function fetchCoinCapDetails(coin) {
  const id = coin.coinId || coin.id;

  if (!id) return coin;

  const result = await requestJSON(
    `${COINCAP_API}/assets/${encodeURIComponent(id)}`
  );

  const data = result?.data;

  if (!data) return coin;

  return {
    ...coin,

    name: data.name || coin.name,

    symbol: String(
      data.symbol || coin.symbol
    ).toUpperCase(),

    current_price:
      numberOrNull(data.priceUsd) ??
      coin.current_price,

    market_cap:
      numberOrNull(data.marketCapUsd) ??
      coin.market_cap,

    total_volume:
      numberOrNull(data.volumeUsd24Hr) ??
      coin.total_volume,

    price_change_percentage_24h:
      numberOrNull(data.changePercent24Hr) ??
      coin.price_change_percentage_24h,

    circulating_supply:
      numberOrNull(data.supply) ??
      coin.circulating_supply,

    max_supply:
      numberOrNull(data.maxSupply) ??
      coin.max_supply,

    market_cap_rank:
      numberOrNull(data.rank) ??
      coin.market_cap_rank,

    source: 'coincap',
    dataSource: 'CoinCap',
  };
}

// جزئیات ارز با حافظه موقت
export async function fetchCoinMarket(coin) {
  if (!coin) {
    throw new Error('Coin is required');
  }

  const source = String(
    coin.source || coin.dataSource || ''
  ).toLowerCase();

  const kind = String(coin.kind || '').toLowerCase();

  const isDex =
    source === 'dexscreener' ||
    source === 'dexscreener' ||
    kind === 'dex';

  const isCoinCap =
    source === 'coincap' ||
    kind === 'coincap';

  const isBinance =
    source === 'binance' ||
    kind === 'binance';

  const address =
    coin.contractAddress ||
    coin.tokenAddress ||
    '';

  const cacheKey = isDex
    ? `dex:${String(coin.chainId || '').toLowerCase()}:${String(address).toLowerCase()}`
    : `${isCoinCap ? 'coincap' : isBinance ? 'binance' : 'coingecko'}:${String(coin.coinId || coin.id || coin.symbol).toLowerCase()}`;

  const cached = detailCache.get(cacheKey);

  if (cached && Date.now() - cached.time < CACHE_TIME) {
    return { ...cached.data };
  }

  try {
    let details;

    if (isDex) {
      details = await fetchDexDetails(coin);
    } else if (isCoinCap) {
      details = await fetchCoinCapDetails(coin);
    } else if (isBinance) {
      // اطلاعات Binance را بدون درخواست اشتباه CoinGecko نگه می‌داریم.
      details = { ...coin };
    } else {
      details = await fetchCoinGeckoDetails(coin);
    }

    detailCache.set(cacheKey, {
      time: Date.now(),
      data: details,
    });

    return details;
  } catch (error) {
    console.warn('Coin details unavailable:', error);
    return { ...coin };
  }
}

// مرتب‌سازی بازار
export function sortMarketAssets(
  coins = [],
  sortBy = 'market_cap'
) {
  const list = [...coins];

  const fields = {
    market_cap: 'market_cap',
    price: 'current_price',
    change: 'price_change_percentage_24h',
    volume: 'total_volume',
    liquidity: 'liquidity',
  };

  if (sortBy === 'name') {
    return list.sort((a, b) =>
      String(a.name || '').localeCompare(
        String(b.name || '')
      )
    );
  }

  const field = fields[sortBy] || 'market_cap';

  return list.sort((a, b) => {
    const av = numberOrNull(a[field]);
    const bv = numberOrNull(b[field]);

    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;

    return bv - av;
  });
}

// نام شبکه
export function getNetworkName(network) {
  const key = String(network || '').toLowerCase();

  return NETWORKS[key] || key.toUpperCase() || 'Unknown';
}

// لینک مرورگر بلاک‌چین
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
