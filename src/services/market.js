
const API = 'https://api.coingecko.com/api/v3';
const DEX_API = 'https://api.dexscreener.com/latest/dex';
const PAPRIKA_API = 'https://api.coinpaprika.com/v1';
const BINANCE_API = 'https://data-api.binance.vision/api/v3';

const PEPE_ETH_ADDRESS =
  '0x6982508145454Ce325dDbE47a25d4ec3d2311933';

const PAGE_SIZE = 100;
const DETAILS_CACHE_TTL_MS = 60 * 1000;
const detailsCache = new Map();
const detailsRequests = new Map();

const EXPLORERS = {
  ethereum: 'https://etherscan.io/token/',
  bsc: 'https://bscscan.com/token/',
  'binance-smart-chain': 'https://bscscan.com/token/',
  polygon: 'https://polygonscan.com/token/',
  arbitrum: 'https://arbiscan.io/token/',
  optimism: 'https://optimistic.etherscan.io/token/',
  base: 'https://basescan.org/token/',
  avalanche: 'https://snowtrace.io/token/',
  solana: 'https://solscan.io/token/',
  fantom: 'https://ftmscan.com/token/',
  tron: 'https://tronscan.org/#/token20/'
};

const PAPRIKA_IDS = {
  bitcoin: 'btc-bitcoin',
  ethereum: 'eth-ethereum',
  binancecoin: 'bnb-binance-coin',
  solana: 'sol-solana',
  ripple: 'xrp-xrp',
  tron: 'trx-tron'
};

function isAddress(value) {
  return /^0x[a-fA-F0-9]{40}$/.test(
    String(value || '').trim()
  );
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function explorerUrl(chainId, address) {
  if (!address) return '';

  const chain = String(chainId || '').toLowerCase();
  const base = EXPLORERS[chain];

  if (!base) return '';

  return base + encodeURIComponent(address);
}

// دریافت عرضه کل توکن از GeckoTerminal
async function fetchGeckoTerminalTotalSupply(chainId, address) {
  const networks = {
    bsc: 'bsc',
    'binance-smart-chain': 'bsc',
    ethereum: 'eth',
    polygon: 'polygon_pos',
    arbitrum: 'arbitrum',
    optimism: 'optimism',
    base: 'base',
    avalanche: 'avax',
        solana: 'solana',
    fantom: 'ftm',
    pulsechain: 'pulsechain'
  };

  const network = networks[
    String(chainId || '').toLowerCase()
  ];

  if (!network || !address) return null;

  try {
    const data = await getJSON(
      `https://api.geckoterminal.com/api/v2/networks/${network}/tokens/${encodeURIComponent(address)}`
    );

    const supply = toNumber(
      data?.data?.attributes?.total_supply
    );

    return supply !== null && supply > 0
      ? supply
      : null;
  } catch (error) {
    console.warn('GeckoTerminal supply unavailable:', error);
    return null;
  }
}

async function getJSON(url, timeoutMs = 18000) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeoutMs
  );

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        Accept: 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('زمان پاسخ‌گویی منبع اطلاعات تمام شد');
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// تبدیل اطلاعات CoinGecko به ساختار مشترک
function normalizeCoinGecko(coin) {
  const coinId = String(coin.id || '').toLowerCase();
  const isNativeBnb = coinId === 'binancecoin';

  return {
    ...coin,
    isNative: isNativeBnb,
    chainId: isNativeBnb ? 'bsc' : coin.chainId || '',
    tokenAddress: isNativeBnb ? '' : coin.tokenAddress || '',
    contractAddress: isNativeBnb ? '' : coin.contractAddress || '',

    id: coin.id,
    kind: 'coingecko',
    source: 'CoinGecko',
    dataSource: 'CoinGecko',

    name: coin.name,
    symbol: coin.symbol,
    image: coin.image || '',

    current_price: toNumber(coin.current_price),
    market_cap: toNumber(coin.market_cap),
    fully_diluted_valuation:
      toNumber(coin.fully_diluted_valuation),
    total_volume: toNumber(coin.total_volume),

    price_change_percentage_24h:
      toNumber(coin.price_change_percentage_24h),

    high_24h: toNumber(coin.high_24h),
    low_24h: toNumber(coin.low_24h),

    circulating_supply:
      toNumber(coin.circulating_supply),

    total_supply: toNumber(coin.total_supply),
    max_supply: toNumber(coin.max_supply),

    ath: toNumber(coin.ath),
    atl: toNumber(coin.atl),

    market_cap_rank:
      toNumber(coin.market_cap_rank),

    sparkline_in_7d:
      coin.sparkline_in_7d || null,

    network: isNativeBnb ? 'BNB Smart Chain' : 'CoinGecko',
    explorerUrl: isNativeBnb ? 'https://bscscan.com/' : coin.explorerUrl || '',
    coinId: coin.id
  };
}

