/* ===========================
   메인 앱 로직
   App Controller
   =========================== */

const App = (() => {
  // --- State ---
  let chart = null;
  let candleSeries = null;
  let volumeSeries = null;
  let chartData = [];
  let currentApiKey = null;

  // ========== 초기화 ==========

  async function init() {
    showChartLoading(true);

    // 저장된 API 키 확인
    currentApiKey = localStorage.getItem('soxl_api_key') || null;

    // 데이터 로드
    try {
      const result = await SoxlAPI.getData(currentApiKey);
      chartData = result.data;

      // UI 업데이트
      updateDataSourceBadge(result.source);
      updateStats(result.stats);
      initChart();
      updateChart(chartData);

      showToast('success', '데이터가 성공적으로 로드되었습니다!');
    } catch (error) {
      console.error('초기화 실패:', error);
      showToast('error', '데이터 로드에 실패했습니다.');

      // 샘플 데이터로 폴백
      chartData = SoxlAPI.generateSampleData();
      const stats = SoxlAPI.calculateStats(chartData);
      updateDataSourceBadge('demo');
      updateStats(stats);
      initChart();
      updateChart(chartData);
    }

    showChartLoading(false);

    // 이벤트 리스너 등록
    setupEventListeners();

    // 실시간 티커 업데이트 시간 표시
    startTickerTimer();
  }

  // ========== 차트 ==========

  function initChart() {
    const container = document.getElementById('main-chart');
    container.innerHTML = '';

    const isDark = true;

    chart = LightweightCharts.createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: 'solid', color: 'transparent' },
        textColor: '#8b95a8',
        fontFamily: "'Outfit', 'Noto Sans KR', sans-serif",
        fontSize: 12,
      },
      grid: {
        vertLines: { color: 'rgba(0, 212, 255, 0.04)' },
        horzLines: { color: 'rgba(0, 212, 255, 0.04)' },
      },
      crosshair: {
        mode: LightweightCharts.CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(0, 212, 255, 0.3)',
          width: 1,
          style: LightweightCharts.LineStyle.Dashed,
          labelBackgroundColor: '#0c1224',
        },
        horzLine: {
          color: 'rgba(0, 212, 255, 0.3)',
          width: 1,
          style: LightweightCharts.LineStyle.Dashed,
          labelBackgroundColor: '#0c1224',
        },
      },
      rightPriceScale: {
        borderColor: 'rgba(0, 212, 255, 0.1)',
        scaleMargins: { top: 0.1, bottom: 0.25 },
      },
      timeScale: {
        borderColor: 'rgba(0, 212, 255, 0.1)',
        timeVisible: false,
        rightOffset: 5,
        barSpacing: 8,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      handleScale: { axisPressedMouseMove: true },
      handleScroll: { vertTouchDrag: false },
    });

    // 캔들스틱 시리즈
    candleSeries = chart.addCandlestickSeries({
      upColor: '#00ff88',
      downColor: '#ff3366',
      borderDownColor: '#ff3366',
      borderUpColor: '#00ff88',
      wickDownColor: '#ff3366',
      wickUpColor: '#00ff88',
    });

    // 거래량 시리즈
    volumeSeries = chart.addHistogramSeries({
      color: '#00d4ff',
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });

    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    });

    // 반응형 리사이즈
    const resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        chart.applyOptions({ width, height });
      }
    });
    resizeObserver.observe(container);
  }

  function updateChart(data, periodDays = 180) {
    if (!candleSeries || !volumeSeries) return;

    let filteredData = data;
    if (periodDays !== 'all') {
      filteredData = data.slice(-periodDays);
    }

    // 캔들 데이터
    candleSeries.setData(filteredData.map(d => ({
      time: d.time,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    })));

    // 거래량 데이터 (색상 구분)
    volumeSeries.setData(filteredData.map(d => ({
      time: d.time,
      value: d.volume,
      color: d.close >= d.open
        ? 'rgba(0, 255, 136, 0.25)'
        : 'rgba(255, 51, 102, 0.25)',
    })));

    // 마지막 데이터로 스크롤
    chart.timeScale().fitContent();
  }

  // 차트에서 특정 날짜로 이동 (이벤트 클릭 시)
  function scrollToDate(dateStr) {
    if (!chart || !chartData || chartData.length === 0) return;

    // 1. 페이지를 차트 영역으로 스크롤
    const chartSection = document.getElementById('chart-section');
    chartSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // 2. 전체 데이터를 차트에 로드
    updateChart(chartData, 'all');

    // 기간 버튼 상태 업데이트
    document.querySelectorAll('.period-btn').forEach(btn => btn.classList.remove('period-btn--active'));
    document.querySelector('[data-period="all"]').classList.add('period-btn--active');

    // 3. 해당 날짜의 인덱스 찾기
    const dataIndex = chartData.findIndex(d => d.time === dateStr);
    if (dataIndex < 0) return;

    // 4. 해당 날짜 전후 ±25 거래일 범위 계산
    const rangeStart = Math.max(0, dataIndex - 25);
    const rangeEnd = Math.min(chartData.length - 1, dataIndex + 25);
    const fromDate = chartData[rangeStart].time;
    const toDate = chartData[rangeEnd].time;

    // 5. 차트 줌인 (약간의 딜레이로 데이터 로드 후 실행)
    setTimeout(() => {
      chart.timeScale().setVisibleRange({
        from: fromDate,
        to: toDate,
      });
    }, 150);

    // 6. 선택된 날짜를 강조 마커로 표시
    const targetData = chartData[dataIndex];
    const returnPct = dataIndex > 0
      ? ((targetData.close - chartData[dataIndex - 1].close) / chartData[dataIndex - 1].close * 100)
      : 0;
    const isSurge = returnPct > 0;

    // 기존 히스토리 마커 + 선택된 날짜 강조
    const historyEvents = window.__historyEvents || [];
    const markers = historyEvents.map(event => ({
      time: event.date,
      position: event.type === 'surge' ? 'belowBar' : 'aboveBar',
      color: event.date === dateStr
        ? '#ffffff'
        : (event.type === 'surge' ? '#00ff88' : '#ff3366'),
      shape: event.date === dateStr
        ? 'circle'
        : (event.type === 'surge' ? 'arrowUp' : 'arrowDown'),
      text: event.date === dateStr
        ? `★ ${event.returnPct > 0 ? '+' : ''}${event.returnPct.toFixed(1)}%`
        : `${event.returnPct > 0 ? '+' : ''}${event.returnPct.toFixed(1)}%`,
      size: event.date === dateStr ? 2 : 1,
    })).sort((a, b) => a.time.localeCompare(b.time));

    if (candleSeries) {
      candleSeries.setMarkers(markers);
    }

    // 7. 선택된 이벤트 카드 하이라이트
    highlightEventCard(dateStr);
  }

  // 이벤트 목록에서 선택된 항목 하이라이트
  function highlightEventCard(dateStr) {
    document.querySelectorAll('.history-event').forEach(el => {
      el.style.background = '';
      el.style.borderLeft = '';
    });
    document.querySelectorAll('.history-event').forEach(el => {
      if (el.getAttribute('onclick')?.includes(dateStr)) {
        el.style.background = 'rgba(0, 212, 255, 0.08)';
        el.style.borderLeft = '3px solid var(--accent-cyan)';
      }
    });
  }

  // 차트에 마커 추가
  function addChartMarkers(events) {
    if (!candleSeries) return;

    const markers = events.map(event => ({
      time: event.date,
      position: event.type === 'surge' ? 'belowBar' : 'aboveBar',
      color: event.type === 'surge' ? '#00ff88' : '#ff3366',
      shape: event.type === 'surge' ? 'arrowUp' : 'arrowDown',
      text: `${event.returnPct > 0 ? '+' : ''}${event.returnPct.toFixed(1)}%`,
    })).sort((a, b) => a.time.localeCompare(b.time));

    candleSeries.setMarkers(markers);
  }

  // 마커 초기화
  function clearChartMarkers() {
    if (candleSeries) {
      candleSeries.setMarkers([]);
    }
  }

  // ========== 통계 업데이트 ==========

  function updateStats(stats) {
    if (!stats) return;

    // 현재가
    const priceEl = document.getElementById('stat-price-value');
    priceEl.textContent = `$${stats.currentPrice.toFixed(2)}`;

    // 변동
    const changeEl = document.getElementById('stat-price-change');
    const changeClass = stats.change >= 0 ? 'stat-card__change--up' : 'stat-card__change--down';
    const changeArrow = stats.change >= 0 ? '▲' : '▼';
    changeEl.className = `stat-card__change ${changeClass}`;
    changeEl.textContent = `${changeArrow} $${Math.abs(stats.change).toFixed(2)}`;

    // 변동률
    const changePctEl = document.getElementById('stat-change-value');
    changePctEl.textContent = `${stats.changePercent >= 0 ? '+' : ''}${stats.changePercent.toFixed(2)}%`;
    changePctEl.style.color = stats.changePercent >= 0 ? 'var(--accent-green)' : 'var(--accent-red)';

    const changeDetailEl = document.getElementById('stat-change-detail');
    changeDetailEl.className = `stat-card__change ${changeClass}`;
    changeDetailEl.textContent = `${stats.todayLow.toFixed(2)} ~ ${stats.todayHigh.toFixed(2)}`;

    // 거래량
    const volumeEl = document.getElementById('stat-volume-value');
    volumeEl.textContent = formatVolume(stats.volume);

    const volumeAvgEl = document.getElementById('stat-volume-avg');
    const volRatio = stats.avgVolume20 > 0 ? ((stats.volume / stats.avgVolume20 - 1) * 100).toFixed(0) : 0;
    const volClass = volRatio >= 0 ? 'stat-card__change--up' : 'stat-card__change--down';
    volumeAvgEl.className = `stat-card__change ${volClass}`;
    volumeAvgEl.textContent = `평균 대비 ${volRatio >= 0 ? '+' : ''}${volRatio}%`;

    // 52주 범위
    const rangeEl = document.getElementById('stat-range-value');
    rangeEl.textContent = `$${stats.low52w.toFixed(0)} ~ $${stats.high52w.toFixed(0)}`;

    const rangePosEl = document.getElementById('stat-range-position');
    const rangePosition = ((stats.currentPrice - stats.low52w) / (stats.high52w - stats.low52w) * 100).toFixed(0);
    rangePosEl.className = 'stat-card__change stat-card__change--up';
    rangePosEl.textContent = `📍 ${rangePosition}% 위치`;

    // 마지막 업데이트 시간
    document.getElementById('live-dot').title = `마지막 업데이트: ${stats.lastUpdated}`;
  }

  function formatVolume(vol) {
    if (vol >= 1000000000) return (vol / 1000000000).toFixed(1) + 'B';
    if (vol >= 1000000) return (vol / 1000000).toFixed(1) + 'M';
    if (vol >= 1000) return (vol / 1000).toFixed(1) + 'K';
    return vol.toString();
  }

  // ========== 데이터 소스 표시 ==========

  function updateDataSourceBadge(source) {
    const dot = document.getElementById('source-dot');
    const label = document.getElementById('source-label');

    if (source === 'live') {
      dot.className = 'data-source__dot data-source__dot--live';
      label.textContent = 'LIVE 데이터';
    } else if (source === 'cache') {
      dot.className = 'data-source__dot data-source__dot--live';
      label.textContent = '캐시 데이터';
    } else {
      dot.className = 'data-source__dot data-source__dot--demo';
      label.textContent = 'DEMO 데이터';
    }
  }

  // ========== 분석 핸들러 ==========

  function handleBuyAnalysis() {
    if (!chartData || chartData.length === 0) {
      showToast('error', '데이터가 없습니다.');
      return;
    }

    clearChartMarkers();

    // 결과 패널 리프레시 애니메이션
    const section = document.getElementById('results-section');
    section.classList.remove('active');

    showToast('info', '📊 매수시기 분석 중...');

    setTimeout(() => {
      const analysis = TechnicalAnalysis.analyzeBuyTiming(chartData);
      analysis.analyzedAt = new Date().toLocaleString('ko-KR');
      renderAnalysisResult(analysis);
      showToast('success', '✅ 매수시기 분석 완료!');
    }, 300);
  }

  function handleSellAnalysis() {
    if (!chartData || chartData.length === 0) {
      showToast('error', '데이터가 없습니다.');
      return;
    }

    clearChartMarkers();

    const section = document.getElementById('results-section');
    section.classList.remove('active');

    showToast('info', '📊 매도시기 분석 중...');

    setTimeout(() => {
      const analysis = TechnicalAnalysis.analyzeSellTiming(chartData);
      analysis.analyzedAt = new Date().toLocaleString('ko-KR');
      renderAnalysisResult(analysis);
      showToast('success', '✅ 매도시기 분석 완료!');
    }, 300);
  }

  function handleHistoryEvents() {
    if (!chartData || chartData.length === 0) {
      showToast('error', '데이터가 없습니다.');
      return;
    }

    const events = HistoryAnalysis.findExtremeEvents(chartData, 10);
    const summary = HistoryAnalysis.getEventSummary(events);

    // 차트에 마커 표시 & 전체 기간 표시
    updateChart(chartData, 'all');
    addChartMarkers(events);

    // 전체 기간 버튼 활성화
    document.querySelectorAll('.period-btn').forEach(btn => btn.classList.remove('period-btn--active'));
    document.querySelector('[data-period="all"]').classList.add('period-btn--active');

    renderHistoryResult(events, summary);
  }

  // ========== 결과 렌더링 ==========

  function renderAnalysisResult(analysis) {
    const section = document.getElementById('results-section');
    const card = document.getElementById('results-card');
    const title = document.getElementById('results-title');
    const content = document.getElementById('results-content');

    const isBuy = analysis.type === 'buy';
    card.className = `results-card results-card--${isBuy ? 'buy' : 'sell'}`;
    title.innerHTML = `${isBuy ? '🔍 최적의 매수시기 분석' : '📈 최적의 매도시기 분석'}`;

    const shortVerdict = analysis.shortTerm.verdict;
    const longVerdict = analysis.longTerm.verdict;
    const shortScore = analysis.shortTerm.score;
    const longScore = analysis.longTerm.score;
    const analyzedAt = analysis.analyzedAt || new Date().toLocaleString('ko-KR');

    // 판정 근거 상세 생성
    const shortSignalCounts = countSignals(analysis.shortTerm.indicators);
    const longSignalCounts = countSignals(analysis.longTerm.indicators);
    const rationale = generateRationale(analysis, shortSignalCounts, longSignalCounts);

    content.innerHTML = `
      <!-- 분석 시각 -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-md);flex-wrap:wrap;gap:8px;">
        <span style="font-size:0.78rem;color:var(--text-tertiary);">🕐 분석 시각: ${analyzedAt}</span>
        <span style="font-size:0.78rem;color:var(--text-tertiary);">현재가: $${analysis.currentPrice.toFixed(2)} | 데이터: ${chartData.length}일</span>
      </div>

      <!-- 종합 판정 -->
      <div class="signal-display">
        <div class="signal-gauge signal-gauge--${shortVerdict.class}">
          <span class="signal-gauge__value">${shortVerdict.emoji}</span>
        </div>
        <div class="signal-info">
          <div class="signal-info__label signal-info__label--${shortVerdict.class}">
            종합 판정: ${shortVerdict.label}
          </div>
          <div class="signal-info__desc">${analysis.summary}</div>
        </div>
      </div>

      <!-- 판정 근거 상세 -->
      <div style="background:rgba(0,0,0,0.25);border:1px solid var(--border-subtle);border-radius:var(--radius-md);padding:var(--space-md);margin-bottom:var(--space-lg);">
        <div style="font-size:0.85rem;font-weight:700;color:var(--text-primary);margin-bottom:var(--space-sm);display:flex;align-items:center;gap:6px;">
          📋 판정 근거 상세
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-md);margin-bottom:var(--space-md);">
          <div style="background:rgba(0,0,0,0.2);padding:var(--space-sm) var(--space-md);border-radius:var(--radius-sm);">
            <div style="font-size:0.7rem;color:var(--text-tertiary);text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">단기 종합 점수</div>
            <div style="font-size:1.2rem;font-weight:800;color:${shortScore >= 0.5 ? 'var(--accent-green)' : shortScore <= -0.5 ? 'var(--accent-red)' : 'var(--accent-gold)'}">
              ${shortScore >= 0 ? '+' : ''}${shortScore.toFixed(2)} / 2.00
            </div>
            <div style="font-size:0.72rem;color:var(--text-tertiary);margin-top:2px;">
              매수 ${shortSignalCounts.buy}개 · 중립 ${shortSignalCounts.neutral}개 · 매도 ${shortSignalCounts.sell}개
            </div>
          </div>
          <div style="background:rgba(0,0,0,0.2);padding:var(--space-sm) var(--space-md);border-radius:var(--radius-sm);">
            <div style="font-size:0.7rem;color:var(--text-tertiary);text-transform:uppercase;letter-spacing:0.05em;font-weight:600;">장기 종합 점수</div>
            <div style="font-size:1.2rem;font-weight:800;color:${longScore >= 0.5 ? 'var(--accent-green)' : longScore <= -0.5 ? 'var(--accent-red)' : 'var(--accent-gold)'}">
              ${longScore >= 0 ? '+' : ''}${longScore.toFixed(2)} / 2.00
            </div>
            <div style="font-size:0.72rem;color:var(--text-tertiary);margin-top:2px;">
              매수 ${longSignalCounts.buy}개 · 중립 ${longSignalCounts.neutral}개 · 매도 ${longSignalCounts.sell}개
            </div>
          </div>
        </div>
        <div style="font-size:0.82rem;color:var(--text-secondary);line-height:1.7;">
          ${rationale}
        </div>
      </div>

      <!-- 분석 탭 -->
      <div class="analysis-tabs">
        <button class="analysis-tab analysis-tab--active" onclick="App.switchTab('short')">
          ⚡ 단기 분석 (${shortSignalCounts.total}개 지표)
        </button>
        <button class="analysis-tab" onclick="App.switchTab('long')">
          🔭 장기 분석 (${longSignalCounts.total}개 지표)
        </button>
      </div>

      <!-- 단기 분석 -->
      <div class="analysis-content active" id="tab-short">
        <div class="indicators-grid">
          ${analysis.shortTerm.indicators.map(ind => renderIndicatorCard(ind)).join('')}
        </div>
      </div>

      <!-- 장기 분석 -->
      <div class="analysis-content" id="tab-long">
        <div class="signal-display" style="margin-bottom: var(--space-lg);">
          <div class="signal-gauge signal-gauge--${longVerdict.class}">
            <span class="signal-gauge__value">${longVerdict.emoji}</span>
          </div>
          <div class="signal-info">
            <div class="signal-info__label signal-info__label--${longVerdict.class}">
              장기 판정: ${longVerdict.label}
            </div>
            <div class="signal-info__desc">${generateLongTermDesc(longScore, longSignalCounts)}</div>
          </div>
        </div>
        <div class="indicators-grid">
          ${analysis.longTerm.indicators.map(ind => renderIndicatorCard(ind)).join('')}
        </div>
      </div>
    `;

    section.classList.add('active');
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // 시그널 카운트
  function countSignals(indicators) {
    let buy = 0, sell = 0, neutral = 0;
    indicators.forEach(ind => {
      if (ind.signal >= 1) buy++;
      else if (ind.signal <= -1) sell++;
      else neutral++;
    });
    return { buy, sell, neutral, total: indicators.length };
  }

  // 판정 근거 텍스트 생성
  function generateRationale(analysis, shortCounts, longCounts) {
    const isBuy = analysis.type === 'buy';
    const lines = [];

    // 단기 근거
    const shortBuyIndicators = analysis.shortTerm.indicators.filter(i => i.signal >= 1).map(i => i.name);
    const shortSellIndicators = analysis.shortTerm.indicators.filter(i => i.signal <= -1).map(i => i.name);

    if (shortBuyIndicators.length > 0) {
      lines.push(`<span style="color:var(--accent-green)">▲ 매수 신호:</span> ${shortBuyIndicators.join(', ')}에서 ${isBuy ? '매수' : '보유'} 시그널이 감지되었습니다.`);
    }
    if (shortSellIndicators.length > 0) {
      lines.push(`<span style="color:var(--accent-red)">▼ 매도 신호:</span> ${shortSellIndicators.join(', ')}에서 ${isBuy ? '주의' : '매도'} 시그널이 감지되었습니다.`);
    }
    if (shortCounts.neutral > 0) {
      const neutralNames = analysis.shortTerm.indicators.filter(i => i.signal === 0).map(i => i.name);
      lines.push(`<span style="color:var(--accent-gold)">● 중립:</span> ${neutralNames.join(', ')}은(는) 뚜렷한 방향성 없이 관망 구간입니다.`);
    }

    // 장기 vs 단기 불일치 경고
    const shortScore = analysis.shortTerm.score;
    const longScore = analysis.longTerm.score;
    if ((shortScore > 0.5 && longScore < -0.5) || (shortScore < -0.5 && longScore > 0.5)) {
      lines.push(`<span style="color:var(--accent-gold)">⚠️ 단기/장기 불일치:</span> 단기와 장기 시그널이 상충합니다. 시장 변곡점일 수 있으니 신중한 판단이 필요합니다.`);
    }

    // 종합 평가
    const totalBuy = shortCounts.buy + longCounts.buy;
    const totalSell = shortCounts.sell + longCounts.sell;
    const total = shortCounts.total + longCounts.total;
    lines.push(`<br><strong>종합:</strong> 총 ${total}개 지표 중 매수 ${totalBuy}개, 매도 ${totalSell}개, 중립 ${total - totalBuy - totalSell}개로 ${totalBuy > totalSell ? '매수 우세' : totalSell > totalBuy ? '매도 우세' : '균형'} 상태입니다.`);

    return lines.join('<br>');
  }

  // 장기 분석 설명 생성
  function generateLongTermDesc(score, counts) {
    if (score >= 1) return `장기 지표 ${counts.total}개 중 ${counts.buy}개가 강세를 보이고 있습니다. 중장기 상승 추세가 확인됩니다.`;
    if (score >= 0.5) return `장기 지표가 약한 강세를 나타냅니다. 추세는 양호하지만 변동에 유의하세요.`;
    if (score > -0.5) return `장기 지표가 혼조세를 보이고 있습니다. 뚜렷한 추세 방향이 형성되지 않았습니다.`;
    if (score > -1) return `장기 지표 ${counts.total}개 중 ${counts.sell}개가 약세입니다. 하락 추세에 주의가 필요합니다.`;
    return `장기 지표 대부분이 강한 약세를 보이고 있습니다. 추세 전환 전까지 보수적 접근을 권장합니다.`;
  }

  // 지표별 해석 가이드
  function getIndicatorGuide(name) {
    const guides = {
      'RSI (14)': 'RSI는 0~100 사이의 값으로, 30 이하는 과매도(매수 기회), 70 이상은 과매수(매도 고려) 구간입니다. SOXL처럼 변동성 큰 ETF는 25/80을 기준으로 보는 것이 더 효과적입니다.',
      'RSI (21)': '21일 RSI는 14일보다 느리게 반응하여 장기 추세를 파악하는 데 유용합니다. 추세의 과열/침체를 더 넓은 시각에서 판단할 수 있습니다.',
      'MACD (12,26,9)': 'MACD선이 시그널선을 상향 돌파하면 골든크로스(매수), 하향 돌파하면 데드크로스(매도)입니다. 히스토그램의 크기 변화로 모멘텀 강도를 판단합니다.',
      'SMA 크로스 (5/20)': '5일선(단기 추세)이 20일선(중기 추세) 위에 있으면 상승 추세, 아래면 하락 추세입니다. 교차 시점이 매매 타이밍의 핵심 신호입니다.',
      'SMA 크로스 (50/200)': '50일선이 200일선을 상향 돌파하면 "골든크로스"로 장기 상승 전환, 하향 돌파하면 "데드크로스"로 장기 하락 전환을 의미합니다.',
      'EMA 크로스 (50/100)': 'EMA는 SMA보다 최근 가격에 더 높은 가중치를 두어 추세 변화에 빠르게 반응합니다. 50/100 교차는 중장기 추세 전환의 신뢰도 높은 시그널입니다.',
      '볼린저 밴드': '밴드 상단 돌파 시 과매수, 하단 이탈 시 과매도 가능성을 나타냅니다. 밴드폭이 좁아지면 큰 변동(스퀴즈)이 임박했다는 신호일 수 있습니다.',
    };
    return guides[name] || '해당 지표는 가격의 추세와 모멘텀을 분석하여 매매 타이밍을 판단하는 데 활용됩니다.';
  }

  function renderIndicatorCard(indicator) {
    let signalClass = 'neutral';
    if (indicator.signal >= 1) signalClass = 'buy';
    else if (indicator.signal <= -1) signalClass = 'sell';

    // 시그널 강도 바
    const strength = Math.abs(indicator.signal);
    const barWidth = Math.min(strength / 2 * 100, 100);
    const barColor = signalClass === 'buy' ? 'var(--accent-green)' : signalClass === 'sell' ? 'var(--accent-red)' : 'var(--accent-gold)';

    // 지표 해석 가이드
    const guide = getIndicatorGuide(indicator.name);

    return `
      <div class="indicator-card">
        <div class="indicator-card__header">
          <span class="indicator-card__name">${indicator.name}</span>
          <span class="indicator-card__signal indicator-card__signal--${signalClass}">
            ${indicator.label} (${indicator.signal >= 0 ? '+' : ''}${indicator.signal})
          </span>
        </div>
        <div class="indicator-card__value">${indicator.value}</div>
        <div style="height:4px;background:var(--bg-tertiary);border-radius:2px;margin:8px 0;overflow:hidden;">
          <div style="height:100%;width:${barWidth}%;background:${barColor};border-radius:2px;transition:width 0.5s ease;"></div>
        </div>
        <div class="indicator-card__desc">${indicator.desc}</div>
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border-subtle);font-size:0.72rem;color:var(--text-tertiary);line-height:1.5;">
          💡 ${guide}
        </div>
      </div>
    `;
  }

  function renderHistoryResult(events, summary) {
    const section = document.getElementById('results-section');
    const card = document.getElementById('results-card');
    const title = document.getElementById('results-title');
    const content = document.getElementById('results-content');

    card.className = 'results-card results-card--history';
    title.innerHTML = '⏰ 과거의 쏙쓸';

    let eventsHTML = '';
    if (events.length === 0) {
      eventsHTML = '<p style="text-align:center;color:var(--text-secondary);padding:var(--space-xl);">10% 이상 변동 이벤트가 발견되지 않았습니다.</p>';
    } else {
      const sortedEvents = HistoryAnalysis.sortByDate(events, false);
      eventsHTML = sortedEvents.map(event => `
        <div class="history-event" onclick="App.scrollToDate('${event.date}')" title="차트에서 보기">
          <span class="history-event__icon">${event.icon}</span>
          <div class="history-event__info">
            <div class="history-event__date">${HistoryAnalysis.formatKoreanDate(event.date)}</div>
            <div class="history-event__desc">${event.description}</div>
          </div>
          <span class="history-event__change history-event__change--${event.type === 'surge' ? 'up' : 'down'}">
            ${event.returnPct > 0 ? '+' : ''}${event.returnPct.toFixed(1)}%
          </span>
          <div class="history-event__price">
            $${event.close.toFixed(2)}
          </div>
        </div>
      `).join('');
    }

    // 필터 버튼 HTML
    const filterHTML = `
      <div class="analysis-tabs" id="history-filter-tabs">
        <button class="analysis-tab analysis-tab--active" onclick="App.filterHistory('all')">
          전체 (${summary.totalEvents})
        </button>
        <button class="analysis-tab" onclick="App.filterHistory('surge')">
          🚀 폭등 (${summary.surgeCount})
        </button>
        <button class="analysis-tab" onclick="App.filterHistory('crash')">
          💥 폭락 (${summary.crashCount})
        </button>
      </div>
    `;

    content.innerHTML = `
      <!-- 요약 통계 -->
      <div class="history-summary">
        <div class="history-summary__item">
          <div class="history-summary__value">${summary.totalEvents}</div>
          <div class="history-summary__label">총 이벤트</div>
        </div>
        <div class="history-summary__item">
          <div class="history-summary__value" style="color:var(--accent-green)">
            ${summary.maxSurge ? '+' + summary.maxSurge.returnPct.toFixed(1) + '%' : '-'}
          </div>
          <div class="history-summary__label">최대 폭등</div>
        </div>
        <div class="history-summary__item">
          <div class="history-summary__value" style="color:var(--accent-red)">
            ${summary.maxCrash ? summary.maxCrash.returnPct.toFixed(1) + '%' : '-'}
          </div>
          <div class="history-summary__label">최대 폭락</div>
        </div>
      </div>

      ${filterHTML}

      <!-- 이벤트 리스트 -->
      <div class="history-events" id="history-events-list">
        ${eventsHTML}
      </div>
    `;

    // 이벤트 데이터 저장 (필터용)
    window.__historyEvents = events;
    window.__historySummary = summary;

    section.classList.add('active');
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // 히스토리 필터
  function filterHistory(type) {
    const events = window.__historyEvents || [];
    const filtered = HistoryAnalysis.filterByType(events, type);
    const sorted = HistoryAnalysis.sortByDate(filtered, false);

    // 탭 활성화 업데이트
    document.querySelectorAll('#history-filter-tabs .analysis-tab').forEach(tab => {
      tab.classList.remove('analysis-tab--active');
    });
    event.currentTarget.classList.add('analysis-tab--active');

    const listEl = document.getElementById('history-events-list');

    if (sorted.length === 0) {
      listEl.innerHTML = '<p style="text-align:center;color:var(--text-secondary);padding:var(--space-xl);">해당하는 이벤트가 없습니다.</p>';
    } else {
      listEl.innerHTML = sorted.map(event => `
        <div class="history-event" onclick="App.scrollToDate('${event.date}')" title="차트에서 보기">
          <span class="history-event__icon">${event.icon}</span>
          <div class="history-event__info">
            <div class="history-event__date">${HistoryAnalysis.formatKoreanDate(event.date)}</div>
            <div class="history-event__desc">${event.description}</div>
          </div>
          <span class="history-event__change history-event__change--${event.type === 'surge' ? 'up' : 'down'}">
            ${event.returnPct > 0 ? '+' : ''}${event.returnPct.toFixed(1)}%
          </span>
          <div class="history-event__price">
            $${event.close.toFixed(2)}
          </div>
        </div>
      `).join('');
    }

    // 차트 마커도 필터
    if (type === 'all') {
      addChartMarkers(events);
    } else {
      addChartMarkers(filtered);
    }
  }

  // ========== 탭 전환 ==========

  function switchTab(tabId) {
    document.querySelectorAll('.analysis-tab').forEach(tab => tab.classList.remove('analysis-tab--active'));
    document.querySelectorAll('.analysis-content').forEach(content => content.classList.remove('active'));

    event.currentTarget.classList.add('analysis-tab--active');
    document.getElementById(`tab-${tabId}`).classList.add('active');
  }

  // ========== 결과 닫기 ==========

  function closeResults() {
    const section = document.getElementById('results-section');
    section.classList.remove('active');
    clearChartMarkers();
  }

  // ========== API 모달 ==========

  function openApiModal() {
    const modal = document.getElementById('api-modal');
    const input = document.getElementById('api-key-input');
    input.value = currentApiKey || '';
    modal.classList.add('active');
  }

  function closeApiModal() {
    const modal = document.getElementById('api-modal');
    modal.classList.remove('active');
  }

  async function saveApiKey() {
    const input = document.getElementById('api-key-input');
    const key = input.value.trim();

    if (!key) {
      showToast('error', 'API 키를 입력해주세요.');
      return;
    }

    localStorage.setItem('soxl_api_key', key);
    currentApiKey = key;
    SoxlAPI.clearCache();
    closeApiModal();

    showToast('info', '새 API 키로 데이터를 불러오는 중...');
    showChartLoading(true);

    try {
      const result = await SoxlAPI.getData(key);
      chartData = result.data;
      updateDataSourceBadge(result.source);
      updateStats(result.stats);
      updateChart(chartData);
      showToast('success', '실시간 데이터가 성공적으로 로드되었습니다!');
    } catch (error) {
      showToast('error', 'API 키가 유효하지 않거나 데이터를 가져올 수 없습니다.');
    }

    showChartLoading(false);
  }

  // ========== 이벤트 리스너 ==========

  function setupEventListeners() {
    // 기간 선택 버튼
    document.querySelectorAll('.period-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('period-btn--active'));
        btn.classList.add('period-btn--active');

        const period = btn.dataset.period;
        clearChartMarkers();
        updateChart(chartData, period === 'all' ? 'all' : parseInt(period));
      });
    });

    // 모달 외부 클릭 닫기
    document.getElementById('api-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeApiModal();
    });

    // ESC 키로 모달/결과 닫기
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeApiModal();
        closeResults();
      }
    });

    // Enter 키로 API 키 저장
    document.getElementById('api-key-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveApiKey();
    });
  }

  // ========== UI 유틸리티 ==========

  function showChartLoading(show) {
    const overlay = document.getElementById('chart-loading');
    if (show) {
      overlay.classList.add('active');
    } else {
      overlay.classList.remove('active');
    }
  }

  let toastTimeout = null;
  function showToast(type, message) {
    const toast = document.getElementById('toast');
    const icon = document.getElementById('toast-icon');
    const msg = document.getElementById('toast-message');

    // 기존 토스트 제거
    if (toastTimeout) {
      clearTimeout(toastTimeout);
      toast.classList.remove('show');
    }

    // 아이콘 설정
    const icons = { info: 'ℹ️', success: '✅', error: '❌' };
    icon.textContent = icons[type] || icons.info;
    msg.textContent = message;

    // 스타일 적용
    toast.className = `toast toast--${type}`;

    // 표시
    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    // 자동 숨김
    toastTimeout = setTimeout(() => {
      toast.classList.remove('show');
    }, 4000);
  }

  // ========== 실시간 티커 타이머 ==========

  function startTickerTimer() {
    const updateEl = document.getElementById('ticker-update-time');
    if (!updateEl) return;

    function updateTime() {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      updateEl.textContent = `마지막 갱신: ${timeStr}`;
    }

    // 초기 표시
    updateTime();

    // 1분마다 업데이트
    setInterval(updateTime, 60000);
  }

  // ========== 공개 API ==========
  return {
    init,
    handleBuyAnalysis,
    handleSellAnalysis,
    handleHistoryEvents,
    closeResults,
    openApiModal,
    closeApiModal,
    saveApiKey,
    switchTab,
    filterHistory,
    scrollToDate,
  };
})();

// ===== 앱 시작 =====
document.addEventListener('DOMContentLoaded', App.init);
