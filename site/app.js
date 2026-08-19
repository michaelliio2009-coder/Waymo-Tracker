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

async function main() {
  const [serviceAreas, regulatory, nhtsa, sec, dmv, cpuc] = await Promise.all([
    loadJSON("service_areas.json"),
    loadJSON("regulatory_filings.json"),
    loadJSON("nhtsa_incidents.json"),
    loadJSON("sec_mentions.json"),
    loadJSON("ca_dmv_permits.json"),
    loadJSON("cpuc_permits.json"),
  ]);

  renderServiceAreas(serviceAreas);
  renderRegulatory(regulatory);
  renderNhtsa(nhtsa);
  renderSec(sec);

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