// دریافت بازار از CoinGecko
async function fetchCoinGeckoMarket(page = 1) {
  const safePage = Math.max(1, Number(page) || 1);

  const url =
    `${API}/coins/markets` +
    `?vs_currency=usd` +
    `&order=market_cap_desc` +
    `&per_page=${PAGE_SIZE}` +
    `&page=${safePage}` +
    `&sparkline=true` +
    `&price_change_percentage=24h`;

  const data = await getJSON(url);

  if (!Array.isArray(data) || !data.length) {
    throw new Error('CoinGecko اطلاعاتی برنگرداند');
  }

  return data.map(normalizeCoinGecko);
}

// منبع جایگزین بازار: CoinPaprika
async function fetchPaprikaMarket(page = 1) {
  const safePage = Math.max(1, Number(page) || 1);
  const start = (safePage - 1) * PAGE_SIZE + 1;

  const data = await getJSON(
    `${PAPRIKA_API}/tickers?quotes=USD&limit=${PAGE_SIZE}&start=${start}`
  );

  if (!Array.isArray(data) || !data.length) {
    throw new Error('CoinPaprika اطلاعاتی برنگرداند');
  }

  return data.map((coin, index) => ({
    id: `paprika:${coin.id}`,
    coinId: coin.id,
    kind: 'paprika',

    name: coin.name,
    symbol: coin.symbol,
    image: '',

    current_price: toNumber(coin.quotes?.USD?.price),
    market_cap: toNumber(coin.quotes?.USD?.market_cap),
    fully_diluted_valuation: null,
    total_volume: toNumber(coin.quotes?.USD?.volume_24h),

    price_change_percentage_24h:
      toNumber(coin.quotes?.USD?.percent_change_24h),

    high_24h: null,
    low_24h: null,

    circulating_supply: toNumber(coin.circulating_supply),
    total_supply: toNumber(coin.total_supply),
    max_supply: toNumber(coin.max_supply),

    market_cap_rank: toNumber(coin.rank) || start + index,

    sparkline_in_7d: null,

    source: 'CoinPaprika',
    dataSource: 'CoinPaprika',
    network: 'CoinPaprika'
  }));
}

// منبع جایگزین بازار: Binance
async function fetchBinanceMarket() {
  const data = await getJSON(
    `${BINANCE_API}/ticker/24hr`
  );

  if (!Array.isArray(data)) {
    throw new Error('Binance اطلاعاتی برنگرداند');
  }

  const rows = data
    .filter(item =>
      item.symbol.endsWith('USDT') &&
      Number(item.lastPrice) > 0
    )
    .sort((a, b) =>
      Number(b.quoteVolume) - Number(a.quoteVolume)
    )
    .slice(0, 100);

  return rows.map((item, index) => {
    const symbol = item.symbol.replace(/USDT$/, '');

    return {
      id: `binance:${item.symbol}`,
      kind: 'binance',

      name: symbol,
      symbol,
      image: '',

      current_price: toNumber(item.lastPrice),

      market_cap: null,
      fully_diluted_valuation: null,
      total_volume: toNumber(item.quoteVolume),

      price_change_percentage_24h:
        toNumber(item.priceChangePercent),

      high_24h: toNumber(item.highPrice),
      low_24h: toNumber(item.lowPrice),

      market_cap_rank: index + 1,

      circulating_supply: null,
      total_supply: null,
      max_supply: null,

      sparkline_in_7d: null,

      dataSource: 'Binance',
      source: 'Binance',
      network: 'Binance'
    };
  });
}

// دریافت بازار و مشخص‌کردن منبع اطلاعات
export async function fetchMarketCoins(page = 1) {
  try {
    const data = await fetchCoinGeckoMarket(page);
    return data.map(item => ({
      ...item,
      dataSource: 'CoinGecko'
    }));
  } catch (coinGeckoError) {
    if (Number(page) !== 1) {
      throw coinGeckoError;
    }

    const errors = [
      coinGeckoError?.message || 'CoinGecko unavailable'
    ];

    try {
      const data = await fetchPaprikaMarket(page);
      return data.map(item => ({
        ...item,
        dataSource: 'CoinPaprika'
      }));
    } catch (error) {
      errors.push(error?.message || 'CoinPaprika unavailable');
    }

    try {
      const data = await fetchBinanceMarket();
      return data.map(item => ({
        ...item,
        dataSource: 'Binance'
      }));
    } catch (error) {
      errors.push(error?.message || 'Binance unavailable');
    }

    throw new Error(
      'هیچ منبع قیمت در دسترس نیست. ' +
      errors.join(' | ')
    );
  }
}

