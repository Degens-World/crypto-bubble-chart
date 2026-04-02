'use strict';

const COINGECKO = 'https://api.coingecko.com/api/v3';
const REFRESH_MS = 90000; // 90s

let coins = [];
let bubbles = [];
let metric = 'price_change_percentage_24h';
let searchQuery = '';
let hoveredIdx = -1;
let selectedIdx = -1;
let animationId = null;
let layoutReady = false;
let dpr = window.devicePixelRatio || 1;

const canvas = document.getElementById('bubble-canvas');
const ctx = canvas.getContext('2d');
const tooltip = document.getElementById('tooltip');
const loadingOverlay = document.getElementById('loading-overlay');
const coinPanel = document.getElementById('coin-panel');
const panelContent = document.getElementById('panel-content');
const lastUpdateEl = document.getElementById('last-update');
const marketTotalEl = document.getElementById('market-total');
const searchInput = document.getElementById('search');

// ── Color mapping ──────────────────────────────────────────────
function changeColor(val, alpha = 1) {
  if (val == null) return `rgba(50,55,70,${alpha})`;
  const clamped = Math.max(-15, Math.min(15, val));
  if (clamped >= 0) {
    const t = clamped / 15;
    const r = Math.round(0 + t * 0);
    const g = Math.round(120 + t * 110);
    const b = Math.round(60 + t * -40);
    return `rgba(${r},${g},${b},${alpha})`;
  } else {
    const t = Math.abs(clamped) / 15;
    const r = Math.round(150 + t * 105);
    const g = Math.round(30 + t * -20);
    const b = Math.round(30 + t * -15);
    return `rgba(${r},${g},${b},${alpha})`;
  }
}

function glowColor(val) {
  if (val == null) return 'rgba(100,100,120,0.3)';
  return val >= 0
    ? `rgba(0,${Math.round(180 + val * 5)},80,0.35)`
    : `rgba(${Math.round(200 + Math.abs(val) * 3)},30,30,0.35)`;
}

// ── Layout: force-directed circle packing ─────────────────────
function buildLayout(w, h) {
  const logMax = Math.log(Math.max(...coins.map(c => c.market_cap || 1)));
  const logMin = Math.log(Math.min(...coins.map(c => c.market_cap || 1)));
  const range  = logMax - logMin || 1;

  // Compute radii — scale to canvas area so bubbles fill it nicely
  const area = w * h;
  const totalArea = coins.reduce((s, c) => s + Math.log(c.market_cap || 1) - logMin + 0.5, 0);
  const scaleFactor = Math.sqrt((area * 0.65) / (totalArea * Math.PI));

  bubbles = coins.map((coin, i) => {
    const logV = Math.log(coin.market_cap || 1) - logMin + 0.5;
    const r = Math.max(14, Math.min(90, Math.sqrt(logV) * scaleFactor));
    return {
      coin,
      r,
      x: w * 0.1 + Math.random() * w * 0.8,
      y: h * 0.1 + Math.random() * h * 0.8,
      vx: 0,
      vy: 0,
    };
  });

  // Force simulation — 300 iterations
  for (let iter = 0; iter < 300; iter++) {
    const alpha = 1 - iter / 300;

    for (let i = 0; i < bubbles.length; i++) {
      const a = bubbles[i];
      // Pull to center
      a.vx += (w / 2 - a.x) * 0.008 * alpha;
      a.vy += (h / 2 - a.y) * 0.008 * alpha;

      // Repel from neighbors
      for (let j = i + 1; j < bubbles.length; j++) {
        const b = bubbles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const minD = a.r + b.r + 3;
        if (dist < minD) {
          const force = (minD - dist) / dist * 0.55;
          a.vx -= dx * force;
          a.vy -= dy * force;
          b.vx += dx * force;
          b.vy += dy * force;
        }
      }
    }

    for (const b of bubbles) {
      b.vx *= 0.82;
      b.vy *= 0.82;
      b.x += b.vx;
      b.y += b.vy;
      b.x = Math.max(b.r + 2, Math.min(w - b.r - 2, b.x));
      b.y = Math.max(b.r + 2, Math.min(h - b.r - 2, b.y));
    }
  }

  layoutReady = true;
}

