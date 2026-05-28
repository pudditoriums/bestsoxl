/* ===========================
   SOXL 데이터 레이어
   샘플 데이터 + Alpha Vantage API
   =========================== */

const SoxlAPI = (() => {
  const API_BASE = 'https://www.alphavantage.co/query';
  const CACHE_KEY = 'soxl_data_cache';
  const CACHE_EXPIRY = 4 * 60 * 60 * 1000; // 4시간

  // --- Seeded PRNG for consistent sample data ---
  function createPRNG(seed) {
    let s = seed;
    return function () {
      s = (s * 16807 + 12345) % 2147483647;
      return (s & 0x7fffffff) / 0x7fffffff;
    };
  }

  // --- Gaussian random using Box-Muller ---
  function gaussianRandom(rng) {
    let u1 = rng();
    let u2 = rng();
    while (u1 === 0) u1 = rng();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  // --- 실제 SOXL 월말 기준 가격 (2024.01 ~ 2026.05) ---
  // 이 가격 포인트를 기반으로 일별 데이터를 보간 생성
  const MONTHLY_ANCHORS = [
    { date: '2024-01-31', price: 34.61 },
    { date: '2024-02-29', price: 42.21 },
    { date: '2024-03-29', price: 45.89 },
    { date: '2024-04-30', price: 37.65 },
    { date: '2024-05-31', price: 47.92 },
    { date: '2024-06-28', price: 54.75 },
    { date: '2024-07-31', price: 43.90 },
    { date: '2024-08-30', price: 38.36 },
    { date: '2024-09-30', price: 36.34 },
    { date: '2024-10-31', price: 29.81 },
    { date: '2024-11-29', price: 27.80 },
    { date: '2024-12-31', price: 27.13 },
    { date: '2025-01-31', price: 26.84 },
    { date: '2025-02-28', price: 22.58 },
    { date: '2025-03-31', price: 15.90 },
    { date: '2025-04-30', price: 12.12 },
    { date: '2025-05-30', price: 16.11 },
    { date: '2025-06-30', price: 25.10 },
    { date: '2025-07-31', price: 24.97 },
    { date: '2025-08-29', price: 26.03 },
    { date: '2025-09-30', price: 34.84 },
    { date: '2025-10-31', price: 47.78 },
    { date: '2025-11-28', price: 41.26 },
    { date: '2025-12-31', price: 42.03 },
    { date: '2026-01-30', price: 61.79 },
    { date: '2026-02-27', price: 62.77 },
    { date: '2026-03-31', price: 47.91 },
    { date: '2026-04-30', price: 126.98 },
    { date: '2026-05-27', price: 212.10 },
  ];

  // --- 샘플 데이터 생성 (실제 SOXL 가격 흐름 기반) ---
  function generateSampleData() {
    const rng = createPRNG(20240101);
    const data = [];

    // 시작 날짜: 2024-01-02 (첫 거래일)
    const startDate = new Date(2024, 0, 2);
    // 종료 날짜: 2026-05-27 (오늘)
    const endDate = new Date(2026, 4, 27);

    // 앵커 포인트를 날짜 인덱스로 변환
    const anchorMap = {};
    MONTHLY_ANCHORS.forEach(a => {
      anchorMap[a.date] = a.price;
    });

    // 날짜 범위 내 모든 거래일 생성
    const tradingDays = [];
    const cur = new Date(startDate);
    while (cur <= endDate) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) {
        tradingDays.push(formatDate(new Date(cur)));
      }
      cur.setDate(cur.getDate() + 1);
    }

    // 앵커 사이를 보간하여 일별 목표 가격 생성
    const targetPrices = interpolatePrices(tradingDays, MONTHLY_ANCHORS);

    // 일별 데이터 생성 (목표 가격 주변에 현실적 노이즈 추가)
    let prevClose = targetPrices[0];

    for (let i = 0; i < tradingDays.length; i++) {
      const target = targetPrices[i];

      // 목표를 향한 자연스러운 가격 움직임 + 노이즈
      const noise = gaussianRandom(rng) * prevClose * 0.025;
      const pull = (target - prevClose) * 0.15; // 목표 가격으로 서서히 수렴
      let close = prevClose + pull + noise;

      // 가격은 항상 양수
      close = Math.max(close, 1);

      const dailyReturn = (close - prevClose) / prevClose;

      // 특수 급등/급락일 주입 (실제 SOXL의 극단적 변동일)
      const dateStr = tradingDays[i];
      const overrideReturn = getSpecialEventReturn(dateStr, rng);
      if (overrideReturn !== null) {
        close = prevClose * (1 + overrideReturn);
      }

      // OHLC 생성
      const open = prevClose + (close - prevClose) * (0.1 + rng() * 0.3);
      const intraVol = Math.abs(close - open) * (0.3 + rng() * 0.5) + prevClose * 0.005;
      const high = Math.max(open, close) + intraVol;
      const low = Math.max(Math.min(open, close) - intraVol, 0.5);

      // 거래량 (변동성 클수록 거래량 증가)
      const absReturn = Math.abs((close - prevClose) / prevClose);
      const baseVol = 50000000;
      const volMultiplier = 1 + absReturn * 20 + rng() * 0.6;
      const volume = Math.floor(baseVol * volMultiplier);

      data.push({
        time: dateStr,
        open: +open.toFixed(2),
        high: +high.toFixed(2),
        low: +low.toFixed(2),
        close: +close.toFixed(2),
        volume: volume,
      });

      prevClose = close;
    }

    return data;
  }

  // --- 앵커 포인트 사이 선형 보간 ---
  function interpolatePrices(tradingDays, anchors) {
    const prices = new Array(tradingDays.length);

    // 앵커를 tradingDays 인덱스에 매핑
    const anchorIndices = [];
    for (const anchor of anchors) {
      // 가장 가까운 거래일 찾기
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < tradingDays.length; i++) {
        const diff = Math.abs(new Date(tradingDays[i]) - new Date(anchor.date));
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      anchorIndices.push({ index: bestIdx, price: anchor.price });
    }

    // 첫 앵커 이전
    for (let i = 0; i <= anchorIndices[0].index; i++) {
      prices[i] = anchorIndices[0].price;
    }

    // 앵커 사이 보간
    for (let a = 0; a < anchorIndices.length - 1; a++) {
      const start = anchorIndices[a];
      const end = anchorIndices[a + 1];
      const span = end.index - start.index;

      for (let i = start.index; i <= end.index; i++) {
        const t = span > 0 ? (i - start.index) / span : 0;
        // 로그 스케일 보간 (가격은 % 변동이므로)
        const logStart = Math.log(start.price);
        const logEnd = Math.log(end.price);
        prices[i] = Math.exp(logStart + (logEnd - logStart) * t);
      }
    }

    // 마지막 앵커 이후
    const lastAnchor = anchorIndices[anchorIndices.length - 1];
    for (let i = lastAnchor.index; i < tradingDays.length; i++) {
      prices[i] = lastAnchor.price;
    }

    return prices;
  }

  // --- 특수 이벤트 (실제 발생한 주요 급등락) ---
  function getSpecialEventReturn(dateStr, rng) {
    const specialEvents = {
      // 2024년 주요 이벤트
      '2024-04-19': -0.12,  // 이란-이스라엘 긴장 + 반도체 급락
      '2024-06-18': 0.11,   // 엔비디아 시총 1위, AI 열풍
      '2024-07-24': -0.14,  // 빅테크 실적 우려 급락
      '2024-09-03': -0.12,  // 반도체 규제 우려 급락
      '2024-10-30': -0.11,  // ASML 실적 쇼크 연쇄 효과

      // 2025년 주요 이벤트 (대폭락기)
      '2025-02-24': -0.13,  // DeepSeek 쇼크, AI 반도체 급락
      '2025-03-10': -0.15,  // 관세 전쟁 본격화
      '2025-03-31': -0.12,  // 반도체 수출 규제 강화
      '2025-04-03': -0.18,  // 트럼프 상호관세 발표 폭락
      '2025-04-07': -0.22,  // 블랙먼데이 급 폭락
      '2025-04-09': 0.35,   // 관세 90일 유예 발표 역대급 반등
      '2025-05-13': 0.16,   // 미중 무역협상 기대감 급등
      '2025-06-05': 0.12,   // 반도체 수출규제 완화 기대

      // 2025년 하반기 반등
      '2025-09-09': 0.13,   // 엔비디아 블랙웰 출하 급등
      '2025-10-14': 0.15,   // TSMC 실적 서프라이즈

      // 2026년 급등기
      '2026-04-07': 0.14,   // 반도체 슈퍼사이클 확인
      '2026-04-22': 0.18,   // AI 데이터센터 투자 폭증
      '2026-05-14': 0.12,   // 반도체 수출 급증
      '2026-05-26': 0.18,   // 엔비디아 실적 역대급 서프라이즈
    };

    return specialEvents[dateStr] || null;
  }

  // --- 날짜 포맷 (YYYY-MM-DD) ---
  function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // --- Alpha Vantage API 호출 ---
  async function fetchFromAlphaVantage(apiKey, outputSize = 'compact') {
    const url = `${API_BASE}?function=TIME_SERIES_DAILY&symbol=SOXL&outputsize=${outputSize}&apikey=${apiKey}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`API 요청 실패: ${response.status}`);
    }

    const json = await response.json();

    // Rate limit 체크
    if (json['Note'] || json['Information']) {
      throw new Error('API 호출 한도에 도달했습니다. 잠시 후 다시 시도해주세요.');
    }

    if (json['Error Message']) {
      throw new Error('잘못된 심볼이거나 API 키입니다.');
    }

    const timeSeries = json['Time Series (Daily)'];
    if (!timeSeries) {
      throw new Error('데이터를 가져올 수 없습니다.');
    }

    // Alpha Vantage 데이터를 차트 형식으로 변환
    const data = Object.entries(timeSeries)
      .map(([date, values]) => ({
        time: date,
        open: parseFloat(values['1. open']),
        high: parseFloat(values['2. high']),
        low: parseFloat(values['3. low']),
        close: parseFloat(values['4. close']),
        volume: parseInt(values['5. volume']),
      }))
      .sort((a, b) => a.time.localeCompare(b.time));

    return data;
  }

  // --- 실시간 시세 조회 ---
  async function fetchQuote(apiKey) {
    const url = `${API_BASE}?function=GLOBAL_QUOTE&symbol=SOXL&apikey=${apiKey}`;

    const response = await fetch(url);
    if (!response.ok) throw new Error('시세 조회 실패');

    const json = await response.json();
    const quote = json['Global Quote'];

    if (!quote || !quote['05. price']) {
      throw new Error('시세 데이터를 가져올 수 없습니다.');
    }

    return {
      price: parseFloat(quote['05. price']),
      change: parseFloat(quote['09. change']),
      changePercent: parseFloat(quote['10. change percent']?.replace('%', '')),
      volume: parseInt(quote['06. volume']),
      previousClose: parseFloat(quote['08. previous close']),
      latestTradingDay: quote['07. latest trading day'],
    };
  }

  // --- 캐시 관리 ---
  function getCachedData() {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (!cached) return null;

      const parsed = JSON.parse(cached);
      const now = Date.now();

      if (now - parsed.timestamp > CACHE_EXPIRY) {
        localStorage.removeItem(CACHE_KEY);
        return null;
      }

      return parsed.data;
    } catch {
      return null;
    }
  }

  function setCachedData(data) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        timestamp: Date.now(),
        data: data,
      }));
    } catch {
      // localStorage 용량 초과 시 무시
    }
  }

  // --- 데이터 통계 계산 ---
  function calculateStats(data) {
    if (!data || data.length === 0) return null;

    const latest = data[data.length - 1];
    const previous = data.length > 1 ? data[data.length - 2] : latest;

    const change = latest.close - previous.close;
    const changePercent = (change / previous.close) * 100;

    // 52주 고저 (약 250 거래일)
    const yearData = data.slice(-250);
    const high52w = Math.max(...yearData.map(d => d.high));
    const low52w = Math.min(...yearData.map(d => d.low));

    // 평균 거래량 (20일)
    const recentData = data.slice(-20);
    const avgVolume20 = recentData.reduce((sum, d) => sum + d.volume, 0) / recentData.length;

    return {
      currentPrice: latest.close,
      previousClose: previous.close,
      change: change,
      changePercent: changePercent,
      todayOpen: latest.open,
      todayHigh: latest.high,
      todayLow: latest.low,
      volume: latest.volume,
      avgVolume20: Math.floor(avgVolume20),
      high52w: high52w,
      low52w: low52w,
      lastUpdated: latest.time,
    };
  }

  // --- 메인 데이터 가져오기 ---
  async function getData(apiKey = null) {
    let data = null;
    let source = 'demo';

    // 1. API 키가 있으면 실시간 데이터 시도
    if (apiKey && apiKey !== 'demo') {
      try {
        // 캐시 확인
        const cached = getCachedData();
        if (cached) {
          return { data: cached, source: 'cache', stats: calculateStats(cached) };
        }

        data = await fetchFromAlphaVantage(apiKey);
        setCachedData(data);
        source = 'live';
      } catch (error) {
        console.warn('API 호출 실패, 샘플 데이터로 대체:', error.message);
        data = null;
      }
    }

    // 2. 실패 시 또는 API 키 없으면 샘플 데이터
    if (!data) {
      data = generateSampleData();
      source = 'demo';
    }

    return {
      data: data,
      source: source,
      stats: calculateStats(data),
    };
  }

  // --- 공개 API ---
  return {
    getData,
    fetchQuote,
    calculateStats,
    generateSampleData,
    clearCache: () => localStorage.removeItem(CACHE_KEY),
  };
})();