// دریافت صفحه بعدی بازار
export async function fetchMoreMarketCoins(page = 2) {
  try {
    return await fetchCoinGeckoMarket(page);
  } catch (coinGeckoError) {
    try {
      return await fetchPaprikaMarket(page);
    } catch (paprikaError) {
      return [];
    }
  }
}

// جستجوی CoinGecko
async function searchCoinGecko(query) {
  if (isAddress(query)) return [];

  const data = await getJSON(
    `${API}/search?query=${encodeURIComponent(query)}`
  );

  const coins = Array.isArray(data.coins)
    ? data.coins
    : [];

  if (!coins.length) return [];

  const ids = coins
    .map(coin => coin.id)
    .filter(Boolean);

  let marketMap = new Map();

  try {
    const marketData = await getJSON(
      `${API}/coins/markets` +
      `?vs_currency=usd` +
      `&ids=${encodeURIComponent(ids.slice(0, 100).join(','))}` +
      `&sparkline=true` +
      `&price_change_percentage=24h`
    );

    if (Array.isArray(marketData)) {
      marketMap = new Map(
        marketData.map(coin => [coin.id, coin])
      );
    }
  } catch (error) {
    // اگر قیمت پیدا نشود، نتیجه بدون قیمت نمایش داده نمی‌شود.
  }

  return coins.map(coin => {
    const market = marketMap.get(coin.id) || {};

    return {
      ...normalizeCoinGecko({
        ...market,
        id: coin.id,
        name: coin.name,
        symbol: coin.symbol,
        image: market.image || coin.thumb || '',
        market_cap_rank:
          market.market_cap_rank ||
          coin.market_cap_rank ||
          null
      }),

      id: `cg:${coin.id}`,
      kind: 'coingecko',
      coinId: coin.id,
      source: 'CoinGecko'
    };
  });
}

// جستجوی CoinPaprika برای پیدا کردن شناسه درست ارز
async function searchPaprikaCoin(query) {
  const cleanQuery = String(query || '').trim();

  if (!cleanQuery || isAddress(cleanQuery)) {
    return null;
  }

  const knownId = PAPRIKA_IDS[cleanQuery.toLowerCase()];

  if (knownId) {
    return knownId;
  }

  const data = await getJSON(
    `${PAPRIKA_API}/search/?q=${encodeURIComponent(cleanQuery)}` +
    `&c=currencies&limit=10`
  );

  const currencies = Array.isArray(data.currencies)
    ? data.currencies
    : [];

  const q = cleanQuery.toLowerCase();

  const matches = currencies.filter(coin =>
    String(coin.symbol || '').toLowerCase() === q
  );

  const exactName = matches.find(coin =>
    String(coin.name || '').toLowerCase() === q
  );

  if (exactName) return exactName.id;

  if (matches.length === 1) return matches[0].id;

  return null;
}

// دریافت پروفایل رسمی ارز از CoinPaprika
async function fetchPaprikaProfile(coinId) {
  if (!coinId) return null;

  const data = await getJSON(
    `${PAPRIKA_API}/coins/${encodeURIComponent(coinId)}`
  );

  const links = Array.isArray(data.links)
    ? data.links
    : [];

  const websiteLink = links.find(item =>
    item.type === 'website' &&
    Array.isArray(item.links) &&
    item.links.length
  );

  const homepage =
    websiteLink?.links?.find(Boolean) || '';

  return {
    description:
      typeof data.description === 'string'
        ? data.description
        : '',

    homepage,

    whitepaper:
      links.find(item => item.type === 'whitepaper')
        ?.links?.find(Boolean) || '',

    paprikaId: data.id || coinId
  };
}

// دریافت مستقیم ارزهای اصلی در صورت نبودن در نتیجه جستجو
async function fetchCanonicalSearchCoin(coinId) {
  const url =
    `${API}/coins/markets` +
    `?vs_currency=usd` +
    `&ids=${encodeURIComponent(coinId)}` +
    `&sparkline=true` +
    `&price_change_percentage=24h`;

  const data = await getJSON(url);

  if (!Array.isArray(data)) return null;

  const coin = data.find(item => item.id === coinId);

  if (!coin || !(Number(coin.current_price) > 0)) {
    return null;
  }

  return {
    ...normalizeCoinGecko(coin),
    id: `cg:${coinId}`,
    kind: 'coingecko',
    coinId,
    source: 'CoinGecko',
    dataSource: 'CoinGecko'
  };
}