// ── Canvas draw ───────────────────────────────────────────────
function draw() {
  const W = canvas.width / dpr;
  const H = canvas.height / dpr;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(dpr, dpr);

  if (!layoutReady) { ctx.restore(); return; }

  const qLower = searchQuery.toLowerCase();

  bubbles.forEach((b, i) => {
    const val = b.coin[metric];
    const isHovered = i === hoveredIdx;
    const isSelected = i === selectedIdx;
    const isHighlighted = qLower && (
      b.coin.name.toLowerCase().includes(qLower) ||
      b.coin.symbol.toLowerCase().includes(qLower)
    );
    const isDimmed = qLower && !isHighlighted;

    const alpha = isDimmed ? 0.15 : 1;
    const base = changeColor(val, alpha);

    // Glow for hovered / selected / highlighted
    if ((isHovered || isSelected || isHighlighted) && !isDimmed) {
      ctx.save();
      ctx.shadowColor = glowColor(val);
      ctx.shadowBlur = isSelected ? 28 : 16;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = base;
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = base;
      ctx.fill();
    }

    // Border
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected
      ? '#ffffff'
      : isHovered
        ? 'rgba(255,255,255,0.5)'
        : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = isSelected ? 2 : 1;
    ctx.stroke();

    // Labels (skip tiny bubbles when dimmed)
    if (b.r >= 22 && !isDimmed) {
      ctx.save();
      ctx.font = `bold ${Math.min(b.r * 0.38, 13)}px 'Segoe UI', sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.coin.symbol.toUpperCase(), b.x, b.y - (b.r >= 35 ? 7 : 0));

      if (b.r >= 35) {
        const sign = val >= 0 ? '+' : '';
        ctx.font = `${Math.min(b.r * 0.28, 11)}px 'Segoe UI', sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText(
          val != null ? `${sign}${val.toFixed(1)}%` : '—',
          b.x, b.y + 9
        );
      }
      ctx.restore();
    }
  });

  ctx.restore();
}

// ── Resize ────────────────────────────────────────────────────
function resize() {
  const wrap = canvas.parentElement;
  const W = wrap.clientWidth;
  const H = wrap.clientHeight;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';

  if (coins.length) {
    layoutReady = false;
    buildLayout(W, H);
  }
  draw();
}

// ── Fetch data ────────────────────────────────────────────────
async function fetchCoins() {
  loadingOverlay.classList.remove('hidden');
  try {
    const url = `${COINGECKO}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=false&price_change_percentage=24h,7d`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('API error');
    coins = await res.json();

    // Total market cap
    const total = coins.reduce((s, c) => s + (c.market_cap || 0), 0);
    marketTotalEl.textContent = `Top 100 total mcap: $${formatNum(total)}`;

    const wrap = canvas.parentElement;
    buildLayout(wrap.clientWidth, wrap.clientHeight);
    draw();

    lastUpdateEl.textContent = 'Updated ' + new Date().toLocaleTimeString();
  } catch (e) {
    lastUpdateEl.textContent = 'Error: ' + e.message;
    console.error(e);
  } finally {
    loadingOverlay.classList.add('hidden');
  }
}

// ── Tooltip ───────────────────────────────────────────────────
function showTooltip(b, mouseX, mouseY) {
  const val = b.coin[metric];
  const sign = val >= 0 ? '+' : '';
  const cls  = val >= 0 ? 'up' : 'down';
  const label = metric.includes('7d') ? '7d' : '24h';

  tooltip.innerHTML = `
    <div class="t-name">${b.coin.name} <span style="opacity:.6;font-size:.75em">${b.coin.symbol.toUpperCase()}</span></div>
    <div class="t-price">$${b.coin.current_price?.toLocaleString() ?? '—'}</div>
    <div class="t-change ${cls}">${val != null ? sign + val.toFixed(2) + '%' : '—'} (${label})</div>
    <div class="t-mcap">MCap: $${formatNum(b.coin.market_cap)} &bull; Rank #${b.coin.market_cap_rank}</div>
  `;
  tooltip.classList.remove('hidden');

  const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
  const cw = canvas.offsetWidth,  ch = canvas.offsetHeight;
  let tx = mouseX + 14, ty = mouseY - th / 2;
  if (tx + tw > cw) tx = mouseX - tw - 14;
  if (ty < 4) ty = 4;
  if (ty + th > ch) ty = ch - th - 4;
  tooltip.style.left = tx + 'px';
  tooltip.style.top  = ty + 'px';
}

function hideTooltip() {
  tooltip.classList.add('hidden');
}

