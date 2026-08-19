const DATA_DIR = "../data/";

async function loadJSON(name) {
  try {
    const res = await fetch(DATA_DIR + name, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn(`Could not load ${name}:`, err);
    return null;
  }
}

function fmtDate(iso) {
  if (!iso) return "never run";
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function statusBadge(status) {
  const map = {
    commercial_driverless: ["good", "Commercial (driverless)"],
    announced_or_expanding: ["warn", "Announced / expanding"],
    testing: ["neutral", "Testing"],
    regulatory_context: ["neutral", "Regulatory note"],
  };
  const [cls, label] = map[status] || ["neutral", status || "unknown"];
  return `<span class="badge ${cls}">${label}</span>`;
}

function verifiedBadge(v) {
  return v
    ? `<span class="badge good">verified</span>`
    : `<span class="badge warn">check source</span>`;
}

function el(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function renderServiceAreas(data) {
  const body = document.getElementById("service-areas-body");
  const empty = document.getElementById("service-areas-empty");
  if (!data || !data.areas || !data.areas.length) {
    empty.style.display = "block";
    return;
  }
  empty.style.display = "none";
  for (const area of data.areas) {
    body.appendChild(
      el(`<tr>
        <td>${area.state}</td>
        <td>${area.metro}</td>
        <td>${statusBadge(area.status)}</td>
        <td>${verifiedBadge(area.verified)}</td>
        <td><a href="${area.source_url}" target="_blank" rel="noopener">source</a></td>
      </tr>`)
    );
  }
}

function renderRegulatory(data) {
  const body = document.getElementById("regulatory-body");
  const empty = document.getElementById("regulatory-empty");
  if (!data || !data.filings || !data.filings.length) {
    empty.style.display = "block";
    return;
  }
  empty.style.display = "none";
  for (const f of data.filings) {
    body.appendChild(
      el(`<tr>
        <td>${f.jurisdiction}</td>
        <td>${f.agency}</td>
        <td>${f.subject}</td>
        <td>${verifiedBadge(f.verified)}</td>
        <td><a href="${f.source_url}" target="_blank" rel="noopener">source</a></td>
      </tr>`)
    );
  }
}

function renderNhtsa(data) {
  const container = document.getElementById("nhtsa-bars");
  const meta = document.getElementById("nhtsa-meta");
  const total = document.getElementById("kpi-incidents");

  if (!data) return;
  total.textContent = data.total_waymo_incidents ?? "—";
  meta.textContent = `Last run: ${fmtDate(data.last_run)} · source: NHTSA SGO`;

  const byState = data.by_state || {};
  const entries = Object.entries(byState).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    container.innerHTML = `<div class="empty-state">No data yet — run <code>scripts/collect_nhtsa.py</code> to populate this.</div>`;
    return;
  }
  const max = Math.max(...entries.map(([, v]) => v));
  container.innerHTML = "";
  for (const [state, count] of entries) {
    const pct = Math.max(4, Math.round((count / max) * 100));
    container.appendChild(
      el(`<div class="bar-row">
        <span>${state}</span>
        <span class="bar-track"><span class="bar-fill" style="width:${pct}%"></span></span>
        <span>${count}</span>
      </div>`)
    );
  }
}

function renderSec(data) {
  const body = document.getElementById("sec-body");
  const empty = document.getElementById("sec-empty");
  const meta = document.getElementById("sec-meta");
  if (!data) return;
  meta.textContent = `Last run: ${fmtDate(data.last_run)} · source: SEC EDGAR full-text search`;
  if (!data.mentions || !data.mentions.length) {
    empty.style.display = "block";
    return;
  }
  empty.style.display = "none";
  for (const m of data.mentions) {
    body.appendChild(
      el(`<tr>
        <td>${m.filed || ""}</td>
        <td>${m.form || ""}</td>
        <td>${m.entity || ""}</td>
      </tr>`)
    );
  }
}

function formatNumber(n) {
  return new Intl.NumberFormat().format(Math.round(n));
}

function formatMonth(iso) {
  try {
    return new Date(iso + (iso.length <= 7 ? "-01" : "")).toLocaleDateString(undefined, {
      year: "numeric", month: "short",
    });
  } catch {
    return iso;
  }
}

// A dependency-free monthly line+area chart with a hover crosshair/tooltip.
// points: [{date: "YYYY-MM" | ISO date, value: number}]
function renderLineChart(container, points, { unit = "" } = {}) {
  if (!points || points.length < 2) {
    container.innerHTML = `<div class="empty-state">Not enough data points yet.</div>`;
    return;
  }

  const width = 640;
  const height = 200;
  const padL = 8, padR = 8, padT = 12, padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = points.map((p) => p.value);
  const minV = Math.min(0, ...values);
  const maxV = Math.max(...values);
  const range = maxV - minV || 1;

  const x = (i) => padL + (i / (points.length - 1)) * plotW;
  const y = (v) => padT + plotH - ((v - minV) / range) * plotH;

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${x(points.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${x(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const gridLines = [0, 0.5, 1]
    .map((f) => padT + plotH * f)
    .map((gy) => `<line class="chart-grid-line" x1="${padL}" y1="${gy.toFixed(1)}" x2="${width - padR}" y2="${gy.toFixed(1)}" />`)
    .join("");

  const last = points[points.length - 1];

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Line chart">
      ${gridLines}
      <path class="chart-area" d="${areaPath}" />
      <path class="chart-line" d="${linePath}" />
      <circle class="chart-endpoint" cx="${x(points.length - 1).toFixed(1)}" cy="${y(last.value).toFixed(1)}" r="3.5" />
      <line class="chart-crosshair" id="crosshair-${container.id}" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" />
      <circle class="chart-hover-dot" id="hoverdot-${container.id}" r="4" />
      <rect class="chart-hit-layer" x="0" y="0" width="${width}" height="${height}" />
    </svg>
    <div class="chart-tooltip" id="tooltip-${container.id}"></div>
  `;

  const svg = container.querySelector("svg");
  const hitLayer = container.querySelector(".chart-hit-layer");
  const crosshair = container.querySelector(`#crosshair-${container.id}`);
  const hoverDot = container.querySelector(`#hoverdot-${container.id}`);
  const tooltip = container.querySelector(`#tooltip-${container.id}`);

  function pointerToChartX(evt) {
    const rect = svg.getBoundingClientRect();
    const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const relX = ((clientX - rect.left) / rect.width) * width;
    let idx = Math.round(((relX - padL) / plotW) * (points.length - 1));
    return Math.max(0, Math.min(points.length - 1, idx));
  }

  function showAt(idx) {
    const p = points[idx];
    const px = x(idx), py = y(p.value);
    crosshair.setAttribute("x1", px.toFixed(1));
    crosshair.setAttribute("x2", px.toFixed(1));
    crosshair.style.opacity = 1;
    hoverDot.setAttribute("cx", px.toFixed(1));
    hoverDot.setAttribute("cy", py.toFixed(1));
    hoverDot.style.opacity = 1;

    const rect = svg.getBoundingClientRect();
    const leftPct = (px / width) * 100;
    const topPct = (py / height) * 100;
    tooltip.style.left = `${(leftPct / 100) * rect.width}px`;
    tooltip.style.top = `${(topPct / 100) * rect.height}px`;
    tooltip.textContent = `${formatMonth(p.date)} · ${formatNumber(p.value)}${unit ? " " + unit : ""}`;
    tooltip.style.opacity = 1;
  }

  function hide() {
    crosshair.style.opacity = 0;
    hoverDot.style.opacity = 0;
    tooltip.style.opacity = 0;
  }

  hitLayer.addEventListener("mousemove", (e) => showAt(pointerToChartX(e)));
  hitLayer.addEventListener("touchmove", (e) => showAt(pointerToChartX(e)));
  hitLayer.addEventListener("mouseleave", hide);
  hitLayer.addEventListener("touchend", hide);
}

function renderTrends(milesData, nhtsaData) {
  const milesMeta = document.getElementById("miles-meta");
  const milesChart = document.getElementById("miles-chart");
  if (milesData?.series?.length) {
    milesMeta.textContent = `Last run: ${fmtDate(milesData.last_run)} · ${milesData.series.length} months · source: CPUC via Our World in Data`;
    renderLineChart(milesChart, milesData.series.map((s) => ({ date: s.date, value: s.miles })), { unit: "mi" });
  } else {
    milesMeta.textContent = "Not yet run · source: CPUC via Our World in Data";
    milesChart.innerHTML = `<div class="empty-state">No data yet — run <code>scripts/collect_owid_miles.py</code> to populate this.</div>`;
  }

  const incMeta = document.getElementById("incidents-trend-meta");
  const incChart = document.getElementById("incidents-chart");
  const byMonth = nhtsaData?.by_month || {};
  const monthEntries = Object.entries(byMonth).sort((a, b) => (a[0] > b[0] ? 1 : -1));
  if (monthEntries.length) {
    incMeta.textContent = `Last run: ${fmtDate(nhtsaData.last_run)} · ${monthEntries.length} months · source: NHTSA SGO`;
    renderLineChart(incChart, monthEntries.map(([date, value]) => ({ date, value })), { unit: "incidents" });
  } else {
    incMeta.textContent = "Not yet run · source: NHTSA SGO";
    incChart.innerHTML = `<div class="empty-state">No data yet — run <code>scripts/collect_nhtsa.py</code> to populate this.</div>`;
  }
}

async function main() {
  const [serviceAreas, regulatory, nhtsa, sec, dmv, cpuc, miles] = await Promise.all([
    loadJSON("service_areas.json"),
    loadJSON("regulatory_filings.json"),
    loadJSON("nhtsa_incidents.json"),
    loadJSON("sec_mentions.json"),
    loadJSON("ca_dmv_permits.json"),
    loadJSON("cpuc_permits.json"),
    loadJSON("ca_driverless_miles.json"),
  ]);

  renderServiceAreas(serviceAreas);
  renderRegulatory(regulatory);
  renderNhtsa(nhtsa);
  renderSec(sec);
  renderTrends(miles, nhtsa);

  document.getElementById("kpi-areas").textContent = serviceAreas?.areas?.length ?? "—";
  document.getElementById("kpi-commercial").textContent = (
    serviceAreas?.areas?.filter((a) => a.status === "commercial_driverless").length ?? "—"
  );
  document.getElementById("kpi-filings").textContent = regulatory?.filings?.length ?? "—";

  document.getElementById("dmv-meta").textContent =
    `Last run: ${fmtDate(dmv?.last_run)} · ${dmv?.permit_holders?.length ?? 0} matching rows found`;
  document.getElementById("cpuc-meta").textContent =
    `Last run: ${fmtDate(cpuc?.last_run)} · ${cpuc?.permit_holders?.length ?? 0} matching rows found`;
}

main();