// جستجوی توکن و قرارداد در DexScreener
async function searchDexScreener(query) {
  const cleanQuery = String(query || '').trim();
  const addressQuery = isAddress(cleanQuery);

  const endpoint = addressQuery
    ? `${DEX_API}/tokens/${encodeURIComponent(cleanQuery)}`
    : `${DEX_API}/search?q=${encodeURIComponent(cleanQuery)}`;

  const data = await getJSON(endpoint);

  const pairs = Array.isArray(data.pairs)
    ? data.pairs
    : [];

  const q = cleanQuery.toLowerCase();

  return pairs
    .filter(pair => {
      const address = String(
        pair.baseToken?.address || ''
      ).toLowerCase();

      const symbol = String(
        pair.baseToken?.symbol || ''
      ).trim().toLowerCase();

      const name = String(
        pair.baseToken?.name || ''
      ).trim().toLowerCase();

      const price = toNumber(pair.priceUsd);
      const liquidity = toNumber(pair.liquidity?.usd) || 0;
      const volume = toNumber(pair.volume?.h24) || 0;

      if (!address || !price || price <= 0) return false;

      if (addressQuery) {
        return address === q;
      }

      if (symbol !== q && name !== q && !name.includes(q)) {
        return false;
      }

      if (symbol === q) return true;

      return liquidity >= 10000 && volume >= 1000;
    })
    .map(pair => {
      const address = pair.baseToken.address;
      const chain = pair.chainId || 'unknown';

      return {
        id: `dex:${chain}:${address.toLowerCase()}`,

        kind: 'dex',
        source: 'DexScreener',
        dataSource: 'DexScreener',

        name: pair.baseToken?.name || 'Unknown',
        symbol: pair.baseToken?.symbol || '',

        image: pair.info?.imageUrl || '',

        current_price: toNumber(pair.priceUsd),

        price_change_percentage_24h:
          toNumber(pair.priceChange?.h24),

        market_cap: toNumber(pair.marketCap),
        fully_diluted_valuation: toNumber(pair.fdv),
        total_volume: toNumber(pair.volume?.h24),
        liquidity: toNumber(pair.liquidity?.usd),

        high_24h: null,
        low_24h: null,

        circulating_supply: null,
        total_supply: null,
        max_supply: null,

        chainId: chain,
        network: chain,

        tokenAddress: address,
        pairAddress: pair.pairAddress || '',

        dexUrl: pair.url || '',
        explorerUrl: explorerUrl(chain, address),

        pairCreatedAt: toNumber(pair.pairCreatedAt),

        sparkline_in_7d: null
      };
    });
}

// حذف تکرار توکن‌ها
function removeDuplicates(items, query = '') {
  const unique = new Map();

  const q = String(query || '')
    .trim()
    .toLowerCase();

  for (const item of items) {
    const address = item.tokenAddress?.toLowerCase();

    const key = address
      ? `${String(item.chainId).toLowerCase()}:${address}`
      : item.coinId
        ? `cg:${item.coinId}`
        : item.id;

    const previous = unique.get(key);

    if (!previous) {
      unique.set(key, item);
      continue;
    }

    const newLiquidity = Number(item.liquidity) || 0;
    const oldLiquidity = Number(previous.liquidity) || 0;

    if (newLiquidity > oldLiquidity) {
      unique.set(key, item);
    }
  }

  return [...unique.values()].sort((a, b) => {
    const aAddress = a.tokenAddress?.toLowerCase();
    const bAddress = b.tokenAddress?.toLowerCase();

    if (aAddress === q && bAddress !== q) return -1;
    if (bAddress === q && aAddress !== q) return 1;

    const aExact =
      a.name?.toLowerCase() === q ||
      a.symbol?.toLowerCase() === q;

    const bExact =
      b.name?.toLowerCase() === q ||
      b.symbol?.toLowerCase() === q;

    if (aExact && !bExact) return -1;
    if (bExact && !aExact) return 1;

    if (q === 'pepe') {
      if (a.coinId === 'pepe' && b.coinId !== 'pepe') return -1;
      if (b.coinId === 'pepe' && a.coinId !== 'pepe') return 1;
    }

    const aRank = Number(a.market_cap_rank) || Infinity;
    const bRank = Number(b.market_cap_rank) || Infinity;

    if (aRank !== bRank) return aRank - bRank;

    return (
      (Number(b.liquidity) || 0) -
      (Number(a.liquidity) || 0)
    );
  });
}

