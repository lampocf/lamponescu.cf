(() => {
  const { meta, months, tips } = LIDL_DATA;

  // App state
  const EUR_RATE = 4.98;
  let currency = localStorage.getItem("lidl2026_curr") || "RON";
  let chartMode = "bar";
  let chartMetric = "total";
  let chartSeason = "all";
  let topMode = "max";
  let sortKey = "index";
  let sortDir = 1;

  // Modal state
  let activeModalIdx = null;
  let modalChartMode = "order";
  let modalChipFilter = "all";
  let modalHighlightedOrder = null;

  // Currency conversion & format helpers
  const conv = (ron) => (currency === "EUR" ? ron / EUR_RATE : ron);
  const currLabel = () => (currency === "EUR" ? "€" : "lei");

  const fmtNum = (n, decimals = 2) =>
    Number(n).toLocaleString("ro-RO", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });

  const fmtMoney = (ron, decimals = 2) => {
    const val = conv(ron);
    return `${fmtNum(val, decimals)} ${currLabel()}`;
  };

  // Enrich months with derived analytics
  const enriched = months.map((m, idx) => {
    const prev = idx > 0 ? months[idx - 1].total : null;
    const delta = prev !== null ? m.total - prev : null;
    const deltaPct = prev !== null ? (delta / prev) * 100 : null;
    const receipts = Array.isArray(m.receipts) ? m.receipts : [];
    const count = receipts.length;
    const avgBasket = count ? m.total / count : 0;
    const sorted = [...receipts].sort((a, b) => a - b);
    const medianBasket = count ? sorted[Math.floor(count / 2)] : 0;
    const minReceipt = count ? sorted[0] : 0;
    const maxReceipt = count ? sorted[count - 1] : 0;
    const perDay = m.total / m.days;
    const share = (m.total / meta.totalYear) * 100;
    return {
      ...m,
      prev,
      delta,
      deltaPct,
      hasReceipts: count > 0,
      count,
      avgBasket,
      medianBasket,
      minReceipt,
      maxReceipt,
      perDay,
      share
    };
  });

  // Rank months by total (1 = highest spending)
  const rankedOrder = [...enriched].sort((a, b) => b.total - a.total);
  enriched.forEach((m) => {
    m.rank = rankedOrder.findIndex((r) => r.index === m.index) + 1;
  });

  // Flatten all receipts
  const allReceipts = [];
  enriched.forEach((m) => {
    m.receipts.forEach((val, rIdx) => {
      allReceipts.push({
        monthIndex: m.index,
        monthName: m.name,
        monthShort: m.short,
        order: allReceipts.length + 1,
        inMonthOrder: rIdx + 1,
        amount: val
      });
    });
  });

  const sortedAllReceipts = [...allReceipts].sort((a, b) => a.amount - b.amount);
  const annualAvgBasket = meta.totalYear / allReceipts.length;
  const medianReceipt = sortedAllReceipts[Math.floor(sortedAllReceipts.length / 2)].amount;
  const minReceiptObj = sortedAllReceipts[0];
  const maxReceiptObj = sortedAllReceipts[sortedAllReceipts.length - 1];
  const smallReceiptsUnder20 = allReceipts.filter((r) => r.amount < 20);
  const smallSumUnder20 = smallReceiptsUnder20.reduce((s, r) => s + r.amount, 0);

  // Metric metadata
  const METRIC_INFO = {
    total: { label: "Total lunar", isMoney: true, avg: meta.monthlyAvg, axisMax: 5000, step: 1000 },
    count: { label: "Nr. bonuri", isMoney: false, avg: allReceipts.length / 12, axisMax: 48, step: 12 },
    avgBasket: { label: "Coș mediu / bon", isMoney: true, avg: annualAvgBasket, axisMax: 160, step: 40 },
    perDay: { label: "Medie pe zi", isMoney: true, avg: meta.dailyAvg, axisMax: 160, step: 40 }
  };

  const fmtMetric = (val, metric, decimals = 2) =>
    METRIC_INFO[metric].isMoney ? fmtMoney(val, decimals) : `${fmtNum(val, decimals === 0 ? 0 : 1)} bon.`;

  const getColorByRatio = (val, avg, isMin, isMax) => {
    if (isMax) return "#e60a14";
    if (isMin) return "#10b981";
    if (val > avg) return "#f59e0b";
    return "#0050aa";
  };

  const getReceiptColor = (val) => {
    if (val < 50) return "#10b981";
    if (val < 150) return "#0050aa";
    if (val < 250) return "#f59e0b";
    return "#e60a14";
  };

  const getReceiptClass = (val) =>
    val < 50 ? "chip-low" : val < 150 ? "chip-mid" : val < 250 ? "chip-high" : "chip-huge";

  const getLevelBadge = (m) => {
    if (m.total === meta.maxMonthValue) return { label: "Maxim", cls: "pill-max" };
    if (m.total === meta.minMonthValue) return { label: "Minim", cls: "pill-low" };
    if (m.total > meta.monthlyAvg) return { label: "Peste medie", cls: "pill-high" };
    return { label: "Sub medie", cls: "pill-mid" };
  };

  // Tooltip controller
  const tooltip = document.getElementById("tooltip");
  function showTooltip(e, html) {
    tooltip.innerHTML = html;
    tooltip.classList.add("show");
    moveTooltip(e);
  }
  function moveTooltip(e) {
    let x = e.clientX;
    let y = e.clientY - 14;
    if (x < 105) x = 105;
    if (x > window.innerWidth - 105) x = window.innerWidth - 105;
    if (y < 105) y = e.clientY + 100;
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y - 12}px`;
  }
  function hideTooltip() {
    tooltip.classList.remove("show");
  }

  // Scroll Progress Bar + Active Nav Highlight + Scroll Reveal
  const scrollProgress = document.getElementById("scrollProgress");
  window.addEventListener("scroll", () => {
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docH > 0 ? (window.scrollY / docH) * 100 : 0;
    scrollProgress.style.width = `${pct}%`;

    const sections = ["evolutie", "heatmap", "comparator", "top-bonuri", "fun-facts", "simulator", "tabel"];
    let current = "";
    sections.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= 140) current = id;
    });
    document.querySelectorAll("#navLinks a").forEach((a) => {
      a.classList.toggle("active", a.getAttribute("href") === `#${current}`);
    });
  }, { passive: true });

  const revealObs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          revealObs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );
  document.querySelectorAll(".reveal").forEach((el) => revealObs.observe(el));

  // Theme Toggle
  const themeToggle = document.getElementById("themeToggle");
  if (localStorage.getItem("lidl2026_theme") === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    themeToggle.textContent = "☀️";
  }
  themeToggle.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("lidl2026_theme", "light");
      themeToggle.textContent = "🌙";
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("lidl2026_theme", "dark");
      themeToggle.textContent = "☀️";
    }
    renderAll();
    if (activeModalIdx !== null) renderModalContent();
  });

  // Currency Toggle
  function syncCurrencyButtons() {
    document.querySelectorAll(".curr-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.curr === currency);
    });
  }
  document.querySelectorAll(".curr-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      currency = btn.dataset.curr;
      localStorage.setItem("lidl2026_curr", currency);
      syncCurrencyButtons();
      renderAll();
      if (activeModalIdx !== null) renderModalContent();
    });
  });

  // Print button
  document.getElementById("printBtn").addEventListener("click", () => window.print());

  // Hero & KPI clicks
  document.getElementById("heroOpenDecBtn").addEventListener("click", () => openMonthModal(12));
  document.getElementById("kpiMaxCard").addEventListener("click", () => openMonthModal(12));
  document.getElementById("kpiMinCard").addEventListener("click", () => openMonthModal(1));

  // Render Hero & KPIs
  function renderHeroAndKpis() {
    document.getElementById("heroTotal").textContent = fmtMoney(meta.totalYear);
    document.getElementById("heroMonthly").textContent = fmtMoney(meta.monthlyAvg);
    document.getElementById("heroDaily").textContent = fmtMoney(meta.dailyAvg);
    document.getElementById("kpiReceipts").textContent = allReceipts.length.toString();
    document.getElementById("kpiAvgBasket").textContent = fmtMoney(annualAvgBasket);
    document.getElementById("kpiMedianMeta").innerHTML = `Mediană: <strong>${fmtMoney(medianReceipt)}</strong>`;
    document.getElementById("kpiMaxMonth").textContent = fmtMoney(meta.maxMonthValue);
    document.getElementById("kpiMinMonth").textContent = fmtMoney(meta.minMonthValue);
    document.getElementById("rateBadge").textContent =
      currency === "EUR" ? `Activ: EUR (1€ = ${fmtNum(EUR_RATE, 2)} lei)` : `1 EUR ≈ ${fmtNum(EUR_RATE, 2)} lei`;
  }

  // Animated counter on first load only
  function animateInitialHero() {
    const el = document.getElementById("heroTotal");
    const target = meta.totalYear;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min((now - t0) / 800, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = fmtMoney(target * eased);
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = fmtMoney(target);
    };
    requestAnimationFrame(tick);
  }

  // Main Chart controls
  const toggleAvgLine = document.getElementById("toggleAvgLine");
  const chartTitle = document.getElementById("chartTitle");
  const chartSubtitle = document.getElementById("chartSubtitle");
  const chartWrap = document.getElementById("mainChartWrap");

  document.querySelectorAll("#chartModeTabs .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#chartModeTabs .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      chartMode = btn.dataset.mode;
      renderMainChart();
    });
  });

  document.querySelectorAll("#metricTabs .filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#metricTabs .filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      chartMetric = btn.dataset.metric;
      renderMainChart();
    });
  });

  document.querySelectorAll("#seasonFilterTabs .filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seasonFilterTabs .filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      chartSeason = btn.dataset.season;
      renderMainChart();
    });
  });

  toggleAvgLine.addEventListener("change", renderMainChart);

  function renderMainChart() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const textMuted = isDark ? "#9eb0cc" : "#526077";
    const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)";
    const avgLineColor = isDark ? "#ffea00" : "#003578";
    const showAvg = toggleAvgLine.checked;

    const info = METRIC_INFO[chartMetric];
    const filtered = chartSeason === "all" ? enriched : enriched.filter((m) => m.season === chartSeason);
    const vals = enriched.map((m) => m[chartMetric]);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);

    const seasonSum =
      chartMetric === "total" || chartMetric === "count"
        ? filtered.reduce((s, m) => s + m[chartMetric], 0)
        : filtered.reduce((s, m) => s + m[chartMetric], 0) / filtered.length;

    const modeNames = {
      bar: "bare verticale",
      hbar: "bare orizontale",
      line: "trend",
      cumulative: "cumulat"
    };
    chartTitle.textContent = `${info.label} — ${modeNames[chartMode]}`;
    chartSubtitle.textContent =
      chartSeason === "all"
        ? `Medie anuală: ${fmtMetric(info.avg, chartMetric)}`
        : `Filtru ${chartSeason} (${filtered.length} luni) · ${chartMetric === "total" || chartMetric === "count" ? "Total" : "Medie"}: ${fmtMetric(seasonSum, chartMetric)}`;

    if (chartMode === "bar") {
      renderMainVerticalBars(textMuted, gridColor, avgLineColor, showAvg, info, minVal, maxVal);
    } else if (chartMode === "hbar") {
      renderMainHorizontalBars(textMuted, gridColor, avgLineColor, showAvg, info, minVal, maxVal);
    } else {
      renderMainLineChart(textMuted, gridColor, avgLineColor, showAvg, info, minVal, maxVal, chartMode === "cumulative");
    }
  }

  function renderMainVerticalBars(textMuted, gridColor, avgLineColor, showAvg, info, minVal, maxVal) {
    const w = 960, h = 340;
    const pad = { top: 34, right: 24, bottom: 44, left: 70 };
    const iw = w - pad.left - pad.right;
    const ih = h - pad.top - pad.bottom;
    const yPos = (v) => pad.top + ih - (v / info.axisMax) * ih;
    const slotW = iw / enriched.length;
    const barW = slotW * 0.62;

    let svg = `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Grafic cheltuieli lunare">`;
    for (let v = 0; v <= info.axisMax; v += info.step) {
      const y = yPos(v);
      const label = info.isMoney ? fmtNum(conv(v), 0) : v;
      svg += `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="${gridColor}" stroke-width="1"/>`;
      svg += `<text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="${textMuted}" font-size="11" font-weight="600">${label}</text>`;
    }

    enriched.forEach((m, i) => {
      const v = m[chartMetric];
      const x = pad.left + i * slotW + (slotW - barW) / 2;
      const y = yPos(v);
      const bh = pad.top + ih - y;
      const color = getColorByRatio(v, info.avg, v === minVal, v === maxVal);
      const dimmed = chartSeason !== "all" && m.season !== chartSeason ? "dimmed" : "";
      const txtVal = info.isMoney ? fmtNum(conv(v), 0) : v;
      svg += `
        <g class="chart-hit ${dimmed}" data-idx="${m.index}" style="cursor:pointer;">
          <rect class="bar-grow" style="animation-delay:${i * 25}ms;" x="${x}" y="${y}" width="${barW}" height="${bh}" rx="7" fill="${color}" opacity="0.92"></rect>
          <text x="${x + barW / 2}" y="${y - 7}" text-anchor="middle" fill="${textMuted}" font-size="10.5" font-weight="700">${txtVal}</text>
          <text x="${x + barW / 2}" y="${h - 18}" text-anchor="middle" fill="${textMuted}" font-size="12" font-weight="700">${m.short}</text>
        </g>`;
    });

    if (showAvg) {
      const ay = yPos(info.avg);
      svg += `
        <line x1="${pad.left}" y1="${ay}" x2="${w - pad.right}" y2="${ay}" stroke="${avgLineColor}" stroke-width="2" stroke-dasharray="6 5"/>
        <text x="${w - pad.right - 4}" y="${ay - 7}" text-anchor="end" fill="${avgLineColor}" font-size="11" font-weight="800">Medie: ${fmtMetric(info.avg, chartMetric)}</text>`;
    }

    svg += `</svg>`;
    chartWrap.innerHTML = svg;
    bindMainChartInteractions();
  }

  function renderMainHorizontalBars(textMuted, gridColor, avgLineColor, showAvg, info, minVal, maxVal) {
    const w = 960, h = 420;
    const pad = { top: 18, right: 98, bottom: 26, left: 102 };
    const iw = w - pad.left - pad.right;
    const ih = h - pad.top - pad.bottom;
    const xPos = (v) => pad.left + (v / info.axisMax) * iw;
    const rowH = ih / enriched.length;
    const barH = rowH * 0.62;
    const reversed = [...enriched].reverse();

    let svg = `<svg class="chart-svg" viewBox="0 0 ${w} ${h}">`;
    for (let v = 0; v <= info.axisMax; v += info.step) {
      const x = xPos(v);
      const label = info.isMoney ? fmtNum(conv(v), 0) : v;
      svg += `<line x1="${x}" y1="${pad.top}" x2="${x}" y2="${h - pad.bottom}" stroke="${gridColor}" stroke-width="1"/>`;
      svg += `<text x="${x}" y="${h - 6}" text-anchor="middle" fill="${textMuted}" font-size="11" font-weight="600">${label}</text>`;
    }

    reversed.forEach((m, i) => {
      const v = m[chartMetric];
      const y = pad.top + i * rowH + (rowH - barH) / 2;
      const bw = (v / info.axisMax) * iw;
      const color = getColorByRatio(v, info.avg, v === minVal, v === maxVal);
      const dimmed = chartSeason !== "all" && m.season !== chartSeason ? "dimmed" : "";
      svg += `
        <g class="chart-hit ${dimmed}" data-idx="${m.index}" style="cursor:pointer;">
          <text x="${pad.left - 12}" y="${y + barH / 2 + 4}" text-anchor="end" fill="${textMuted}" font-size="12" font-weight="700">${m.name}</text>
          <rect x="${pad.left}" y="${y}" width="${bw}" height="${barH}" rx="6" fill="${color}" opacity="0.92"></rect>
          <text x="${pad.left + bw + 8}" y="${y + barH / 2 + 4}" fill="${textMuted}" font-size="11.2" font-weight="800">${fmtMetric(v, chartMetric)}</text>
        </g>`;
    });

    if (showAvg) {
      const ax = xPos(info.avg);
      svg += `<line x1="${ax}" y1="${pad.top}" x2="${ax}" y2="${h - pad.bottom}" stroke="${avgLineColor}" stroke-width="2" stroke-dasharray="6 5"/>`;
    }

    svg += `</svg>`;
    chartWrap.innerHTML = svg;
    bindMainChartInteractions();
  }

  function renderMainLineChart(textMuted, gridColor, avgLineColor, showAvg, info, minVal, maxVal, cumulative) {
    const w = 960, h = 340;
    const pad = { top: 34, right: 28, bottom: 44, left: 74 };
    const iw = w - pad.left - pad.right;
    const ih = h - pad.top - pad.bottom;

    let running = 0;
    const series = enriched.map((m) => {
      running += m[chartMetric];
      return { m, val: cumulative ? running : m[chartMetric] };
    });

    const maxAxis = cumulative
      ? Math.ceil(running * 1.08 / 100) * 100 || 100
      : info.axisMax;
    const step = cumulative ? maxAxis / 4 : info.step;
    const xPos = (i) => pad.left + (i / (series.length - 1)) * iw;
    const yPos = (v) => pad.top + ih - (v / maxAxis) * ih;

    const linePts = series.map((s, i) => `${xPos(i)},${yPos(s.val)}`).join(" ");
    const areaPts = `${pad.left},${pad.top + ih} ${linePts} ${pad.left + iw},${pad.top + ih}`;

    let svg = `<svg class="chart-svg" viewBox="0 0 ${w} ${h}">`;
    svg += `<defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0050aa" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#0050aa" stop-opacity="0.02"/>
    </linearGradient></defs>`;

    for (let v = 0; v <= maxAxis + 0.01; v += step) {
      const y = yPos(v);
      const label = info.isMoney ? fmtNum(conv(v), 0) : fmtNum(v, 0);
      svg += `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="${gridColor}" stroke-width="1"/>`;
      svg += `<text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="${textMuted}" font-size="11" font-weight="600">${label}</text>`;
    }

    if (showAvg && !cumulative) {
      const ay = yPos(info.avg);
      svg += `
        <line x1="${pad.left}" y1="${ay}" x2="${w - pad.right}" y2="${ay}" stroke="${avgLineColor}" stroke-width="2" stroke-dasharray="6 5"/>
        <text x="${w - pad.right - 4}" y="${ay - 7}" text-anchor="end" fill="${avgLineColor}" font-size="11" font-weight="800">Medie: ${fmtMetric(info.avg, chartMetric)}</text>`;
    }

    svg += `<polygon points="${areaPts}" fill="url(#areaGrad)"/>`;
    svg += `<polyline points="${linePts}" fill="none" stroke="#0050aa" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>`;

    series.forEach((s, i) => {
      const cx = xPos(i);
      const cy = yPos(s.val);
      const v = s.m[chartMetric];
      const dotColor = cumulative ? "#0050aa" : getColorByRatio(v, info.avg, v === minVal, v === maxVal);
      const dimmed = chartSeason !== "all" && s.m.season !== chartSeason ? "dimmed" : "";
      svg += `
        <g class="chart-hit ${dimmed}" data-idx="${s.m.index}" data-cum="${cumulative ? s.val : ""}" style="cursor:pointer;">
          <circle cx="${cx}" cy="${cy}" r="15" fill="transparent"/>
          <circle cx="${cx}" cy="${cy}" r="6" fill="${dotColor}" stroke="#fff" stroke-width="2"/>
          <text x="${cx}" y="${h - 18}" text-anchor="middle" fill="${textMuted}" font-size="12" font-weight="700">${s.m.short}</text>
        </g>`;
    });

    svg += `</svg>`;
    chartWrap.innerHTML = svg;
    bindMainChartInteractions();
  }

  function bindMainChartInteractions() {
    chartWrap.querySelectorAll(".chart-hit").forEach((el) => {
      const idx = Number(el.dataset.idx);
      const cumVal = el.dataset.cum;
      const m = enriched.find((x) => x.index === idx);
      if (!m) return;

      el.addEventListener("mouseenter", (e) => {
        const cumHtml = cumVal ? `<div>Cumulat: <strong>${fmtMetric(Number(cumVal), chartMetric)}</strong></div>` : "";
        showTooltip(
          e,
          `<div class="tooltip-title">${m.name} 2026 (#${m.rank} din an)</div>
           <div>Total: <strong>${fmtMoney(m.total)}</strong> (${fmtNum(m.share, 1)}%)</div>
           <div>Bonuri: <strong>${m.count}</strong> · Coș mediu: <strong>${fmtMoney(m.avgBasket)}</strong></div>
           <div>Medie/zi: <strong>${fmtMoney(m.perDay)}</strong></div>
           ${cumHtml}
           <div style="color:#ffea00; font-size:0.72rem; margin-top:3px;">Click pentru graficul bonurilor ↗</div>`
        );
      });
      el.addEventListener("mousemove", moveTooltip);
      el.addEventListener("mouseleave", hideTooltip);
      el.addEventListener("click", () => openMonthModal(m.index));
    });
  }

  // Heatmap & Season Cards
  function renderHeatmap() {
    const minT = meta.minMonthValue;
    const maxT = meta.maxMonthValue;
    document.getElementById("heatmapGrid").innerHTML = enriched
      .map((m) => {
        const ratio = (m.total - minT) / (maxT - minT); // 0..1
        // Smooth palette from emerald -> Lidl blue -> amber -> coral red
        let bg, fg = "#fff";
        if (ratio < 0.25) bg = "linear-gradient(135deg, #059669, #10b981)";
        else if (ratio < 0.5) bg = "linear-gradient(135deg, #003d85, #0066d6)";
        else if (ratio < 0.72) bg = "linear-gradient(135deg, #d97706, #f59e0b)";
        else bg = "linear-gradient(135deg, #b91c1c, #e60a14)";
        return `
          <div class="heat-tile" data-idx="${m.index}" style="background:${bg}; color:${fg};" title="Click pentru detaliile din ${m.name}">
            <div class="heat-month">${m.name}</div>
            <div class="heat-value">${fmtMoney(m.total, 0)}</div>
            <div class="heat-sub">${m.count} bon. · #${m.rank}</div>
          </div>`;
      })
      .join("");

    document.querySelectorAll(".heat-tile").forEach((tile) => {
      tile.addEventListener("click", () => openMonthModal(Number(tile.dataset.idx)));
    });

    const seasons = [
      { name: "Iarnă", icon: "❄️", months: "Dec, Ian, Feb" },
      { name: "Primăvară", icon: "🌸", months: "Mar, Apr, Mai" },
      { name: "Vară", icon: "☀️", months: "Iun, Iul, Aug" },
      { name: "Toamnă", icon: "🍂", months: "Sep, Oct, Noi" }
    ];
    document.getElementById("seasonGrid").innerHTML = seasons
      .map((s) => {
        const ms = enriched.filter((m) => m.season === s.name);
        const total = ms.reduce((sum, m) => sum + m.total, 0);
        const count = ms.reduce((sum, m) => sum + m.count, 0);
        return `
          <div class="season-card" data-season="${s.name}" title="Click pentru a evidenția ${s.name} în grafic">
            <div class="season-top"><span>${s.icon} ${s.name}</span><span style="color:var(--text-soft);">${fmtNum((total / meta.totalYear) * 100, 1)}%</span></div>
            <div class="season-val">${fmtMoney(total)}</div>
            <div class="season-meta">${s.months} · ${count} bonuri</div>
          </div>`;
      })
      .join("");

    document.querySelectorAll(".season-card").forEach((sc) => {
      sc.addEventListener("click", () => {
        chartSeason = sc.dataset.season;
        document.querySelectorAll("#seasonFilterTabs .filter-pill").forEach((b) => {
          b.classList.toggle("active", b.dataset.season === chartSeason);
        });
        renderMainChart();
        document.getElementById("evolutie").scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  // Quarters & Half-Year
  function renderQuarters() {
    document.getElementById("quarterSubtitle").textContent = `Total anual: ${fmtMoney(meta.totalYear)}`;
    const qDefs = [
      { q: 1, name: "Trimestrul 1 (T1)", months: "Ian – Mar", color: "#10b981" },
      { q: 2, name: "Trimestrul 2 (T2)", months: "Apr – Iun", color: "#f59e0b" },
      { q: 3, name: "Trimestrul 3 (T3)", months: "Iul – Sep", color: "#0050aa" },
      { q: 4, name: "Trimestrul 4 (T4)", months: "Oct – Dec", color: "#e60a14" }
    ];
    const totals = qDefs.map((qd) => ({
      ...qd,
      total: enriched.filter((m) => m.quarter === qd.q).reduce((s, m) => s + m.total, 0)
    }));
    const maxQ = Math.max(...totals.map((t) => t.total));

    document.getElementById("quarterList").innerHTML = totals
      .map((t) => `
        <div class="quarter-row">
          <div class="quarter-top">
            <div><span class="quarter-name">${t.name}</span><span class="quarter-months">${t.months}</span></div>
            <div class="quarter-val">${fmtMoney(t.total)} <span style="color:var(--text-soft); font-weight:600; font-size:0.78rem;">(${fmtNum((t.total / meta.totalYear) * 100, 1)}%)</span></div>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${(t.total / maxQ) * 100}%; background:${t.color};"></div></div>
        </div>`)
      .join("");

    const h1 = enriched.filter((m) => m.half === 1).reduce((s, m) => s + m.total, 0);
    const h2 = enriched.filter((m) => m.half === 2).reduce((s, m) => s + m.total, 0);
    document.getElementById("halfSummary").innerHTML = `
      <div class="half-box">
        <div class="half-box-label">Semestrul 1 (Ian–Iun)</div>
        <div class="half-box-val">${fmtMoney(h1)}</div>
        <div class="half-box-sub">${fmtNum((h1 / meta.totalYear) * 100, 1)}% din an</div>
      </div>
      <div class="half-box">
        <div class="half-box-label">Semestrul 2 (Iul–Dec)</div>
        <div class="half-box-val">${fmtMoney(h2)}</div>
        <div class="half-box-sub">+${fmtNum(((h2 - h1) / h1) * 100, 1)}% față de S1</div>
      </div>`;
  }

  // Interactive Histogram (clicking jumps to filtered Explorer!)
  function renderHistogram() {
    const buckets = [
      { key: "lt20", label: `Sub ${fmtMoney(20, 0)}`, filter: (v) => v < 20, color: "#10b981" },
      { key: "20_50", label: `${fmtNum(conv(20), 0)} – ${fmtNum(conv(50), 0)} ${currLabel()}`, filter: (v) => v >= 20 && v < 50, color: "#34d399" },
      { key: "50_100", label: `${fmtNum(conv(50), 0)} – ${fmtNum(conv(100), 0)} ${currLabel()}`, filter: (v) => v >= 50 && v < 100, color: "#0050aa" },
      { key: "100_150", label: `${fmtNum(conv(100), 0)} – ${fmtNum(conv(150), 0)} ${currLabel()}`, filter: (v) => v >= 100 && v < 150, color: "#1e6fd9" },
      { key: "150_250", label: `${fmtNum(conv(150), 0)} – ${fmtNum(conv(250), 0)} ${currLabel()}`, filter: (v) => v >= 150 && v < 250, color: "#f59e0b" },
      { key: "gte250", label: `Peste ${fmtMoney(250, 0)}`, filter: (v) => v >= 250, color: "#e60a14" }
    ];
    const counts = buckets.map((b) => ({
      ...b,
      count: allReceipts.filter((r) => b.filter(r.amount)).length
    }));
    const maxC = Math.max(...counts.map((c) => c.count));

    document.getElementById("histogramList").innerHTML = counts
      .map(
        (c) => `
          <div class="hist-row" data-bucket="${c.key}" title="Vezi aceste ${c.count} bonuri în Explorator">
            <div class="hist-label">${c.label}</div>
            <div class="bar-track"><div class="bar-fill" style="width:${(c.count / maxC) * 100}%; background:${c.color};"></div></div>
            <div class="hist-count">${c.count} bon. <span style="color:var(--text-soft); font-size:0.74rem; font-weight:600;">(${fmtNum((c.count / allReceipts.length) * 100, 0)}%)</span></div>
          </div>`
      )
      .join("");

    document.querySelectorAll(".hist-row").forEach((row) => {
      row.addEventListener("click", () => {
        document.getElementById("receiptMonthFilter").value = "all";
        document.getElementById("receiptBucketFilter").value = row.dataset.bucket;
        renderReceipts();
        document.getElementById("bonuri").scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  // Month vs Month Comparator
  const cmpAEl = document.getElementById("cmpMonthA");
  const cmpBEl = document.getElementById("cmpMonthB");
  const monthOpts = enriched.map((m) => `<option value="${m.index}">${m.name}</option>`).join("");
  cmpAEl.innerHTML = monthOpts;
  cmpBEl.innerHTML = monthOpts;
  cmpAEl.value = "12";
  cmpBEl.value = "1";

  [cmpAEl, cmpBEl].forEach((el) => el.addEventListener("change", renderComparator));
  document.getElementById("cmpOpenA").addEventListener("click", () => openMonthModal(Number(cmpAEl.value)));
  document.getElementById("cmpOpenB").addEventListener("click", () => openMonthModal(Number(cmpBEl.value)));
  document.querySelectorAll("#comparePresets .filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      cmpAEl.value = btn.dataset.a;
      cmpBEl.value = btn.dataset.b;
      renderComparator();
    });
  });

  function renderComparator() {
    const a = enriched.find((m) => m.index === Number(cmpAEl.value));
    const b = enriched.find((m) => m.index === Number(cmpBEl.value));
    if (!a || !b) return;

    const metrics = [
      { label: "Total cheltuit", va: a.total, vb: b.total, fmt: (v) => fmtMoney(v) },
      { label: "Medie pe zi", va: a.perDay, vb: b.perDay, fmt: (v) => fmtMoney(v) },
      { label: "Nr. bonuri", va: a.count, vb: b.count, fmt: (v) => `${v} bon.` },
      { label: "Coș mediu / bon", va: a.avgBasket, vb: b.avgBasket, fmt: (v) => fmtMoney(v) },
      { label: "Cel mai mare bon", va: a.maxReceipt, vb: b.maxReceipt, fmt: (v) => fmtMoney(v) },
      { label: "Cel mai mic bon", va: a.minReceipt, vb: b.minReceipt, fmt: (v) => fmtMoney(v) }
    ];

    document.getElementById("compareGrid").innerHTML = metrics
      .map((mt) => {
        const mx = Math.max(mt.va, mt.vb) || 1;
        return `
          <div class="compare-stat">
            <div class="compare-stat-label">${mt.label}</div>
            <div class="compare-vals">
              <span style="color:var(--lidl-blue);">${mt.fmt(mt.va)}</span>
              <span style="color:#f59e0b;">${mt.fmt(mt.vb)}</span>
            </div>
            <div class="compare-bar-pair">
              <div class="compare-bar-row"><span>${a.short}</span><div class="compare-track"><div class="bar-fill" style="width:${(mt.va / mx) * 100}%; background:#0050aa;"></div></div></div>
              <div class="compare-bar-row"><span>${b.short}</span><div class="compare-track"><div class="bar-fill" style="width:${(mt.vb / mx) * 100}%; background:#f59e0b;"></div></div></div>
            </div>
          </div>`;
      })
      .join("");

    const diff = a.total - b.total;
    const pct = b.total ? (Math.abs(diff) / b.total) * 100 : 0;
    const insight =
      diff === 0
        ? `Ai selectat aceeași lună (<strong>${a.name}</strong>). Alege două luni diferite pentru comparație.`
        : `În <strong>${diff > 0 ? a.name : b.name}</strong> ai cheltuit cu <strong>${fmtMoney(Math.abs(diff))}</strong> (${fmtNum(pct, 1)}%) mai mult decât în <strong>${diff > 0 ? b.name : a.name}</strong>, cu ${Math.abs(a.count - b.count)} bonuri diferență.`;
    document.getElementById("compareInsight").innerHTML = `💡 ${insight}`;
  }

  // Top 10 Receipts Leaderboard
  document.querySelectorAll("#topModeTabs .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#topModeTabs .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      topMode = btn.dataset.top;
      renderTopReceipts();
    });
  });

  function renderTopReceipts() {
    const list =
      topMode === "max"
        ? [...sortedAllReceipts].reverse().slice(0, 10)
        : sortedAllReceipts.slice(0, 10);
    const maxV = Math.max(...list.map((r) => r.amount)) || 1;
    const color = topMode === "max" ? "#e60a14" : "#10b981";

    document.getElementById("topReceiptsList").innerHTML = list
      .map((r, i) => {
        const rankCls = i === 0 ? "gold" : i === 1 ? "silver" : i === 2 ? "bronze" : "";
        return `
          <div class="top-item" data-midx="${r.monthIndex}" data-rorder="${r.inMonthOrder}" title="Deschide graficul lunii ${r.monthName}">
            <div class="top-rank ${rankCls}">${i + 1}</div>
            <div class="top-month">${r.monthName}<small>Bon #${r.inMonthOrder}</small></div>
            <div class="bar-track"><div class="bar-fill" style="width:${(r.amount / maxV) * 100}%; background:${color};"></div></div>
            <div class="top-val">${fmtMoney(r.amount)}</div>
          </div>`;
      })
      .join("");

    document.querySelectorAll(".top-item").forEach((el) => {
      el.addEventListener("click", () => {
        openMonthModal(Number(el.dataset.midx), Number(el.dataset.rorder));
      });
    });
  }

  // Fun Facts & Equivalents
  function renderFunFacts() {
    const mostVisitsMonth = [...enriched].sort((a, b) => b.count - a.count)[0];
    const maxBasketMonth = [...enriched].sort((a, b) => b.avgBasket - a.avgBasket)[0];
    const minBasketMonth = [...enriched].sort((a, b) => a.avgBasket - b.avgBasket)[0];
    const ratioDecJan = meta.maxMonthValue / meta.minMonthValue;
    const ratioMaxMinReceipt = maxReceiptObj.amount / minReceiptObj.amount;
    const visitEveryDays = meta.daysInYear / allReceipts.length;

    const facts = [
      {
        emoji: "🏃",
        tag: "Frecvență",
        big: `${allReceipts.length} vizite`,
        title: "Aproape zilnic la Lidl",
        text: `În cele 365 de zile din 2026 ai mers în medie o dată la ${fmtNum(visitEveryDays, 2)} zile (0,97 bonuri/zi).`
      },
      {
        emoji: "🏆",
        tag: "Record bonuri",
        big: `${mostVisitsMonth.count} bonuri`,
        title: `${mostVisitsMonth.name}, cea mai activă lună`,
        text: `În ${mostVisitsMonth.name} (${mostVisitsMonth.days} zile) ai făcut cumpărături de ${fmtNum(mostVisitsMonth.count / mostVisitsMonth.days, 2)} ori pe zi în medie.`
      },
      {
        emoji: "⚖️",
        tag: "Contrast extrem",
        big: `${fmtNum(ratioMaxMinReceipt, 0)}× diferență`,
        title: "Cel mai mic vs. cel mai mare bon",
        text: `Minimul: ${fmtMoney(minReceiptObj.amount)} (${minReceiptObj.monthName}). Maximul: ${fmtMoney(maxReceiptObj.amount)} (${maxReceiptObj.monthName}).`
      },
      {
        emoji: "🎄",
        tag: "Efect de sărbători",
        big: `${fmtNum(ratioDecJan, 2)}× mai mult`,
        title: "Decembrie vs. Ianuarie",
        text: `Decembrie (${fmtMoney(meta.maxMonthValue)}) a costat de peste 3 ori mai mult decât Ianuarie (${fmtMoney(meta.minMonthValue)}).`
      },
      {
        emoji: "🧺",
        tag: "Coș record",
        big: fmtMoney(maxBasketMonth.avgBasket),
        title: `Cel mai mare coș mediu: ${maxBasketMonth.name}`,
        text: `La polul opus, cel mai cumpătat coș mediu a fost în ${minBasketMonth.name} (${fmtMoney(minBasketMonth.avgBasket)}/bon).`
      },
      {
        emoji: "📅",
        tag: "Ritm săptămânal",
        big: fmtMoney(meta.dailyAvg * 7, 0),
        title: "Buget mediu pe săptămână",
        text: `Aproximativ ${fmtNum(allReceipts.length / 52, 1)} vizite/săptămână pe parcursul întregului an 2026.`
      }
    ];

    document.getElementById("factsGrid").innerHTML = facts
      .map(
        (f) => `
          <article class="fact-card">
            <div class="fact-head"><div class="fact-emoji">${f.emoji}</div><span class="fact-tag">${f.tag}</span></div>
            <div class="fact-big">${f.big}</div>
            <div class="fact-title">${f.title}</div>
            <p class="fact-text">${f.text}</p>
          </article>`
      )
      .join("");

    // Fun real-world equivalents (in RON base)
    const equivs = [
      { emoji: "☕", num: Math.round(meta.totalYear / 16), label: "cafele de specialitate (16 lei)" },
      { emoji: "✈️", num: Math.round(meta.totalYear / 2200), label: "city break-uri în Europa" },
      { emoji: "🍕", num: Math.round(meta.totalYear / 48), label: "pizza mari (48 lei)" },
      { emoji: "🛒", num: Math.round(meta.totalYear / annualAvgBasket), label: "coșuri medii Lidl" }
    ];
    document.getElementById("equivStrip").innerHTML = equivs
      .map(
        (eq) => `
          <div class="equiv-card">
            <div class="equiv-emoji">${eq.emoji}</div>
            <div class="equiv-num">≈ ${fmtNum(eq.num, 0)}</div>
            <div class="equiv-label">${eq.label}</div>
          </div>`
      )
      .join("");
  }

  // Tips
  function renderTips() {
    document.getElementById("tipsGrid").innerHTML = tips
      .map(
        (t) => `
          <article class="tip-card">
            <div class="fact-head"><div class="fact-emoji">${t.icon}</div><span class="fact-tag">${t.badge}</span></div>
            <div class="fact-title">${t.title}</div>
            <p class="fact-text">${t.text}</p>
            <div class="tip-impact">💰 Impact estimat: ${t.impact}</div>
          </article>`
      )
      .join("");
  }

  // Savings Simulator + Budget Target Check
  const simPct = document.getElementById("simPct");
  const simImpulse = document.getElementById("simImpulse");
  const simDec = document.getElementById("simDec");
  const budgetTarget = document.getElementById("budgetTarget");

  function updateSimulator() {
    const pct = Number(simPct.value);
    const imp = Number(simImpulse.value);
    const decCap = Number(simDec.value);
    const target = Number(budgetTarget.value);

    document.getElementById("simPctVal").textContent = `${pct}%`;
    document.getElementById("simImpulseVal").textContent = `${imp}%`;
    document.getElementById("simDecVal").textContent = fmtMoney(decCap, 0);
    document.getElementById("simDecHint").textContent = `În 2026 Decembrie a fost ${fmtMoney(meta.maxMonthValue)}.`;
    document.getElementById("smallSumLabel").textContent = fmtMoney(smallSumUnder20);
    document.getElementById("budgetTargetVal").textContent = `${fmtMoney(target, 0)}/lună`;

    const decSaving = Math.max(0, meta.maxMonthValue - decCap);
    const impulseSaving = smallSumUnder20 * (imp / 100);
    const baseRemaining = Math.max(0, meta.totalYear - decSaving - impulseSaving);
    const generalSaving = baseRemaining * (pct / 100);
    const totalSaved = decSaving + impulseSaving + generalSaving;
    const newTotal = meta.totalYear - totalSaved;

    document.getElementById("simTotalSaved").textContent = fmtMoney(totalSaved);
    document.getElementById("simPctSaved").textContent = `${fmtNum((totalSaved / meta.totalYear) * 100, 1)}% economisire față de 2026`;
    document.getElementById("simNewTotal").textContent = fmtMoney(newTotal);
    document.getElementById("simNewMonthly").textContent = fmtMoney(newTotal / 12);

    // Budget target pills
    const underCount = enriched.filter((m) => m.total <= target).length;
    document.getElementById("budgetSummaryHint").innerHTML =
      `Cu acest plafon, <strong>${underCount}/12 luni</strong> din 2026 s-ar fi încadrat în buget (diferență anuală: <strong>${fmtMoney(target * 12 - meta.totalYear, 0)}</strong>).`;
    document.getElementById("budgetCheckPills").innerHTML = enriched
      .map(
        (m) => `<span class="budget-pill ${m.total <= target ? "budget-ok" : "budget-over"}" data-idx="${m.index}" title="${fmtMoney(m.total)}">${m.total <= target ? "✓" : "✕"} ${m.short}</span>`
      )
      .join("");
    document.querySelectorAll(".budget-pill").forEach((p) => {
      p.addEventListener("click", () => openMonthModal(Number(p.dataset.idx)));
    });
  }
  [simPct, simImpulse, simDec, budgetTarget].forEach((el) => el.addEventListener("input", updateSimulator));

  // Receipt Explorer
  const monthFilterEl = document.getElementById("receiptMonthFilter");
  const bucketFilterEl = document.getElementById("receiptBucketFilter");
  const sortFilterEl = document.getElementById("receiptSort");
  const searchFilterEl = document.getElementById("receiptSearch");

  monthFilterEl.innerHTML =
    `<option value="all">Toate lunile (Ian–Dec)</option>` +
    enriched.map((m) => `<option value="${m.index}">${m.name} (${m.count} bon.)</option>`).join("");

  document.getElementById("resetReceiptsBtn").addEventListener("click", () => {
    monthFilterEl.value = "all";
    bucketFilterEl.value = "all";
    sortFilterEl.value = "order";
    searchFilterEl.value = "";
    renderReceipts();
  });

  function renderReceipts() {
    const mVal = monthFilterEl.value;
    const bVal = bucketFilterEl.value;
    const sVal = sortFilterEl.value;
    const q = searchFilterEl.value.trim().replace(",", ".");

    let list = [...allReceipts];
    if (mVal !== "all") list = list.filter((r) => r.monthIndex === Number(mVal));
    if (bVal === "lt20") list = list.filter((r) => r.amount < 20);
    if (bVal === "20_50") list = list.filter((r) => r.amount >= 20 && r.amount < 50);
    if (bVal === "lt50") list = list.filter((r) => r.amount < 50);
    if (bVal === "50_100") list = list.filter((r) => r.amount >= 50 && r.amount < 100);
    if (bVal === "100_150") list = list.filter((r) => r.amount >= 100 && r.amount < 150);
    if (bVal === "150_250") list = list.filter((r) => r.amount >= 150 && r.amount < 250);
    if (bVal === "gte250") list = list.filter((r) => r.amount >= 250);
    if (q) list = list.filter((r) => r.amount.toFixed(2).includes(q));

    if (sVal === "desc") list.sort((a, b) => b.amount - a.amount);
    else if (sVal === "asc") list.sort((a, b) => a.amount - b.amount);
    else list.sort((a, b) => a.order - b.order);

    const sum = list.reduce((s, r) => s + r.amount, 0);
    const avg = list.length ? sum / list.length : 0;

    document.getElementById("receiptStatsBar").innerHTML = `
      <span>Bonuri afișate: <strong>${list.length}</strong></span>
      <span>Total selecție: <strong>${fmtMoney(sum)}</strong></span>
      <span>Medie selecție: <strong>${fmtMoney(avg)}</strong></span>
      ${list.length ? `<span>Interval: <strong>${fmtMoney(Math.min(...list.map((r) => r.amount)))} – ${fmtMoney(Math.max(...list.map((r) => r.amount)))}</strong></span>` : ""}`;

    document.getElementById("receiptGrid").innerHTML = list.length
      ? list
          .map(
            (r) => `<span class="receipt-chip ${getReceiptClass(r.amount)}" data-midx="${r.monthIndex}" data-rorder="${r.inMonthOrder}" title="Click pentru graficul lunii ${r.monthName}">
              <span class="chip-month">${r.monthShort}</span>
              ${fmtMoney(r.amount)}
            </span>`
          )
          .join("")
      : `<div style="color:var(--text-soft); padding:12px;">Nu există bonuri care să corespundă filtrelor selectate.</div>`;

    document.querySelectorAll("#receiptGrid .receipt-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        openMonthModal(Number(chip.dataset.midx), Number(chip.dataset.rorder));
      });
    });
  }
  [monthFilterEl, bucketFilterEl, sortFilterEl].forEach((el) => el.addEventListener("change", renderReceipts));
  searchFilterEl.addEventListener("input", renderReceipts);

  // Sortable Table
  function renderTable() {
    document.querySelectorAll("#monthsTable th[data-sort]").forEach((th) => {
      th.classList.toggle("sorted", th.dataset.sort === sortKey);
      const arrow = th.querySelector(".sort-arrow");
      if (arrow) arrow.textContent = th.dataset.sort === sortKey ? (sortDir === 1 ? "↑" : "↓") : "↕";
    });

    const data = [...enriched].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === "string") return av.localeCompare(bv, "ro") * sortDir;
      return (av - bv) * sortDir;
    });

    document.getElementById("tableBody").innerHTML = data
      .map((m) => {
        const badge = getLevelBadge(m);
        const deltaHtml =
          m.delta === null
            ? `<span style="color:var(--text-soft);">—</span>`
            : `<span class="${m.delta >= 0 ? "delta-up" : "delta-down"}">${m.delta >= 0 ? "▲" : "▼"} ${fmtNum(Math.abs(m.deltaPct), 1)}%</span>`;
        return `
          <tr data-idx="${m.index}">
            <td>${m.index}</td>
            <td><strong>${m.name}</strong></td>
            <td><strong>${fmtMoney(m.total)}</strong></td>
            <td>${fmtNum(m.share, 2)}%</td>
            <td>${fmtMoney(m.perDay)}</td>
            <td>${m.count}</td>
            <td>${fmtMoney(m.avgBasket)}</td>
            <td>${fmtMoney(m.maxReceipt)}</td>
            <td>${deltaHtml}</td>
            <td><span class="status-pill ${badge.cls}">${badge.label}</span></td>
          </tr>`;
      })
      .join("");

    document.getElementById("tableFoot").innerHTML = `
      <tr>
        <td colspan="2">Total / Medie 2026</td>
        <td>${fmtMoney(meta.totalYear)}</td>
        <td>100,00%</td>
        <td>${fmtMoney(meta.dailyAvg)}</td>
        <td>${allReceipts.length}</td>
        <td>${fmtMoney(annualAvgBasket)}</td>
        <td>${fmtMoney(maxReceiptObj.amount)}</td>
        <td>—</td>
        <td><span class="status-pill pill-mid">An complet</span></td>
      </tr>`;

    document.querySelectorAll("#tableBody tr").forEach((tr) => {
      tr.addEventListener("click", () => openMonthModal(Number(tr.dataset.idx)));
    });
  }

  document.querySelectorAll("#monthsTable th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      if (sortKey === k) sortDir *= -1;
      else {
        sortKey = k;
        sortDir = k === "index" || k === "name" ? 1 : -1;
      }
      renderTable();
    });
  });

  // =========================================================================
  // UPGRADED MONTH DETAIL MODAL (WITH INTERACTIVE CHART OF ALL RECEIPTS!)
  // =========================================================================
  const modal = document.getElementById("monthModal");
  const modalClose = document.getElementById("modalClose");

  function openMonthModal(idx, highlightReceiptOrder = null) {
    activeModalIdx = idx;
    modalHighlightedOrder = highlightReceiptOrder;
    modalChipFilter = "all";
    document.querySelectorAll("#modalChipFilter .filter-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.mfilter === "all");
    });
    renderModalContent();
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeModal() {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    activeModalIdx = null;
    modalHighlightedOrder = null;
    hideTooltip();
  }

  modalClose.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  document.getElementById("modalPrevBtn").addEventListener("click", () => {
    if (activeModalIdx === null) return;
    openMonthModal(activeModalIdx === 1 ? 12 : activeModalIdx - 1);
  });
  document.getElementById("modalNextBtn").addEventListener("click", () => {
    if (activeModalIdx === null) return;
    openMonthModal(activeModalIdx === 12 ? 1 : activeModalIdx + 1);
  });

  document.getElementById("modalExportCsvBtn").addEventListener("click", () => {
    const m = enriched.find((x) => x.index === activeModalIdx);
    if (!m) return;
    const header = `Nr_bon,Luna,Suma_${currency},Suma_RON\n`;
    const rows = m.receipts
      .map((v, i) => `${i + 1},${m.name},${conv(v).toFixed(2)},${v.toFixed(2)}`)
      .join("\n");
    downloadCsv(`Bonuri_Lidl_${m.name}_2026.csv`, header + rows);
  });

  document.querySelectorAll("#modalChartModeTabs .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#modalChartModeTabs .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      modalChartMode = btn.dataset.mmode;
      renderModalChart();
    });
  });

  document.querySelectorAll("#modalChipFilter .filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#modalChipFilter .filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      modalChipFilter = btn.dataset.mfilter;
      renderModalChips();
    });
  });

  function renderModalContent() {
    const m = enriched.find((x) => x.index === activeModalIdx);
    if (!m) return;
    const vsAvgMonth = ((m.total - meta.monthlyAvg) / meta.monthlyAvg) * 100;

    document.getElementById("modalKicker").textContent = `Trimestrul ${m.quarter} · ${m.season} · ${m.days} zile · ${fmtNum(m.share, 2)}% din an`;
    document.getElementById("modalTitle").textContent = `${m.name} 2026`;
    document.getElementById("modalRank").textContent = `#${m.rank} din 12`;

    document.getElementById("modalKpis").innerHTML = `
      <div class="modal-kpi">
        <div class="modal-kpi-label">Total lună</div>
        <div class="modal-kpi-val">${fmtMoney(m.total)}</div>
        <div class="modal-kpi-sub">${vsAvgMonth >= 0 ? "+" : ""}${fmtNum(vsAvgMonth, 1)}% vs. medie</div>
      </div>
      <div class="modal-kpi">
        <div class="modal-kpi-label">Nr. bonuri</div>
        <div class="modal-kpi-val">${m.count}</div>
        <div class="modal-kpi-sub">${fmtNum(m.count / m.days, 2)} vizite/zi</div>
      </div>
      <div class="modal-kpi">
        <div class="modal-kpi-label">Coș mediu</div>
        <div class="modal-kpi-val">${fmtMoney(m.avgBasket)}</div>
        <div class="modal-kpi-sub">Mediană: ${fmtMoney(m.medianBasket)}</div>
      </div>
      <div class="modal-kpi">
        <div class="modal-kpi-label">Bon minim</div>
        <div class="modal-kpi-val">${fmtMoney(m.minReceipt)}</div>
        <div class="modal-kpi-sub">Medie/zi: ${fmtMoney(m.perDay)}</div>
      </div>
      <div class="modal-kpi">
        <div class="modal-kpi-label">Bon maxim</div>
        <div class="modal-kpi-val">${fmtMoney(m.maxReceipt)}</div>
        <div class="modal-kpi-sub">${fmtNum((m.maxReceipt / m.total) * 100, 1)}% din lună</div>
      </div>`;

    const cUnder50 = m.receipts.filter((v) => v < 50).length;
    const c50_150 = m.receipts.filter((v) => v >= 50 && v < 150).length;
    const c150_250 = m.receipts.filter((v) => v >= 150 && v < 250).length;
    const cOver250 = m.receipts.filter((v) => v >= 250).length;

    document.getElementById("modalMiniBuckets").innerHTML = `
      <div class="mini-bucket" style="border-left:3px solid #10b981;"><span>&lt; ${fmtMoney(50, 0)}</span><span>${cUnder50}</span></div>
      <div class="mini-bucket" style="border-left:3px solid #0050aa;"><span>${fmtNum(conv(50), 0)}–${fmtNum(conv(150), 0)} ${currLabel()}</span><span>${c50_150}</span></div>
      <div class="mini-bucket" style="border-left:3px solid #f59e0b;"><span>${fmtNum(conv(150), 0)}–${fmtNum(conv(250), 0)} ${currLabel()}</span><span>${c150_250}</span></div>
      <div class="mini-bucket" style="border-left:3px solid #e60a14;"><span>≥ ${fmtMoney(250, 0)}</span><span>${cOver250}</span></div>`;

    renderModalChart();
    renderModalChips();
    if (modalHighlightedOrder !== null) {
      setTimeout(() => {
        const activeChip = document.querySelector("#modalReceiptGrid .receipt-chip.is-active");
        if (activeChip) activeChip.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 120);
    }
  }

  function renderModalChart() {
    const m = enriched.find((x) => x.index === activeModalIdx);
    if (!m) return;
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const textMuted = isDark ? "#9eb0cc" : "#526077";
    const gridColor = isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.08)";
    const avgColor = isDark ? "#ffea00" : "#003578";
    const annualColor = "#a855f7";

    let items = m.receipts.map((val, i) => ({ order: i + 1, amount: val }));
    if (modalChartMode === "desc") items.sort((a, b) => b.amount - a.amount);
    else if (modalChartMode === "asc") items.sort((a, b) => a.amount - b.amount);

    const w = 840, h = 230;
    const pad = { top: 24, right: 18, bottom: 32, left: 56 };
    const iw = w - pad.left - pad.right;
    const ih = h - pad.top - pad.bottom;

    let svg = `<svg class="chart-svg" viewBox="0 0 ${w} ${h}">`;

    if (modalChartMode === "cum") {
      let running = 0;
      const cumItems = items.map((it) => {
        running += it.amount;
        return { ...it, cum: running };
      });
      const maxC = Math.max(m.total * 1.08, 100);
      const xPos = (i) => pad.left + (i / Math.max(cumItems.length - 1, 1)) * iw;
      const yPos = (v) => pad.top + ih - (v / maxC) * ih;
      const pts = cumItems.map((it, i) => `${xPos(i)},${yPos(it.cum)}`).join(" ");
      const areaPts = `${pad.left},${pad.top + ih} ${pts} ${pad.left + iw},${pad.top + ih}`;

      svg += `<defs><linearGradient id="modalArea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0050aa" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#0050aa" stop-opacity="0.02"/>
      </linearGradient></defs>`;

      for (let k = 0; k <= 4; k++) {
        const val = (maxC / 4) * k;
        const y = yPos(val);
        svg += `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="${gridColor}" stroke-width="1"/>`;
        svg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="${textMuted}" font-size="10" font-weight="600">${fmtNum(conv(val), 0)}</text>`;
      }
      svg += `<polygon points="${areaPts}" fill="url(#modalArea)"/>`;
      svg += `<polyline points="${pts}" fill="none" stroke="#0050aa" stroke-width="2.8" stroke-linejoin="round"/>`;
      cumItems.forEach((it, i) => {
        const cx = xPos(i);
        const cy = yPos(it.cum);
        const isHi = modalHighlightedOrder === it.order ? "is-active" : "";
        svg += `
          <g class="chart-hit modal-bar ${isHi}" data-order="${it.order}" data-amount="${it.amount}" data-cum="${it.cum}" style="cursor:pointer;">
            <circle cx="${cx}" cy="${cy}" r="10" fill="transparent"/>
            <circle cx="${cx}" cy="${cy}" r="${modalHighlightedOrder === it.order ? 6.5 : 4}" fill="${getReceiptColor(it.amount)}" stroke="#fff" stroke-width="1.5"/>
          </g>`;
      });
      document.getElementById("modalChartSub").textContent = `Cumulat pas cu pas până la ${fmtMoney(m.total)} (${m.count} bonuri)`;
    } else {
      const maxVal = Math.max(m.maxReceipt, annualAvgBasket) * 1.12;
      const yPos = (v) => pad.top + ih - (v / maxVal) * ih;
      const slotW = iw / items.length;
      const barW = Math.max(slotW * 0.72, 4);

      for (let k = 0; k <= 4; k++) {
        const val = (maxVal / 4) * k;
        const y = yPos(val);
        svg += `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="${gridColor}" stroke-width="1"/>`;
        svg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="${textMuted}" font-size="10" font-weight="600">${fmtNum(conv(val), 0)}</text>`;
      }

      items.forEach((it, i) => {
        const x = pad.left + i * slotW + (slotW - barW) / 2;
        const y = yPos(it.amount);
        const bh = Math.max(pad.top + ih - y, 2);
        const isHi = modalHighlightedOrder === it.order ? "is-active" : "";
        svg += `
          <g class="chart-hit modal-bar ${isHi}" data-order="${it.order}" data-amount="${it.amount}" style="cursor:pointer;">
            <rect class="bar-grow" style="animation-delay:${i * 12}ms;" x="${x}" y="${y}" width="${barW}" height="${bh}" rx="3.5" fill="${getReceiptColor(it.amount)}" opacity="0.92"/>
            ${items.length <= 28 || i % 2 === 0 ? `<text x="${x + barW / 2}" y="${h - 12}" text-anchor="middle" fill="${textMuted}" font-size="9" font-weight="700">#${it.order}</text>` : ""}
          </g>`;
      });

      // Monthly average dashed line
      const ay = yPos(m.avgBasket);
      svg += `<line x1="${pad.left}" y1="${ay}" x2="${w - pad.right}" y2="${ay}" stroke="${avgColor}" stroke-width="2" stroke-dasharray="5 4"/>`;
      svg += `<text x="${w - pad.right - 2}" y="${ay - 5}" text-anchor="end" fill="${avgColor}" font-size="10" font-weight="800">Medie lună: ${fmtMoney(m.avgBasket)}</text>`;

      // Annual average basket dotted line
      const any = yPos(annualAvgBasket);
      svg += `<line x1="${pad.left}" y1="${any}" x2="${w - pad.right}" y2="${any}" stroke="${annualColor}" stroke-width="1.5" stroke-dasharray="2 3" opacity="0.85"/>`;
      svg += `<text x="${pad.left + 4}" y="${any - 5}" fill="${annualColor}" font-size="9.5" font-weight="800">Medie an: ${fmtMoney(annualAvgBasket)}</text>`;

      document.getElementById("modalChartSub").textContent = `Linie punctată: media lunii (${fmtMoney(m.avgBasket)}) · Mov: media anuală (${fmtMoney(annualAvgBasket)})`;
    }

    svg += `</svg>`;
    const wrap = document.getElementById("modalChartWrap");
    wrap.innerHTML = svg;

    wrap.querySelectorAll(".modal-bar").forEach((bar) => {
      const order = Number(bar.dataset.order);
      const amount = Number(bar.dataset.amount);
      const cum = bar.dataset.cum ? Number(bar.dataset.cum) : null;
      const diffPct = ((amount - m.avgBasket) / m.avgBasket) * 100;

      bar.addEventListener("mouseenter", (e) => {
        highlightModalReceipt(order);
        showTooltip(
          e,
          `<div class="tooltip-title">Bon #${order} · ${m.name}</div>
           <div>Sumă: <strong>${fmtMoney(amount)}</strong></div>
           <div>Pondere în lună: <strong>${fmtNum((amount / m.total) * 100, 1)}%</strong></div>
           <div>Vs. media lunii: <strong>${diffPct >= 0 ? "+" : ""}${fmtNum(diffPct, 0)}%</strong></div>
           ${cum !== null ? `<div>Cumulat: <strong>${fmtMoney(cum)}</strong></div>` : ""}`
        );
      });
      bar.addEventListener("mousemove", moveTooltip);
      bar.addEventListener("mouseleave", () => {
        hideTooltip();
        highlightModalReceipt(modalHighlightedOrder);
      });
      bar.addEventListener("click", () => {
        modalHighlightedOrder = modalHighlightedOrder === order ? null : order;
        highlightModalReceipt(modalHighlightedOrder);
      });
    });
  }

  function renderModalChips() {
    const m = enriched.find((x) => x.index === activeModalIdx);
    if (!m) return;
    let list = m.receipts.map((v, i) => ({ order: i + 1, amount: v }));
    if (modalChipFilter === "lt50") list = list.filter((x) => x.amount < 50);
    if (modalChipFilter === "aboveAvg") list = list.filter((x) => x.amount > m.avgBasket);
    if (modalChipFilter === "gte150") list = list.filter((x) => x.amount >= 150);

    const grid = document.getElementById("modalReceiptGrid");
    // Also update modal chip filter pill text for active currency
    const pills = document.querySelectorAll("#modalChipFilter .filter-pill");
    if (pills.length >= 4) {
      pills[1].textContent = `< ${fmtMoney(50, 0)}`;
      pills[3].textContent = `≥ ${fmtMoney(150, 0)}`;
    }
    grid.innerHTML = list.length
      ? list
          .map(
            (r) => `<span class="receipt-chip ${getReceiptClass(r.amount)} ${modalHighlightedOrder === r.order ? "is-active" : ""}" data-order="${r.order}">
              <span class="chip-month">#${r.order}</span>${fmtMoney(r.amount)}
            </span>`
          )
          .join("")
      : `<div style="color:var(--text-soft); padding:10px;">Niciun bon în acest filtru.</div>`;

    grid.querySelectorAll(".receipt-chip").forEach((chip) => {
      const ord = Number(chip.dataset.order);
      chip.addEventListener("mouseenter", () => highlightModalReceipt(ord));
      chip.addEventListener("mouseleave", () => highlightModalReceipt(modalHighlightedOrder));
      chip.addEventListener("click", () => {
        modalHighlightedOrder = modalHighlightedOrder === ord ? null : ord;
        highlightModalReceipt(modalHighlightedOrder);
      });
    });
  }

  function highlightModalReceipt(order) {
    document.querySelectorAll("#modalChartWrap .modal-bar").forEach((el) => {
      el.classList.toggle("is-active", Number(el.dataset.order) === order);
    });
    document.querySelectorAll("#modalReceiptGrid .receipt-chip").forEach((el) => {
      el.classList.toggle("is-active", Number(el.dataset.order) === order);
    });
  }

  // Command Palette (Ctrl+K)
  const paletteBackdrop = document.getElementById("paletteBackdrop");
  const paletteInput = document.getElementById("paletteInput");
  const paletteResults = document.getElementById("paletteResults");

  function openPalette() {
    paletteBackdrop.classList.add("open");
    paletteBackdrop.setAttribute("aria-hidden", "false");
    paletteInput.value = "";
    renderPaletteResults("");
    setTimeout(() => paletteInput.focus(), 40);
  }
  function closePalette() {
    paletteBackdrop.classList.remove("open");
    paletteBackdrop.setAttribute("aria-hidden", "true");
  }

  document.getElementById("openPaletteBtn").addEventListener("click", openPalette);
  paletteBackdrop.addEventListener("click", (e) => {
    if (e.target === paletteBackdrop) closePalette();
  });

  function renderPaletteResults(query) {
    const q = query.trim().toLowerCase();
    const items = [];

    enriched.forEach((m) => {
      if (!q || m.name.toLowerCase().includes(q) || m.season.toLowerCase().includes(q)) {
        items.push({
          label: `📅 ${m.name} 2026`,
          sub: `${fmtMoney(m.total)} · ${m.count} bon.`,
          action: () => { closePalette(); openMonthModal(m.index); }
        });
      }
    });

    const sections = [
      { id: "evolutie", label: "📊 Evoluția lunară" },
      { id: "heatmap", label: "🗺️ Harta de intensitate & anotimpuri" },
      { id: "comparator", label: "⚖️ Comparator Lună vs. Lună" },
      { id: "top-bonuri", label: "🏆 Top 10 bonuri record" },
      { id: "fun-facts", label: "✨ Fun Facts & echivalențe" },
      { id: "simulator", label: "💡 Simulator de economii & obiectiv 2027" },
      { id: "bonuri", label: "🧾 Exploratorul celor 354 de bonuri" },
      { id: "tabel", label: "📋 Tabel comparativ complet" }
    ];
    sections.forEach((s) => {
      if (!q || s.label.toLowerCase().includes(q)) {
        items.push({
          label: s.label,
          sub: "Secțiune",
          action: () => { closePalette(); document.getElementById(s.id).scrollIntoView({ behavior: "smooth" }); }
        });
      }
    });

    if (q && /\d/.test(q)) {
      const qNum = q.replace(",", ".");
      allReceipts
        .filter((r) => r.amount.toFixed(2).includes(qNum))
        .slice(0, 8)
        .forEach((r) => {
          items.push({
            label: `🧾 Bon ${fmtMoney(r.amount)} (${r.monthName} #${r.inMonthOrder})`,
            sub: "Deschide graficul lunii",
            action: () => { closePalette(); openMonthModal(r.monthIndex, r.inMonthOrder); }
          });
        });
    }

    paletteResults.innerHTML = items.length
      ? items.map((it, i) => `<div class="palette-item" data-i="${i}"><span>${it.label}</span><small>${it.sub}</small></div>`).join("")
      : `<div style="padding:16px; color:var(--text-soft); text-align:center;">Niciun rezultat pentru „${query}”.</div>`;

    paletteResults.querySelectorAll(".palette-item").forEach((el) => {
      el.addEventListener("click", () => items[Number(el.dataset.i)].action());
    });
  }
  paletteInput.addEventListener("input", () => renderPaletteResults(paletteInput.value));

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (paletteBackdrop.classList.contains("open")) closePalette();
      else openPalette();
    } else if (e.key === "Escape") {
      if (paletteBackdrop.classList.contains("open")) closePalette();
      else if (activeModalIdx !== null) closeModal();
    } else if (activeModalIdx !== null && e.key === "ArrowLeft") {
      openMonthModal(activeModalIdx === 1 ? 12 : activeModalIdx - 1);
    } else if (activeModalIdx !== null && e.key === "ArrowRight") {
      openMonthModal(activeModalIdx === 12 ? 1 : activeModalIdx + 1);
    }
  });

  // CSV Export helper
  function downloadCsv(filename, content) {
    const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  document.getElementById("exportCsvBtn").addEventListener("click", () => {
    const header = `Nr,Luna,Suma_${currency},Procent_an,Medie_zi_${currency},Nr_bonuri,Cos_mediu_${currency},Bon_minim_${currency},Bon_maxim_${currency}\n`;
    const rows = enriched
      .map(
        (m) =>
          `${m.index},${m.name},${conv(m.total).toFixed(2)},${m.share.toFixed(2)},${conv(m.perDay).toFixed(2)},${m.count},${conv(m.avgBasket).toFixed(2)},${conv(m.minReceipt).toFixed(2)},${conv(m.maxReceipt).toFixed(2)}`
      )
      .join("\n");
    downloadCsv(`CheltuieliLidl2026_raport_${currency}.csv`, header + rows);
  });

  // Render all views
  function renderAll() {
    renderHeroAndKpis();
    renderMainChart();
    renderHeatmap();
    renderQuarters();
    renderHistogram();
    renderComparator();
    renderTopReceipts();
    renderFunFacts();
    renderTips();
    updateSimulator();
    renderReceipts();
    renderTable();
  }

  syncCurrencyButtons();
  renderAll();
  animateInitialHero();
})();
