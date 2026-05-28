/* ===========================
   기술적 분석 엔진
   Technical Analysis Engine
   =========================== */

const TechnicalAnalysis = (() => {

  // ========== 기본 지표 계산 ==========

  /**
   * 단순이동평균 (SMA)
   */
  function calculateSMA(closes, period) {
    const result = [];
    for (let i = 0; i < closes.length; i++) {
      if (i < period - 1) {
        result.push(null);
      } else {
        const slice = closes.slice(i - period + 1, i + 1);
        const avg = slice.reduce((a, b) => a + b, 0) / period;
        result.push(+avg.toFixed(4));
      }
    }
    return result;
  }

  /**
   * 지수이동평균 (EMA)
   */
  function calculateEMA(closes, period) {
    const result = [];
    const multiplier = 2 / (period + 1);

    // 첫 번째 EMA는 SMA로 계산
    let ema = null;
    for (let i = 0; i < closes.length; i++) {
      if (i < period - 1) {
        result.push(null);
      } else if (i === period - 1) {
        ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
        result.push(+ema.toFixed(4));
      } else {
        ema = (closes[i] - ema) * multiplier + ema;
        result.push(+ema.toFixed(4));
      }
    }
    return result;
  }

  /**
   * RSI (Relative Strength Index)
   */
  function calculateRSI(closes, period = 14) {
    const result = [];
    const gains = [];
    const losses = [];

    for (let i = 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      gains.push(diff > 0 ? diff : 0);
      losses.push(diff < 0 ? -diff : 0);
    }

    // RSI 값은 첫 번째 값 없음
    result.push(null);

    let avgGain = null;
    let avgLoss = null;

    for (let i = 0; i < gains.length; i++) {
      if (i < period - 1) {
        result.push(null);
      } else if (i === period - 1) {
        avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
        avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        result.push(+(100 - 100 / (1 + rs)).toFixed(2));
      } else {
        avgGain = (avgGain * (period - 1) + gains[i]) / period;
        avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        result.push(+(100 - 100 / (1 + rs)).toFixed(2));
      }
    }
    return result;
  }

  /**
   * MACD (Moving Average Convergence Divergence)
   */
  function calculateMACD(closes, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
    const emaFast = calculateEMA(closes, fastPeriod);
    const emaSlow = calculateEMA(closes, slowPeriod);

    // MACD Line = EMA(12) - EMA(26)
    const macdLine = [];
    for (let i = 0; i < closes.length; i++) {
      if (emaFast[i] === null || emaSlow[i] === null) {
        macdLine.push(null);
      } else {
        macdLine.push(+(emaFast[i] - emaSlow[i]).toFixed(4));
      }
    }

    // Signal Line = EMA(MACD, 9)
    const validMacd = macdLine.filter(v => v !== null);
    const signalEma = calculateEMA(validMacd, signalPeriod);

    const signalLine = [];
    let validIdx = 0;
    for (let i = 0; i < macdLine.length; i++) {
      if (macdLine[i] === null) {
        signalLine.push(null);
      } else {
        signalLine.push(signalEma[validIdx] || null);
        validIdx++;
      }
    }

    // Histogram = MACD - Signal
    const histogram = [];
    for (let i = 0; i < macdLine.length; i++) {
      if (macdLine[i] === null || signalLine[i] === null) {
        histogram.push(null);
      } else {
        histogram.push(+(macdLine[i] - signalLine[i]).toFixed(4));
      }
    }

    return { macdLine, signalLine, histogram };
  }

  /**
   * 볼린저 밴드 (Bollinger Bands)
   */
  function calculateBollingerBands(closes, period = 20, stdDev = 2) {
    const sma = calculateSMA(closes, period);
    const upper = [];
    const lower = [];

    for (let i = 0; i < closes.length; i++) {
      if (sma[i] === null) {
        upper.push(null);
        lower.push(null);
      } else {
        const slice = closes.slice(i - period + 1, i + 1);
        const mean = sma[i];
        const variance = slice.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / period;
        const sd = Math.sqrt(variance);
        upper.push(+(mean + stdDev * sd).toFixed(4));
        lower.push(+(mean - stdDev * sd).toFixed(4));
      }
    }

    return { middle: sma, upper, lower };
  }

  // ========== 시그널 분석 ==========

  /**
   * 개별 지표 시그널 판정 (-2 ~ +2)
   * -2: 강력 매도, -1: 매도, 0: 중립, +1: 매수, +2: 강력 매수
   */

  function analyzeRSISignal(rsiValues) {
    const current = rsiValues[rsiValues.length - 1];
    const prev = rsiValues[rsiValues.length - 2];
    if (current === null) return { signal: 0, label: '데이터 부족', value: '-', desc: 'RSI 계산에 충분한 데이터가 없습니다.' };

    let signal = 0;
    let label = '';
    let desc = '';

    if (current < 25) {
      signal = 2;
      label = '강력 매수';
      desc = `RSI ${current.toFixed(1)}로 극단적 과매도 구간입니다. 반등 가능성이 높습니다.`;
    } else if (current < 30) {
      signal = 1;
      label = '매수';
      desc = `RSI ${current.toFixed(1)}로 과매도 구간 진입. 매수 기회를 모색할 시점입니다.`;
    } else if (current < 45) {
      signal = 0;
      label = '약세 중립';
      desc = `RSI ${current.toFixed(1)}로 약세 영역이지만 과매도는 아닙니다.`;
    } else if (current <= 55) {
      signal = 0;
      label = '중립';
      desc = `RSI ${current.toFixed(1)}로 균형 구간입니다. 방향성을 지켜볼 필요가 있습니다.`;
    } else if (current <= 70) {
      signal = 0;
      label = '강세 중립';
      desc = `RSI ${current.toFixed(1)}로 강세 영역이지만 과매수는 아닙니다.`;
    } else if (current <= 80) {
      signal = -1;
      label = '매도';
      desc = `RSI ${current.toFixed(1)}로 과매수 구간 진입. 차익 실현을 고려하세요.`;
    } else {
      signal = -2;
      label = '강력 매도';
      desc = `RSI ${current.toFixed(1)}로 극단적 과매수 구간입니다. 조정 가능성이 높습니다.`;
    }

    // RSI 다이버전스 체크
    if (prev !== null && current > prev && current < 35) {
      desc += ' RSI가 상승 반전 중입니다.';
    }

    return { signal, label, value: current.toFixed(1), desc };
  }

  function analyzeMACDSignal(macd) {
    const len = macd.macdLine.length;
    const currentMACD = macd.macdLine[len - 1];
    const currentSignal = macd.signalLine[len - 1];
    const currentHist = macd.histogram[len - 1];
    const prevHist = macd.histogram[len - 2];

    if (currentMACD === null || currentSignal === null) {
      return { signal: 0, label: '데이터 부족', value: '-', desc: 'MACD 계산에 충분한 데이터가 없습니다.' };
    }

    let signal = 0;
    let label = '';
    let desc = '';

    // 골든크로스 / 데드크로스
    const prevMACD = macd.macdLine[len - 2];
    const prevSignal = macd.signalLine[len - 2];

    if (prevMACD !== null && prevSignal !== null) {
      const prevDiff = prevMACD - prevSignal;
      const currDiff = currentMACD - currentSignal;

      if (prevDiff < 0 && currDiff >= 0) {
        signal = 2;
        label = '강력 매수';
        desc = 'MACD 골든크로스 발생! 강한 상승 시그널입니다.';
      } else if (prevDiff > 0 && currDiff <= 0) {
        signal = -2;
        label = '강력 매도';
        desc = 'MACD 데드크로스 발생! 강한 하락 시그널입니다.';
      } else if (currentMACD > currentSignal) {
        if (currentHist > prevHist) {
          signal = 1;
          label = '매수';
          desc = 'MACD가 시그널선 위에서 확대 중. 상승 모멘텀이 강화되고 있습니다.';
        } else {
          signal = 0;
          label = '약세 전환 주의';
          desc = 'MACD가 시그널선 위이지만 히스토그램이 축소 중. 모멘텀 약화 가능성.';
        }
      } else {
        if (currentHist < prevHist) {
          signal = -1;
          label = '매도';
          desc = 'MACD가 시그널선 아래에서 확대 중. 하락 모멘텀이 강화되고 있습니다.';
        } else {
          signal = 0;
          label = '반등 조짐';
          desc = 'MACD가 시그널선 아래이지만 히스토그램이 축소 중. 반등 가능성.';
        }
      }
    }

    return { signal, label, value: currentMACD.toFixed(3), desc };
  }

  function analyzeSMASignal(closes, smaShort, smaLong, shortPeriod, longPeriod) {
    const len = closes.length;
    const currentPrice = closes[len - 1];
    const shortCurrent = smaShort[len - 1];
    const longCurrent = smaLong[len - 1];
    const shortPrev = smaShort[len - 2];
    const longPrev = smaLong[len - 2];

    if (shortCurrent === null || longCurrent === null) {
      return { signal: 0, label: '데이터 부족', value: '-', desc: '이동평균 계산에 충분한 데이터가 없습니다.' };
    }

    let signal = 0;
    let label = '';
    let desc = '';

    // 골든크로스 / 데드크로스
    if (shortPrev !== null && longPrev !== null) {
      if (shortPrev < longPrev && shortCurrent >= longCurrent) {
        signal = 2;
        label = '강력 매수';
        desc = `${shortPeriod}일 이동평균이 ${longPeriod}일선을 상향 돌파! 골든크로스 발생.`;
      } else if (shortPrev > longPrev && shortCurrent <= longCurrent) {
        signal = -2;
        label = '강력 매도';
        desc = `${shortPeriod}일 이동평균이 ${longPeriod}일선을 하향 돌파! 데드크로스 발생.`;
      } else if (shortCurrent > longCurrent) {
        const gap = ((shortCurrent - longCurrent) / longCurrent * 100).toFixed(1);
        signal = 1;
        label = '매수';
        desc = `${shortPeriod}일선이 ${longPeriod}일선 위에 위치 (${gap}% 괴리). 상승 추세 유지 중.`;
      } else {
        const gap = ((longCurrent - shortCurrent) / longCurrent * 100).toFixed(1);
        signal = -1;
        label = '매도';
        desc = `${shortPeriod}일선이 ${longPeriod}일선 아래에 위치 (${gap}% 괴리). 하락 추세 유지 중.`;
      }
    }

    // 가격 위치 추가 정보
    if (currentPrice > shortCurrent && currentPrice > longCurrent) {
      desc += ' 현재가가 양 이동평균선 위에 위치하여 강세입니다.';
    } else if (currentPrice < shortCurrent && currentPrice < longCurrent) {
      desc += ' 현재가가 양 이동평균선 아래에 위치하여 약세입니다.';
    }

    return { signal, label, value: `${shortCurrent.toFixed(2)} / ${longCurrent.toFixed(2)}`, desc };
  }

  function analyzeBollingerSignal(closes, bb) {
    const len = closes.length;
    const currentPrice = closes[len - 1];
    const upper = bb.upper[len - 1];
    const lower = bb.lower[len - 1];
    const middle = bb.middle[len - 1];

    if (upper === null || lower === null) {
      return { signal: 0, label: '데이터 부족', value: '-', desc: '볼린저밴드 계산에 충분한 데이터가 없습니다.' };
    }

    const bandwidth = ((upper - lower) / middle * 100).toFixed(1);
    const position = ((currentPrice - lower) / (upper - lower) * 100).toFixed(0);

    let signal = 0;
    let label = '';
    let desc = '';

    if (currentPrice <= lower) {
      signal = 2;
      label = '강력 매수';
      desc = `현재가가 하단 밴드(${lower.toFixed(2)})를 이탈. 과매도 상태로 반등 가능성 높음.`;
    } else if (currentPrice < lower + (middle - lower) * 0.3) {
      signal = 1;
      label = '매수';
      desc = `현재가가 하단 밴드 근처(밴드 내 ${position}% 위치). 매수 관심 구간.`;
    } else if (currentPrice >= upper) {
      signal = -2;
      label = '강력 매도';
      desc = `현재가가 상단 밴드(${upper.toFixed(2)})를 돌파. 과매수 상태로 조정 가능성.`;
    } else if (currentPrice > middle + (upper - middle) * 0.7) {
      signal = -1;
      label = '매도';
      desc = `현재가가 상단 밴드 근처(밴드 내 ${position}% 위치). 차익 실현 고려.`;
    } else {
      signal = 0;
      label = '중립';
      desc = `현재가가 밴드 중앙부에 위치(${position}%). 밴드폭 ${bandwidth}%.`;
    }

    return { signal, label, value: `${lower.toFixed(2)} ~ ${upper.toFixed(2)}`, desc };
  }

  // ========== 종합 분석 ==========

  /**
   * 매수 시기 분석 (단기 + 장기)
   */
  function analyzeBuyTiming(data) {
    const closes = data.map(d => d.close);

    // 단기 분석
    const rsi = calculateRSI(closes, 14);
    const macd = calculateMACD(closes);
    const sma5 = calculateSMA(closes, 5);
    const sma20 = calculateSMA(closes, 20);
    const bb = calculateBollingerBands(closes, 20);

    const shortTermIndicators = [
      { name: 'RSI (14)', ...analyzeRSISignal(rsi) },
      { name: 'MACD (12,26,9)', ...analyzeMACDSignal(macd) },
      { name: `SMA 크로스 (5/20)`, ...analyzeSMASignal(closes, sma5, sma20, 5, 20) },
      { name: '볼린저 밴드', ...analyzeBollingerSignal(closes, bb) },
    ];

    // 장기 분석
    const sma50 = calculateSMA(closes, 50);
    const sma200 = calculateSMA(closes, Math.min(200, closes.length - 1));
    const rsiLong = calculateRSI(closes, 21);
    const ema50 = calculateEMA(closes, 50);
    const ema100 = calculateEMA(closes, Math.min(100, closes.length - 1));

    const longTermIndicators = [
      { name: 'SMA 크로스 (50/200)', ...analyzeSMASignal(closes, sma50, sma200, 50, 200) },
      { name: 'RSI (21)', ...analyzeRSISignal(rsiLong) },
      { name: 'EMA 크로스 (50/100)', ...analyzeSMASignal(closes, ema50, ema100, 50, 100) },
    ];

    // 종합 점수 계산
    const shortScore = calculateScore(shortTermIndicators);
    const longScore = calculateScore(longTermIndicators);

    return {
      type: 'buy',
      shortTerm: {
        indicators: shortTermIndicators,
        score: shortScore,
        verdict: getVerdict(shortScore),
      },
      longTerm: {
        indicators: longTermIndicators,
        score: longScore,
        verdict: getVerdict(longScore),
      },
      currentPrice: closes[closes.length - 1],
      summary: generateBuySummary(shortScore, longScore, closes),
    };
  }

  /**
   * 매도 시기 분석 (단기 + 장기)
   */
  function analyzeSellTiming(data) {
    const closes = data.map(d => d.close);

    // 단기 분석
    const rsi = calculateRSI(closes, 14);
    const macd = calculateMACD(closes);
    const sma5 = calculateSMA(closes, 5);
    const sma20 = calculateSMA(closes, 20);
    const bb = calculateBollingerBands(closes, 20);

    const shortTermIndicators = [
      { name: 'RSI (14)', ...analyzeRSISignal(rsi) },
      { name: 'MACD (12,26,9)', ...analyzeMACDSignal(macd) },
      { name: 'SMA 크로스 (5/20)', ...analyzeSMASignal(closes, sma5, sma20, 5, 20) },
      { name: '볼린저 밴드', ...analyzeBollingerSignal(closes, bb) },
    ];

    // 장기 분석
    const sma50 = calculateSMA(closes, 50);
    const sma200 = calculateSMA(closes, Math.min(200, closes.length - 1));
    const rsiLong = calculateRSI(closes, 21);
    const ema50 = calculateEMA(closes, 50);
    const ema100 = calculateEMA(closes, Math.min(100, closes.length - 1));

    const longTermIndicators = [
      { name: 'SMA 크로스 (50/200)', ...analyzeSMASignal(closes, sma50, sma200, 50, 200) },
      { name: 'RSI (21)', ...analyzeRSISignal(rsiLong) },
      { name: 'EMA 크로스 (50/100)', ...analyzeSMASignal(closes, ema50, ema100, 50, 100) },
    ];

    // 매도 분석이므로 시그널 반전
    const shortScore = -calculateScore(shortTermIndicators);
    const longScore = -calculateScore(longTermIndicators);

    return {
      type: 'sell',
      shortTerm: {
        indicators: shortTermIndicators,
        score: shortScore,
        verdict: getSellVerdict(shortScore),
      },
      longTerm: {
        indicators: longTermIndicators,
        score: longScore,
        verdict: getSellVerdict(longScore),
      },
      currentPrice: closes[closes.length - 1],
      summary: generateSellSummary(shortScore, longScore, closes),
    };
  }

  // ========== 유틸리티 ==========

  function calculateScore(indicators) {
    const validIndicators = indicators.filter(i => i.signal !== undefined);
    if (validIndicators.length === 0) return 0;
    const sum = validIndicators.reduce((acc, i) => acc + i.signal, 0);
    return sum / validIndicators.length;
  }

  function getVerdict(score) {
    if (score >= 1.5) return { label: '강력 매수', class: 'strong-buy', emoji: '🟢' };
    if (score >= 0.5) return { label: '매수', class: 'buy', emoji: '🔵' };
    if (score > -0.5) return { label: '중립', class: 'neutral', emoji: '🟡' };
    if (score > -1.5) return { label: '매도', class: 'sell', emoji: '🔴' };
    return { label: '강력 매도', class: 'strong-sell', emoji: '⛔' };
  }

  function getSellVerdict(score) {
    // 매도 분석: 양수면 매도 타이밍
    if (score >= 1.5) return { label: '강력 매도 추천', class: 'strong-sell', emoji: '⛔' };
    if (score >= 0.5) return { label: '매도 추천', class: 'sell', emoji: '🔴' };
    if (score > -0.5) return { label: '보유', class: 'neutral', emoji: '🟡' };
    if (score > -1.5) return { label: '보유 추천', class: 'buy', emoji: '🔵' };
    return { label: '강력 보유', class: 'strong-buy', emoji: '🟢' };
  }

  function generateBuySummary(shortScore, longScore, closes) {
    const currentPrice = closes[closes.length - 1];
    let summary = '';

    if (shortScore >= 1 && longScore >= 0.5) {
      summary = `현재 SOXL $${currentPrice.toFixed(2)}에서 단기/장기 모두 매수 시그널이 감지됩니다. 적극적인 매수를 고려할 수 있는 구간입니다.`;
    } else if (shortScore >= 0.5) {
      summary = `단기적으로 매수 신호가 보이지만, 장기 추세를 함께 확인해야 합니다. 분할 매수 전략을 추천합니다.`;
    } else if (longScore >= 0.5) {
      summary = `장기 추세는 양호하지만 단기적으로 조정 가능성이 있습니다. 조정 시 매수 기회를 노려보세요.`;
    } else if (shortScore < -0.5 && longScore < -0.5) {
      summary = `현재는 매수하기 어려운 구간입니다. 추가 하락 가능성이 있어 관망을 추천합니다.`;
    } else {
      summary = `뚜렷한 매수 신호가 없는 중립 구간입니다. 기술적 지표의 방향 전환을 지켜보세요.`;
    }

    return summary;
  }

  function generateSellSummary(shortScore, longScore, closes) {
    const currentPrice = closes[closes.length - 1];
    let summary = '';

    if (shortScore >= 1 && longScore >= 0.5) {
      summary = `현재 SOXL $${currentPrice.toFixed(2)}에서 과매수 시그널이 감지됩니다. 차익 실현을 적극 고려할 시점입니다.`;
    } else if (shortScore >= 0.5) {
      summary = `단기적으로 과열 징후가 보입니다. 일부 물량의 차익 실현을 고려해보세요.`;
    } else if (longScore >= 0.5) {
      summary = `장기적으로 고평가 구간에 진입했습니다. 포지션 축소를 점진적으로 진행하는 것을 추천합니다.`;
    } else if (shortScore < -0.5 && longScore < -0.5) {
      summary = `아직 매도하기보다 보유가 유리한 구간입니다. 추가 상승 여력이 있어 보입니다.`;
    } else {
      summary = `뚜렷한 매도 신호가 없습니다. 현재 포지션을 유지하면서 시장 상황을 지켜보세요.`;
    }

    return summary;
  }

  // --- 공개 API ---
  return {
    analyzeBuyTiming,
    analyzeSellTiming,
    calculateSMA,
    calculateEMA,
    calculateRSI,
    calculateMACD,
    calculateBollingerBands,
  };
})();