// جستجوی هم‌زمان در CoinGecko و DexScreener
export async function searchMarketAssets(query) {
  const q = String(query || '').trim();

  if (!q) return [];

  const addressQuery = isAddress(q);

  const results = await Promise.allSettled([
    addressQuery ? Promise.resolve([]) : searchCoinGecko(q),
    searchDexScreener(q)
  ]);

  let coins =
    results[0].status === 'fulfilled'
      ? results[0].value
      : [];

  const tokens =
    results[1].status === 'fulfilled'
      ? results[1].value
      : [];

  if (results.every(result => result.status === 'rejected')) {
    throw new Error('سرویس‌های جستجو در دسترس نیستند');
  }

  let paprikaCoin = null;

  // اگر CoinGecko نتیجه نداشت، شناسه ارز را از CoinPaprika پیدا کن.
  if (!addressQuery && !coins.some(coin =>
    Number(coin.current_price) > 0
  )) {
    try {
      const paprikaId = await searchPaprikaCoin(q);

      if (paprikaId) {
        const data = await getJSON(
          `${PAPRIKA_API}/tickers/${encodeURIComponent(paprikaId)}?quotes=USD`
        );

        if (data && Number(data.quotes?.USD?.price) > 0) {
          paprikaCoin = {
            id: `paprika:${data.id}`,
            coinId: data.id,
            kind: 'paprika',

            name: data.name,
            symbol: data.symbol,
            image: '',

            current_price: toNumber(data.quotes?.USD?.price),
            market_cap: toNumber(data.quotes?.USD?.market_cap),
            fully_diluted_valuation: null,
            total_volume: toNumber(data.quotes?.USD?.volume_24h),

            price_change_percentage_24h:
              toNumber(data.quotes?.USD?.percent_change_24h),

            high_24h: null,
            low_24h: null,

            circulating_supply: toNumber(data.circulating_supply),
            total_supply: toNumber(data.total_supply),
            max_supply: toNumber(data.max_supply),

            market_cap_rank: toNumber(data.rank),

            sparkline_in_7d: null,

            source: 'CoinPaprika',
            dataSource: 'CoinPaprika',
            network: 'CoinPaprika'
          };
        }
      }
    } catch (error) {
      console.warn('CoinPaprika search unavailable:', error);
    }
  }

  const canonicalIds = {
    bnb: 'binancecoin',
    binance: 'binancecoin',
    'binance coin': 'binancecoin',
    btc: 'bitcoin',
    bitcoin: 'bitcoin',
    eth: 'ethereum',
    ethereum: 'ethereum'
  };

  const canonicalId = canonicalIds[q.toLowerCase()];
  let canonicalCoin = null;

  if (
    canonicalId &&
    !coins.some(coin =>
      coin.kind === 'coingecko' && coin.coinId === canonicalId
    )
  ) {
    try {
      canonicalCoin = await fetchCanonicalSearchCoin(canonicalId);
    } catch (error) {
      console.warn('Canonical coin search unavailable:', error);
    }
  }

  const pricedCoins = coins.filter(coin =>
    Number.isFinite(Number(coin.current_price)) &&
    Number(coin.current_price) > 0
  );

  const assets = removeDuplicates(
    [
      ...pricedCoins,
      ...(canonicalCoin ? [canonicalCoin] : []),
      ...(paprikaCoin ? [paprikaCoin] : []),
      ...tokens
    ],
    q
  );

  if (canonicalId) {
    assets.sort((a, b) => {
      const aCanonical =
        a.kind === 'coingecko' && a.coinId === canonicalId;

      const bCanonical =
        b.kind === 'coingecko' && b.coinId === canonicalId;

      if (aCanonical && !bCanonical) return -1;
      if (bCanonical && !aCanonical) return 1;

      return 0;
    });
  }

  return assets.slice(0, addressQuery ? 30 : 40);
}

