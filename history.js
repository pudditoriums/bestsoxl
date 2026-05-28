/* ===========================
   과거의 쏙쓸
   Historical Extreme Events
   =========================== */

const HistoryAnalysis = (() => {

  /**
   * 일별 수익률 계산
   */
  function calculateDailyReturns(data) {
    const returns = [];
    for (let i = 1; i < data.length; i++) {
      const prevClose = data[i - 1].close;
      const currentClose = data[i].close;
      const returnPct = ((currentClose - prevClose) / prevClose) * 100;

      returns.push({
        ...data[i],
        prevClose: prevClose,
        returnPct: +returnPct.toFixed(2),
        absReturn: +Math.abs(returnPct).toFixed(2),
      });
    }
    return returns;
  }

  /**
   * 극단적 이벤트 찾기 (기본 10% 이상)
   */
  function findExtremeEvents(data, threshold = 10) {
    const returns = calculateDailyReturns(data);

    const events = returns
      .filter(r => Math.abs(r.returnPct) >= threshold)
      .map(r => ({
        date: r.time,
        type: r.returnPct > 0 ? 'surge' : 'crash',
        returnPct: r.returnPct,
        absReturn: r.absReturn,
        open: r.open,
        close: r.close,
        high: r.high,
        low: r.low,
        prevClose: r.prevClose,
        volume: r.volume,
        icon: r.returnPct > 0 ? '🚀' : '💥',
        label: r.returnPct > 0 ? '폭등' : '폭락',
        description: generateEventDescription(r),
      }))
      .sort((a, b) => b.absReturn - a.absReturn); // 변동률 크기순 정렬

    return events;
  }

  /**
   * 이벤트 설명 자동 생성
   */
  function generateEventDescription(returnData) {
    const pct = Math.abs(returnData.returnPct).toFixed(1);
    const direction = returnData.returnPct > 0 ? '급등' : '급락';
    const date = formatKoreanDate(returnData.time);

    let intensity = '';
    if (Math.abs(returnData.returnPct) >= 20) {
      intensity = '역사적 ';
    } else if (Math.abs(returnData.returnPct) >= 15) {
      intensity = '극단적 ';
    } else {
      intensity = '대규모 ';
    }

    const priceInfo = `$${returnData.prevClose.toFixed(2)} → $${returnData.close.toFixed(2)}`;

    return `${date}, ${intensity}${direction} (${returnData.returnPct > 0 ? '+' : ''}${pct}%) | ${priceInfo}`;
  }

  /**
   * 한국어 날짜 포맷
   */
  function formatKoreanDate(dateStr) {
    const date = new Date(dateStr);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const dayName = days[date.getDay()];
    return `${year}년 ${month}월 ${day}일 (${dayName})`;
  }

  /**
   * 이벤트 통계 요약
   */
  function getEventSummary(events) {
    const surges = events.filter(e => e.type === 'surge');
    const crashes = events.filter(e => e.type === 'crash');

    const maxSurge = surges.length > 0
      ? surges.reduce((max, e) => e.returnPct > max.returnPct ? e : max)
      : null;
    const maxCrash = crashes.length > 0
      ? crashes.reduce((min, e) => e.returnPct < min.returnPct ? e : min)
      : null;

    const avgSurge = surges.length > 0
      ? surges.reduce((sum, e) => sum + e.returnPct, 0) / surges.length
      : 0;
    const avgCrash = crashes.length > 0
      ? crashes.reduce((sum, e) => sum + e.returnPct, 0) / crashes.length
      : 0;

    return {
      totalEvents: events.length,
      surgeCount: surges.length,
      crashCount: crashes.length,
      maxSurge: maxSurge,
      maxCrash: maxCrash,
      avgSurge: +avgSurge.toFixed(1),
      avgCrash: +avgCrash.toFixed(1),
    };
  }

  /**
   * 이벤트를 시간순으로 정렬
   */
  function sortByDate(events, ascending = true) {
    return [...events].sort((a, b) => {
      const comparison = a.date.localeCompare(b.date);
      return ascending ? comparison : -comparison;
    });
  }

  /**
   * 특정 유형만 필터
   */
  function filterByType(events, type) {
    if (type === 'all') return events;
    return events.filter(e => e.type === type);
  }

  // --- 공개 API ---
  return {
    findExtremeEvents,
    getEventSummary,
    calculateDailyReturns,
    sortByDate,
    filterByType,
    formatKoreanDate,
  };
})();