// ── Coin detail panel ─────────────────────────────────────────
function showPanel(b) {
  const c = b.coin;
  const ch24 = c.price_change_percentage_24h;
  const ch7  = c.price_change_percentage_7d_in_currency;
  const fmt  = v => v != null ? `${v >= 0 ? '+' : ''}${v.toFixed(2)}%` : '—';
  const cls  = v => v == null ? '' : v >= 0 ? 'up' : 'down';

  panelContent.innerHTML = `
    <img class="p-logo" src="${c.image}" alt="${c.name}" onerror="this.style.display='none'">
    <div class="p-name">${c.name}</div>
    <div class="p-symbol">${c.symbol.toUpperCase()}</div>
    <div class="rank-badge">#${c.market_cap_rank}</div>
    <div class="p-price">$${c.current_price?.toLocaleString() ?? '—'}</div>

    <div style="margin-top:14px">
      <div class="stat-row"><span class="s-label">24h Change</span><span class="s-val ${cls(ch24)}">${fmt(ch24)}</span></div>
      <div class="stat-row"><span class="s-label">7d Change</span><span class="s-val ${cls(ch7)}">${fmt(ch7)}</span></div>
      <div class="stat-row"><span class="s-label">Market Cap</span><span class="s-val">$${formatNum(c.market_cap)}</span></div>
      <div class="stat-row"><span class="s-label">Volume 24h</span><span class="s-val">$${formatNum(c.total_volume)}</span></div>
      <div class="stat-row"><span class="s-label">Circulating Supply</span><span class="s-val">${formatNum(c.circulating_supply)} ${c.symbol.toUpperCase()}</span></div>
      <div class="stat-row"><span class="s-label">24h High</span><span class="s-val">$${c.high_24h?.toLocaleString() ?? '—'}</span></div>
      <div class="stat-row"><span class="s-label">24h Low</span><span class="s-val">$${c.low_24h?.toLocaleString() ?? '—'}</span></div>
      <div class="stat-row"><span class="s-label">ATH</span><span class="s-val">$${c.ath?.toLocaleString() ?? '—'}</span></div>
      <div class="stat-row"><span class="s-label">ATH Change</span><span class="s-val ${cls(c.ath_change_percentage)}">${fmt(c.ath_change_percentage)}</span></div>
    </div>
  `;

  coinPanel.classList.remove('hidden');
}

function hidePanel() {
  coinPanel.classList.add('hidden');
  selectedIdx = -1;
  draw();
}

// ── Hit test ──────────────────────────────────────────────────
function hitTest(mx, my) {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    const dx = mx - b.x, dy = my - b.y;
    if (dx * dx + dy * dy <= b.r * b.r) return i;
  }
  return -1;
}

// ── Mouse events ──────────────────────────────────────────────
canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const idx = hitTest(mx, my);
  hoveredIdx = idx;
  canvas.style.cursor = idx >= 0 ? 'pointer' : 'default';
  if (idx >= 0) {
    showTooltip(bubbles[idx], mx, my);
  } else {
    hideTooltip();
  }
  draw();
});

canvas.addEventListener('mouseleave', () => {
  hoveredIdx = -1;
  hideTooltip();
  draw();
});

canvas.addEventListener('click', e => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const idx = hitTest(mx, my);
  if (idx >= 0) {
    selectedIdx = idx;
    showPanel(bubbles[idx]);
  } else {
    hidePanel();
  }
  draw();
});

// Touch support
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  const touch = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  const mx = touch.clientX - rect.left;
  const my = touch.clientY - rect.top;
  const idx = hitTest(mx, my);
  if (idx >= 0) {
    selectedIdx = idx;
    showPanel(bubbles[idx]);
    draw();
  }
}, { passive: false });

// ── Controls ──────────────────────────────────────────────────
document.querySelectorAll('[data-metric]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-metric]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    metric = btn.dataset.metric;
    draw();
  });
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value.trim();
  draw();
});

document.getElementById('refresh-btn').addEventListener('click', fetchCoins);
document.getElementById('close-panel').addEventListener('click', hidePanel);

// ── Number formatter ──────────────────────────────────────────
function formatNum(n) {
  if (n == null) return '—';
  if (n >= 1e12) return (n / 1e12).toFixed(2) + 'T';
  if (n >= 1e9)  return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6)  return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3)  return (n / 1e3).toFixed(1) + 'K';
  return n.toLocaleString();
}

// ── Auto-refresh ──────────────────────────────────────────────
let refreshTimer = null;
function scheduleRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    await fetchCoins();
    scheduleRefresh();
  }, REFRESH_MS);
}

// ── Init ──────────────────────────────────────────────────────
window.addEventListener('resize', resize);
resize();
fetchCoins().then(scheduleRefresh);