// دریافت جزئیات CoinGecko
async function fetchCoinGeckoDetails(asset) {
  const data = await getJSON(
    `${API}/coins/${encodeURIComponent(asset.coinId)}` +
    `?localization=false` +
    `&tickers=false` +
    `&market_data=true` +
    `&community_data=false` +
    `&developer_data=false` +
    `&sparkline=true`
  );

  const market = data.market_data || {};
  const links = data.links || {};
  const platforms = data.platforms || {};

  const canonicalCoinId = String(asset.coinId || asset.id || '')
    .toLowerCase()
    .replace(/^cg:/, '')
    .replace(/^coingecko:/, '');

  const isNativeBnb = canonicalCoinId === 'binancecoin';

  const contractEntry = Object.entries(platforms).find(
    ([, address]) =>
      typeof address === 'string' && address.trim()
  );

  const selectedAddress =
    asset.tokenAddress ||
    asset.contractAddress ||
    '';

  const selectedChain =
    asset.chainId ||
    '';

  const contractChain =
    selectedAddress
      ? selectedChain
      : contractEntry?.[0] || selectedChain;

  const contractAddress =
    selectedAddress ||
    contractEntry?.[1] ||
    '';

  const sparkline = market.sparkline_7d?.price;

  const description =
    typeof data.description?.en === 'string'
      ? data.description.en
      : '';

  const homepage =
    Array.isArray(links.homepage)
      ? links.homepage.find(Boolean) || ''
      : '';

  let officialProfile = null;

  // اگر توضیحات یا وب‌سایت خالی باشد، CoinPaprika را بررسی کن.
  if (!description || !homepage) {
    try {
      const paprikaId =
        PAPRIKA_IDS[canonicalCoinId] ||
        await searchPaprikaCoin(asset.symbol || asset.name);

      if (paprikaId) {
        officialProfile = await fetchPaprikaProfile(paprikaId);
      }
    } catch (error) {
      console.warn('CoinPaprika profile unavailable:', error);
    }
  }

  return {
    ...asset,
    isNative: isNativeBnb,

    name: data.name || asset.name,
    symbol: data.symbol || asset.symbol,

    image:
      data.image?.large ||
      data.image?.small ||
      asset.image,

    current_price:
      toNumber(market.current_price?.usd) ??
      asset.current_price ?? null,

    market_cap:
      toNumber(market.market_cap?.usd) ??
      asset.market_cap ?? null,

    fully_diluted_valuation:
      toNumber(market.fully_diluted_valuation?.usd) ??
      asset.fully_diluted_valuation ?? null,

    total_volume:
      toNumber(market.total_volume?.usd) ??
      asset.total_volume ?? null,

    price_change_percentage_24h:
      toNumber(market.price_change_percentage_24h) ??
      asset.price_change_percentage_24h ?? null,

    high_24h:
      toNumber(market.high_24h?.usd) ??
      asset.high_24h ?? null,

    low_24h:
      toNumber(market.low_24h?.usd) ??
      asset.low_24h ?? null,

    ath:
      toNumber(market.ath?.usd) ??
      asset.ath ?? null,

    atl:
      toNumber(market.atl?.usd) ??
      asset.atl ?? null,

    circulating_supply:
      toNumber(market.circulating_supply) ??
      asset.circulating_supply ?? null,

    total_supply:
      toNumber(market.total_supply) ??
      asset.total_supply ?? null,

    max_supply:
      toNumber(market.max_supply) ??
      asset.max_supply ?? null,

    sparkline_in_7d:
      Array.isArray(sparkline)
        ? { price: sparkline }
        : asset.sparkline_in_7d,

    market_cap_rank:
      toNumber(data.market_cap_rank) ??
      asset.market_cap_rank ?? null,

    description:
      description ||
      officialProfile?.description ||
      '',

    homepage:
      homepage ||
      officialProfile?.homepage ||
      '',

    whitepaper:
      links.whitepaper ||
      officialProfile?.whitepaper ||
      '',

    chainId: isNativeBnb
      ? 'bsc'
      : contractChain,

    network: isNativeBnb
      ? 'BNB Smart Chain'
      : selectedAddress
        ? asset.network || getNetworkName(contractChain)
        : contractChain
          ? getNetworkName(contractChain)
          : asset.network || '',

    tokenAddress: isNativeBnb ? '' : contractAddress,
    contractAddress: isNativeBnb ? '' : contractAddress,

    explorerUrl: isNativeBnb
      ? 'https://bscscan.com/'
      : selectedAddress
        ? explorerUrl(contractChain, contractAddress) || asset.explorerUrl || ''
        : links.blockchain_site?.find(Boolean) ||
          explorerUrl(contractChain, contractAddress) ||
          asset.explorerUrl ||
          '',

    source: 'CoinGecko',
    dataSource: 'CoinGecko'
  };
}

// دریافت پروفایل و جزئیات CoinPaprika
async function fetchPaprikaDetails(asset) {
  const coinId = asset.coinId ||
    await searchPaprikaCoin(asset.symbol || asset.name);

  if (!coinId) return asset;

  const [tickerResult, profileResult] = await Promise.allSettled([
    getJSON(
      `${PAPRIKA_API}/tickers/${encodeURIComponent(coinId)}?quotes=USD`
    ),
    fetchPaprikaProfile(coinId)
  ]);

  const ticker =
    tickerResult.status === 'fulfilled'
      ? tickerResult.value
      : null;

  const profile =
    profileResult.status === 'fulfilled'
      ? profileResult.value
      : null;

  const quote = ticker?.quotes?.USD || {};

  return {
    ...asset,

    name: ticker?.name || asset.name,
    symbol: ticker?.symbol || asset.symbol,

    current_price:
      toNumber(quote.price) ?? asset.current_price,

    market_cap:
      toNumber(quote.market_cap) ?? asset.market_cap,

    total_volume:
      toNumber(quote.volume_24h) ?? asset.total_volume,

    price_change_percentage_24h:
      toNumber(quote.percent_change_24h) ??
      asset.price_change_percentage_24h,

    circulating_supply:
      toNumber(ticker?.circulating_supply) ??
      asset.circulating_supply,

    total_supply:
      toNumber(ticker?.total_supply) ??
      asset.total_supply,

    max_supply:
      toNumber(ticker?.max_supply) ??
      asset.max_supply,

    market_cap_rank:
      toNumber(ticker?.rank) ??
      asset.market_cap_rank,

    description:
      profile?.description ||
      asset.description ||
      '',

    homepage:
      profile?.homepage ||
      asset.homepage ||
      '',

    whitepaper:
      profile?.whitepaper ||
      asset.whitepaper ||
      '',

    source: 'CoinPaprika',
    dataSource: 'CoinPaprika'
  };
}

// دریافت جزئیات DexScreener
async function fetchDexDetails(asset) {
  if (!asset.tokenAddress) return asset;

  const data = await getJSON(
    `${DEX_API}/tokens/${encodeURIComponent(asset.tokenAddress)}`
  );

  const pairs = Array.isArray(data.pairs)
    ? data.pairs
    : [];

  const address = asset.tokenAddress.toLowerCase();

  const matchingPairs = pairs
    .filter(pair =>
      pair.baseToken?.address?.toLowerCase() === address &&
      (!asset.chainId || pair.chainId === asset.chainId)
    )
    .sort((a, b) =>
      (Number(b.liquidity?.usd) || 0) -
      (Number(a.liquidity?.usd) || 0)
    );

  if (!matchingPairs.length) return asset;

  const pair = matchingPairs[0];

  const updated = {
    ...asset,

    name: pair.baseToken?.name || asset.name,
    symbol: pair.baseToken?.symbol || asset.symbol,

    image: pair.info?.imageUrl || asset.image,

    current_price:
      toNumber(pair.priceUsd) ?? asset.current_price,

    price_change_percentage_24h:
      toNumber(pair.priceChange?.h24) ??
      asset.price_change_percentage_24h,

    market_cap:
      toNumber(pair.marketCap) ?? asset.market_cap,

    fully_diluted_valuation:
      toNumber(pair.fdv) ??
      asset.fully_diluted_valuation,

    total_volume:
      toNumber(pair.volume?.h24) ??
      asset.total_volume,

    liquidity:
      toNumber(pair.liquidity?.usd) ??
      asset.liquidity,

    high_24h: asset.high_24h ?? null,
    low_24h: asset.low_24h ?? null,

    chainId: pair.chainId || asset.chainId,
    network: pair.chainId || asset.network,

    tokenAddress: pair.baseToken.address,

    pairAddress:
      pair.pairAddress || asset.pairAddress,

    dexUrl:
      pair.url || asset.dexUrl || '',

    explorerUrl:
      explorerUrl(pair.chainId, pair.baseToken.address),

    pairCreatedAt:
      toNumber(pair.pairCreatedAt),

    source: 'DexScreener',
    dataSource: 'DexScreener'
  };

  // اطلاعات ۲۴ ساعته قرارداد اصلی PEPE
  // اطلاعات تأییدشده SmartGlobalToken (SGT)
  const isSmartGlobalSgt =
    String(pair.chainId || '').toLowerCase() === 'bsc' &&
    address === '0x227c706300ad4df617358e51de443c6dc466353e';

  if (isSmartGlobalSgt) {
    Object.assign(updated, {
      total_supply: 20000000,
      max_supply: 20000000,
      description:
        'SmartGlobalToken (SGT) توکن اکوسیستم Smart Global روی شبکه BNB Smart Chain است. حداکثر عرضه ثابت اعلام‌شده برای این قرارداد ۲۰٬۰۰۰٬۰۰۰ SGT است.'
    });
  }

  if (
    address === PEPE_ETH_ADDRESS.toLowerCase() &&
    String(pair.chainId).toLowerCase() === 'ethereum'
  ) {
    try {
      const pepe = await getJSON(
        `${API}/coins/markets?vs_currency=usd&ids=pepe&sparkline=false`
      );

      if (Array.isArray(pepe) && pepe.length) {
        updated.high_24h =
          toNumber(pepe[0].high_24h) ?? updated.high_24h;

        updated.low_24h =
          toNumber(pepe[0].low_24h) ?? updated.low_24h;
      }
    } catch (error) {
      // مقدار قبلی حفظ می‌شود.
    }

    if (
      updated.high_24h == null ||
      updated.low_24h == null
    ) {
      try {
        const ticker = await getJSON(
          `${BINANCE_API}/ticker/24hr?symbol=PEPEUSDT`
        );

        updated.high_24h =
          updated.high_24h ?? toNumber(ticker.highPrice);

        updated.low_24h =
          updated.low_24h ?? toNumber(ticker.lowPrice);
      } catch (error) {
        // اطلاعات ساختگی نمایش داده نمی‌شود.
      }
    }
  }

  // دریافت عرضه کل از GeckoTerminal بدون تغییر عرضه قبلی
  if (
    updated.total_supply == null &&
    !isSmartGlobalSgt
  ) {
    const geckoTotalSupply =
      await fetchGeckoTerminalTotalSupply(
        pair.chainId,
        pair.baseToken.address
      );

    if (geckoTotalSupply !== null) {
      updated.total_supply = geckoTotalSupply;
    }
  }

  return updated;
}

// جزئیات ۲۴ ساعته دارایی‌های Binance
async function fetchBinanceDetails(asset) {
  const symbol = String(asset.symbol || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (!symbol) return asset;

  const result = await getJSON(
    `${BINANCE_API}/ticker/24hr?symbol=${encodeURIComponent(symbol)}USDT`
  );

  return {
    ...asset,

    current_price:
      toNumber(result.lastPrice) ?? asset.current_price,

    high_24h:
      toNumber(result.highPrice) ?? asset.high_24h,

    low_24h:
      toNumber(result.lowPrice) ?? asset.low_24h,

    total_volume:
      toNumber(result.quoteVolume) ?? asset.total_volume,

    price_change_percentage_24h:
      toNumber(result.priceChangePercent) ??
      asset.price_change_percentage_24h,

    source: 'Binance',
    dataSource: 'Binance'
  };
}

// دریافت جزئیات ارز بدون حافظه موقت
async function fetchCoinMarketUncached(asset) {
  if (asset.kind === 'coingecko') {
    try {
      const details = await fetchCoinGeckoDetails(asset);

      if (
        details.description ||
        details.homepage
      ) {
        return details;
      }

      return await fetchPaprikaDetails(details);
    } catch (error) {
      console.warn('CoinGecko details failed:', error);

      try {
        return await fetchPaprikaDetails(asset);
      } catch (paprikaError) {
        console.warn('CoinPaprika details failed:', paprikaError);
        return asset;
      }
    }
  }

  if (asset.kind === 'paprika') {
    return await fetchPaprikaDetails(asset);
  }

  if (asset.kind === 'dex') {
    return await fetchDexDetails(asset);
  }

  if (asset.kind === 'binance') {
    return await fetchBinanceDetails(asset);
  }

  return asset;
}

// دریافت جزئیات ارز با حافظه موقت ۶۰ ثانیه‌ای
export async function fetchCoinMarket(asset) {
  if (!asset) {
    throw new Error('No asset selected');
  }

  let cacheKey;

  if (asset.kind === 'coingecko') {
    cacheKey = `coingecko:${asset.coinId || asset.id || asset.symbol}`;
  } else if (asset.kind === 'dex') {
    cacheKey = `dex:${asset.chainId || ''}:${asset.tokenAddress || asset.pairAddress || asset.symbol}`;
  } else {
    cacheKey = `${asset.kind || 'asset'}:${asset.id || asset.symbol}`;
  }

  const cached = detailsCache.get(cacheKey);

  if (
    cached &&
    Date.now() - cached.time < DETAILS_CACHE_TTL_MS
  ) {
    return { ...cached.data };
  }

  if (detailsRequests.has(cacheKey)) {
    return detailsRequests.get(cacheKey);
  }

  const request = (async () => {
    try {
      const data = await fetchCoinMarketUncached(asset);

      detailsCache.set(cacheKey, {
        time: Date.now(),
        data
      });

      return data;
    } catch (error) {
      console.warn('Asset details unavailable:', error);
      return asset;
    } finally {
      detailsRequests.delete(cacheKey);
    }
  })();

  detailsRequests.set(cacheKey, request);
  return request;
}

// مرتب‌سازی بازار
export function sortMarketAssets(items, sortBy = 'market_cap') {
  const rows = [...(items || [])];

  const fields = {
    price: 'current_price',
    change: 'price_change_percentage_24h',
    market_cap: 'market_cap',
    volume: 'total_volume',
    liquidity: 'liquidity'
  };

  const field = fields[sortBy] || 'market_cap';

  return rows.sort((a, b) => {
    const av = toNumber(a[field]);
    const bv = toNumber(b[field]);

    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;

    return bv - av;
  });
}

// نام شبکه‌های شناخته‌شده
export function getNetworkName(chainId) {
  const names = {
    ethereum: 'Ethereum',
    bsc: 'BNB Smart Chain',
    'binance-smart-chain': 'BNB Smart Chain',
    polygon: 'Polygon',
    arbitrum: 'Arbitrum',
    optimism: 'Optimism',
    base: 'Base',
    avalanche: 'Avalanche',
    solana: 'Solana',
    fantom: 'Fantom',
    tron: 'TRON'
  };

  const key = String(chainId || '').toLowerCase();

  return names[key] || chainId || 'Unknown';
}
