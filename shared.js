const BESTCS_API_URL = "https://script.google.com/macros/s/AKfycbwlfr073aB7XYBCHQlfeE7UTk_2kQzshz2M9oLQfPTdiKU-gGMSz8gyNWmNfYdKSWf3/exec";

const BULAN_ID = [
  "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const DEFAULT_CS_LIST = [
  "PUTRI RAHAYU",
  "HAURA PUTRI AZIZI",
  "MUHAMMAD ARI RAFLI"
];

const KPI_WEIGHTS = {
  roleplay: 0.12, tryout: 0.08,
  prod: 0.25, fcr: 0.10,
  salesMob: 0.10, salesFix: 0.10, revenue: 0.05,
  churnMob: 0.06, churnFix: 0.06, healthyMob: 0.04, healthyFix: 0.04
};

function getApiUrl() {
  try {
    const ov = localStorage.getItem("bestcs_api_url_override");
    if (ov && /^https:\/\/script\.google\.com\/macros\/s\//.test(ov.trim())) return ov.trim();
  } catch (e) {}
  return BESTCS_API_URL;
}

function isApiConfigured() {
  return /^https:\/\/script\.google\.com\/macros\/s\//.test(getApiUrl());
}

async function apiGet(params) {
  if (!isApiConfigured()) throw new Error("URL Web App API belum diatur. Klik 'Atur URL API Sheet' di kiri bawah sidebar atau edit shared.js.");
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(getApiUrl() + "?" + qs, { method: "GET", redirect: "follow" });
  const text = await res.text();
  try { return JSON.parse(text); } catch (e) { throw new Error("Respon server bukan JSON. Pastikan Deploy Web App akses = Anyone."); }
}

async function apiPost(payload) {
  if (!isApiConfigured()) throw new Error("URL Web App API belum diatur. Klik 'Atur URL API Sheet' di kiri bawah sidebar atau edit shared.js.");
  const res = await fetch(getApiUrl(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    redirect: "follow"
  });
  const text = await res.text();
  try { return JSON.parse(text); } catch (e) { throw new Error("Gagal simpan ke server. Pastikan Deploy Web App akses = Anyone."); }
}

function makeDefaultCsInput(namaCs, fixThrPct) {
  return {
    namaCs: namaCs || "",
    roleplayTarget: 100, roleplayAch: 100,
    tryoutTarget: 80, tryoutW1: 100, tryoutW2: 100, tryoutW3: 100, tryoutW4: "",
    hkCs: 25, custServed: 0,
    fcrTarget: 97, tiketMobile: 0, interaksiKip: 0,
    salesMobTarget: 30, salesMobAch: 0, salesMobThr: 80,
    salesFixTarget: 13, salesFixIh: 0, salesFixOrbit: 0, salesFixThr: fixThrPct || 85,
    revTarget: 3000000, revAch: 0,
    churnMobTarget: 80, churnMobRet: 0, churnMobBerhenti: 0,
    churnFixTarget: 75, churnFixRet: 0, churnFixBerhenti: 0,
    healthyMobTarget: 80, healthyMobM4: 0, healthyMobChurn: 0,
    healthyFixTarget: 99, healthyFixM4: 0, healthyFixChurn: 0,
    konseling: 0
  };
}

function parseOptNum(v) {
  if (v === "" || v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase();
  if (!s || s === "na" || s === "n/a" || s === "-") return null;
  const n = Number(s);
  return isNaN(n) ? null : n;
}

function calculateCsScore(inp, targetProd) {
  const num = v => { const n = Number(v); return isNaN(n) ? 0 : n; };

  const rpTarget = num(inp.roleplayTarget) || 100;
  const rpNilai = rpTarget > 0 ? num(inp.roleplayAch) / rpTarget : 0;
  const rpBobot = rpNilai * KPI_WEIGHTS.roleplay;

  const toTarget = num(inp.tryoutTarget) || 80;
  const toArr = [inp.tryoutW1, inp.tryoutW2, inp.tryoutW3, inp.tryoutW4].map(parseOptNum).filter(v => v !== null);
  const toAvg = toArr.length > 0 ? toArr.reduce((a, b) => a + b, 0) / toArr.length : 0;
  const toNilai = toTarget > 0 ? toAvg / toTarget : 0;
  const toBobot = toNilai * KPI_WEIGHTS.tryout;
  const compliance = rpBobot + toBobot;

  const hkCs = num(inp.hkCs), custServed = num(inp.custServed);
  const prodAch = hkCs > 0 ? custServed / hkCs : 0;
  const prodNilai = targetProd > 0 ? prodAch / targetProd : 0;
  const prodBobot = prodNilai * KPI_WEIGHTS.prod;

  const fcrTargetPct = (num(inp.fcrTarget) || 97) / 100;
  const interKip = num(inp.interaksiKip);
  const fcrAch = interKip > 0 ? Math.max(0, 1 - (num(inp.tiketMobile) / interKip)) : 0;
  const fcrNilai = fcrTargetPct > 0 ? fcrAch / fcrTargetPct : 0;
  const fcrBobot = fcrNilai * KPI_WEIGHTS.fcr;

  const konseling = num(inp.konseling) === 1 ? 1 : 0;
  const serviceRaw = prodBobot + fcrBobot;
  const service = konseling === 1 ? serviceRaw * 0.9 : serviceRaw;

  const smTarget = num(inp.salesMobTarget) || 30;
  const smThr = (num(inp.salesMobThr) || 80) / 100;
  const smPct = smTarget > 0 ? num(inp.salesMobAch) / smTarget : 0;
  const smNilai = smThr > 0 ? smPct / smThr : 0;
  const smBobot = smNilai * KPI_WEIGHTS.salesMob;

  const sfTarget = num(inp.salesFixTarget) || 13;
  const sfThr = (num(inp.salesFixThr) || 85) / 100;
  const sfPct = sfTarget > 0 ? (num(inp.salesFixIh) + num(inp.salesFixOrbit)) / sfTarget : 0;
  const sfNilai = sfThr > 0 ? sfPct / sfThr : 0;
  const sfBobot = sfNilai * KPI_WEIGHTS.salesFix;

  const revTarget = num(inp.revTarget) || 3000000;
  const revPct = revTarget > 0 ? num(inp.revAch) / revTarget : 0;
  const revBobot = revPct * KPI_WEIGHTS.revenue;
  const sales = smBobot + sfBobot + revBobot;

  const cmTarget = (num(inp.churnMobTarget) || 80) / 100;
  const cmRet = num(inp.churnMobRet), cmDen = cmRet + num(inp.churnMobBerhenti);
  const cmPct = (cmDen > 0 && cmTarget > 0) ? (cmRet / cmDen) / cmTarget : 0;
  const cmBobot = cmPct * KPI_WEIGHTS.churnMob;

  const cfTarget = (num(inp.churnFixTarget) || 75) / 100;
  const cfRet = num(inp.churnFixRet), cfDen = cfRet + num(inp.churnFixBerhenti);
  const cfPct = (cfDen > 0 && cfTarget > 0) ? (cfRet / cfDen) / cfTarget : 0;
  const cfBobot = cfPct * KPI_WEIGHTS.churnFix;

  const hmTarget = (num(inp.healthyMobTarget) || 80) / 100;
  const hmM4 = num(inp.healthyMobM4), hmDen = hmM4 + num(inp.healthyMobChurn);
  const hmPct = (hmDen > 0 && hmTarget > 0) ? (hmM4 / hmDen) / hmTarget : 0;
  const hmBobot = hmPct * KPI_WEIGHTS.healthyMob;

  const hfTarget = (num(inp.healthyFixTarget) || 99) / 100;
  const hfM4 = num(inp.healthyFixM4), hfDen = hfM4 + num(inp.healthyFixChurn);
  const hfPct = (hfDen > 0 && hfTarget > 0) ? (hfM4 / hfDen) / hfTarget : 0;
  const hfBobot = hfPct * KPI_WEIGHTS.healthyFix;

  const healthy = cmBobot + cfBobot + hmBobot + hfBobot;
  const total = compliance + service + sales + healthy;

  return {
    compliance, service, sales, healthy, total, konseling,
    detail: {
      rpNilai, rpBobot, toAvg, toNilai, toBobot,
      prodAch, prodNilai, prodBobot, fcrAch, fcrNilai, fcrBobot, serviceRaw,
      smPct, smNilai, smBobot, sfPct, sfNilai, sfBobot, revPct, revBobot,
      cmPct, cmBobot, cfPct, cfBobot, hmPct, hmBobot, hfPct, hfBobot
    }
  };
}

function fmtPct(v, dec = 2) { return ((Number(v || 0)) * 100).toFixed(dec) + "%"; }
function fmtRp(v) { return "Rp " + Math.round(Number(v || 0)).toLocaleString("id-ID"); }

function showToast(msg, type = "success") {
  let el = document.getElementById("globalToast");
  if (!el) {
    el = document.createElement("div");
    el.id = "globalToast";
    el.style.cssText = "position:fixed;bottom:20px;right:20px;z-index:9999;padding:11px 16px;border-radius:10px;color:#fff;font-size:13px;font-weight:700;box-shadow:0 10px 25px rgba(0,0,0,0.2);transition:all .2s;max-width:420px;font-family:Inter,sans-serif;";
    document.body.appendChild(el);
  }
  el.style.background = type === "error" ? "#dc2626" : type === "warn" ? "#d97706" : "#0f172a";
  el.textContent = msg;
  el.style.opacity = "1";
  el.style.transform = "translateY(0)";
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { el.style.opacity = "0"; el.style.transform = "translateY(10px)"; }, 3600);
}

/* ========================================================================
 * REVIEW PERFORMANCE DECK — SHARED SCHEMA, 3-MONTH HELPER & PPTX CHARTS
 * ======================================================================== */
const BULAN_UPPER = [
  "", "JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI",
  "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"
];

const DEFAULT_TEAM_PROFILE = [
  { nama: "Ifdal", jabatan: "SPV CCO Padang", level: "spv", shortName: "IFDAL", foto: "" },
  { nama: "SEPRYANDA YON", jabatan: "TL GraPARI Painan", level: "tl", shortName: "YON", foto: "" },
  { nama: "PUTRI RAHAYU", jabatan: "CSR GraPARI Painan", level: "csr", shortName: "RIRIN", foto: "" },
  { nama: "MUHAMAD ARI RAFLI", jabatan: "CSR GraPARI Painan", level: "csr", shortName: "ARI", foto: "" },
  { nama: "HAURA PUTRI AZIZI", jabatan: "CSR GraPARI Painan", level: "csr", shortName: "HAURA", foto: "" }
];

const KPI_DECK_ITEMS = [
  { key: "inWaitingTime",    label: "In Waiting Time",          shortLabel: "IN WAITING TIME",          group: "service",    defaultTarget: 80,  lineColor: "#111111" },
  { key: "fcrMobile",        label: "FCR Mobile",               shortLabel: "FCR MOBILE",               group: "service",    defaultTarget: 97,  lineColor: "#111111" },
  { key: "inSlaMobile",      label: "In SLA Mobile",            shortLabel: "IN SLA MOBILE",            group: "service",    defaultTarget: 95,  lineColor: "#111111" },
  { key: "tnpsMobile",       label: "TNPS Mobile",              shortLabel: "TNPS MOBILE",              group: "service",    defaultTarget: 97,  lineColor: "#111111" },
  { key: "tnpsFix",          label: "TNPS FIX",                 shortLabel: "TNPS FIXED",               group: "service",    defaultTarget: 55,  lineColor: "#111111" },
  { key: "reduceDetractor",  label: "Reduce Detractor Mobile",  shortLabel: "REDUCE DETRACTOR MOBILE",  group: "service",    defaultTarget: 55,  lineColor: "#00B4F0" },
  { key: "shiftingSelfcare", label: "Shifting to Selfcare",     shortLabel: "SHIFTING TO SELFCARE",     group: "service",    defaultTarget: 90,  lineColor: "#111111" },
  { key: "sopCompliance",    label: "SOP Compliance",           shortLabel: "SOP COMPLIANCE",           group: "compliance", defaultTarget: 80,  lineColor: "#111111" },
  { key: "manageOpDelivery", label: "Manage Operation Delivery",shortLabel: "MANAGE OP. DELIVERY",      group: "compliance", defaultTarget: 100, lineColor: "#111111" },
  { key: "attitude",         label: "Attitude",                 shortLabel: "ATTITUDE",                 group: "compliance", defaultTarget: 80,  lineColor: "#111111" },
  { key: "skill",            label: "Skill",                    shortLabel: "SKILL",                    group: "compliance", defaultTarget: 80,  lineColor: "#111111" },
  { key: "knowledge",        label: "Knowledge",                shortLabel: "KNOWLEDGE",                group: "compliance", defaultTarget: 80,  lineColor: "#111111" },
  { key: "churnPrevMobile",  label: "Churn Prev. Mobile",       shortLabel: "CHURN PREVENTION MOBILE",  group: "sales",      defaultTarget: 80,  lineColor: "#111111" },
  { key: "acqMobile",        label: "Acquisition Mobile",       shortLabel: "ACQUISITION MOBILE",       group: "sales",      defaultTarget: 80,  lineColor: "#111111" },
  { key: "healthyAcqMobile", label: "H. Acquisition Mobile",    shortLabel: "HEALTHY ACQUISITION MOBILE",group: "sales",     defaultTarget: 80,  lineColor: "#111111" },
  { key: "churnPrevFix",     label: "Churn Prev. Fix",          shortLabel: "CHURN PREVENTION FMC",     group: "sales",      defaultTarget: 75,  lineColor: "#111111" },
  { key: "acqFmc",           label: "Acquisition FMC",          shortLabel: "ACQUISITION FMC",          group: "sales",      defaultTarget: 85,  lineColor: "#111111" },
  { key: "healthyAcqFix",    label: "H. Acquisition Fix",       shortLabel: "HEALTHY ACQUISITION FIX",  group: "sales",      defaultTarget: 99,  lineColor: "#111111" }
];

function makeDefaultDeckMonth() {
  const kpi = {};
  KPI_DECK_ITEMS.forEach(item => { kpi[item.key] = { actual: "", target: item.defaultTarget }; });
  return {
    visitTotal: "",
    prodAvgTarget: 14.93,
    prodTotalHk: 25,
    prodRows: [
      { nama: "MUHAMAD ARI RAFLI", hk: 23, serving: "" },
      { nama: "PUTRI RAHAYU",      hk: 25, serving: "" },
      { nama: "HAURA PUTRI AZIZI", hk: 25, serving: "" },
      { nama: "SEPRYANDA YON",     hk: 23, serving: "" }
    ],
    kpi: kpi,
    salesHalo: {
      unitTarget: 90, unitActual: "",
      perCs: [
        { nama: "ARI",   target: 30, actual: "" },
        { nama: "RIRIN", target: 30, actual: "" },
        { nama: "HAURA", target: 30, actual: "" }
      ]
    },
    salesFmc: {
      unitTarget: 39, unitActual: "",
      indihomePerCs: [
        { nama: "ARI",   target: 13, actual: "" },
        { nama: "RIRIN", target: 13, actual: "" },
        { nama: "HAURA", target: 13, actual: "" }
      ],
      orbitPerCs: [
        { nama: "ARI",   target: 2, actual: "" },
        { nama: "RIRIN", target: 2, actual: "" },
        { nama: "HAURA", target: 2, actual: "" }
      ]
    },
    notes: {
      kpiHighlight: "SECARA OVERALL SEMUA KPI TERCAPAI DIATAS TARGET YANG SUDAH DITENTUKAN",
      kpiAction: "AKAN SELALU MONITORING UNTUK SEMUA PENCAPAIAN AGAR SELALU TERCAPAI",
      serviceHighlight: "UNTUK IN WAITING TIME, FCR MOBILE DAN IN SLA MOBILE TERJADI KENAIKAN PERSENTASE",
      serviceAction: "AKAN SELALU MONITORING SEMUA PARAMETER SERVICE",
      tnpsMobileNotes: ["Pelayanan Pelanggan~Petugas Layanan~CS sangat ramah dan membantu dengan baik"],
      tnpsFixNotes: ["Konsisten mengedukasi paket & tarif dengan jelas kepada pelanggan IndiHome"],
      tnpsAction: "Konsisten Melakukan Edukasi ke pelanggan untuk respon Survey yang dikirimkan baik via SMS ataupun WA",
      haloHighlight: "Pencapaian Acquisition Mobile (Halo) terus dimonitor terhadap target bulanan",
      haloActions: [
        "CSR SELALU HARUS KONSISTEN CROSS SELLING KEPADA SETIAP PELANGGAN YANG WALK-IN TERLEBIH NOMOR PELANGGAN YANG SUDAH HANGUS ATAU AVAILABLE",
        "MENAWARKAN PAKET YANG SESUAI DENGAN PROFILING & KEBUTUHAN PELANGGAN"
      ],
      fmcHighlight: "Pencapaian Acquisition FMC (IndiHome & Orbit) terus didorong melalui walk-in profiling",
      fmcAction: "KONSISTEN SELLING PELANGGAN INDIHOME DAN ORBIT DAN SELALU MENGGALI KEBUTUHAN PELANGGAN",
      churnHighlightMob: "REALISASI PELANGGAN YANG BERHASIL DITAHAN UNTUK CAPS SEBESAR 100%",
      churnHighlightFix: "REALISASI PELANGGAN YANG BERHASIL DITAHAN UNTUK CHURN SEBESAR 97.73%",
      churnAction: "MEMAKSIMALKAN PAKET RETENSI DAN CHURN PREVENTION KEPADA PELANGGAN AGAR TIDAK CAPS & CHURN",
      healthyHighlightMob: "REALISASI PELANGGAN YANG MASIH ACTIVE HALO TERJAGA DI ATAS TARGET",
      healthyHighlightFix: "REALISASI PELANGGAN YANG MASIH ACTIVE INDIHOME TERJAGA DI ATAS TARGET",
      healthyAction: "SELALU MEMANTAU PELANGGAN UNTUK AKTIF SELAMA 3 BULAN KE BELAKANG"
    }
  };
}

function makePeriodeKey(tahun, bulan) {
  return String(tahun) + "-" + (Number(bulan) < 10 ? "0" + Number(bulan) : String(bulan));
}

function getLast3Months(tahun, bulan) {
  const res = [];
  let y = Number(tahun), m = Number(bulan);
  for (let offset = 2; offset >= 0; offset--) {
    let mm = m - offset, yy = y;
    while (mm <= 0) { mm += 12; yy -= 1; }
    res.push({
      tahun: yy, bulan: mm,
      periodeKey: makePeriodeKey(yy, mm),
      label: BULAN_UPPER[mm],
      labelTitle: BULAN_ID[mm],
      shortLabel: BULAN_UPPER[mm].slice(0, 3) + " " + String(yy).slice(2)
    });
  }
  return res;
}

function escHtmlSafe(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fmtNumClean(v, dec) {
  if (v === "" || v === null || v === undefined || isNaN(Number(v))) return "-";
  const n = Number(v);
  if (dec === 0) return Math.round(n).toLocaleString("id-ID");
  const fixed = n.toFixed(dec == null ? 2 : dec);
  return fixed.replace(/\.00$/, "");
}

function renderGaugeSvg(actualVal, targetVal, size, ringColor) {
  const s = size || 84;
  const hasVal = actualVal !== "" && actualVal !== null && actualVal !== undefined && !isNaN(Number(actualVal));
  const val = hasVal ? Number(actualVal) : 0;
  const tgt = Number(targetVal || 0);
  const pct = Math.max(0, Math.min(100, val));
  const stroke = Math.round(s * 0.165);
  const r = (s - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  const color = ringColor || (!hasVal ? "#cbd5e1" : (val >= tgt ? "#e5191d" : "#f59e0b"));
  const txt = hasVal ? (fmtNumClean(val, 2) + "%") : "-";
  const fontSize = Math.round(s * (txt.length >= 6 ? 0.175 : 0.21));
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" style="display:block;margin:0 auto;">
    <circle cx="${s/2}" cy="${s/2}" r="${r}" fill="none" stroke="#e5e7eb" stroke-width="${stroke}"/>
    <circle cx="${s/2}" cy="${s/2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
      stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-linecap="butt"
      transform="rotate(-90 ${s/2} ${s/2})"/>
    <text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle"
      font-family="Inter,sans-serif" font-weight="800" font-size="${fontSize}" fill="#111827">${txt}</text>
  </svg>`;
}

// Custom Chart.js plugin untuk menulis data label di atas garis / di dalam bar (persis PPTX)
const PPTX_DATALABEL_PLUGIN = {
  id: "pptxDataLabels",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const cfg = chart.options && chart.options.plugins && chart.options.plugins.pptxDataLabels;
    if (!cfg || cfg.enabled === false) return;
    ctx.save();
    chart.data.datasets.forEach((ds, dsIdx) => {
      if (ds._hideLabels) return;
      const meta = chart.getDatasetMeta(dsIdx);
      if (meta.hidden) return;
      meta.data.forEach((pt, i) => {
        const val = ds.data[i];
        if (val === null || val === undefined || isNaN(Number(val))) return;
        let txt = "";
        if (cfg.mode === "visit") {
          txt = Number(val) > 0 ? Math.round(Number(val)).toLocaleString("id-ID") : "";
        } else if (cfg.mode === "unit") {
          txt = fmtNumClean(val, 0);
        } else if (cfg.mode === "pct") {
          txt = fmtNumClean(val, 1) + "%";
        } else {
          txt = String(val);
        }
        if (!txt) return;
        ctx.textAlign = "center";
        if (chart.config.type === "bar") {
          ctx.fillStyle = ds._labelColor || "#ffffff";
          ctx.font = "800 " + (cfg.fontSize || 13) + "px Inter, sans-serif";
          ctx.textBaseline = "top";
          const yPos = Math.min(pt.y + 8, chart.chartArea.bottom - 16);
          ctx.fillText(txt, pt.x, yPos);
        } else {
          ctx.fillStyle = ds._labelColor || ds.borderColor || "#111111";
          ctx.font = "800 " + (cfg.fontSize || 11) + "px Inter, sans-serif";
          ctx.textBaseline = ds._labelPos === "bottom" ? "top" : "bottom";
          const dy = ds._labelPos === "bottom" ? 9 : -9;
          ctx.fillText(txt, pt.x, pt.y + dy);
        }
      });
    });
    ctx.restore();
  }
};

function buildPptxVisitBarChart(canvas, labels, values, fontSize) {
  if (!window.Chart) return null;
  const nums = values.map(v => (v === "" || v == null || isNaN(Number(v))) ? 0 : Number(v));
  const nonZero = nums.filter(v => v > 0);
  const maxV = nonZero.length ? Math.max(...nonZero) : 1000;
  const minV = nonZero.length ? Math.max(0, Math.floor((Math.min(...nonZero) * 0.72) / 100) * 100) : 0;
  const suggestedMax = Math.ceil((maxV * 1.15) / 100) * 100;
  return new Chart(canvas, {
    type: "bar",
    data: {
      labels: labels,
      datasets: [{
        label: "Visit",
        data: nums,
        backgroundColor: "#be3b36",
        hoverBackgroundColor: "#a32f2b",
        borderRadius: { topLeft: 10, topRight: 10, bottomLeft: 0, bottomRight: 0 },
        borderSkipped: "bottom",
        barPercentage: 0.78,
        categoryPercentage: 0.82,
        _labelColor: "#ffffff"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 450 },
      layout: { padding: { top: 8, right: 8, left: 4, bottom: 0 } },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => "Visit: " + Number(c.raw || 0).toLocaleString("id-ID") } },
        pptxDataLabels: { enabled: true, fontSize: fontSize || 13, mode: "visit" }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: "#111111", font: { family: "Inter", weight: "800", size: fontSize ? fontSize - 1 : 11 } }
        },
        y: {
          min: minV,
          suggestedMax: suggestedMax,
          border: { display: false },
          grid: { color: "#e5e7eb" },
          ticks: {
            color: "#111111",
            font: { family: "Inter", weight: "800", size: fontSize ? fontSize - 2 : 10 },
            callback: v => Number(v).toLocaleString("id-ID")
          }
        }
      }
    },
    plugins: [PPTX_DATALABEL_PLUGIN]
  });
}

function buildPptxDualLineChart(canvas, labels, actualArr, targetArr, opts) {
  if (!window.Chart) return null;
  const o = opts || {};
  const actuals = actualArr.map(v => (v === "" || v == null || isNaN(Number(v))) ? null : Number(v));
  const targets = targetArr.map(v => (v === "" || v == null || isNaN(Number(v))) ? null : Number(v));
  const allNums = actuals.concat(targets).filter(v => v !== null);
  let yMin = o.yMin != null ? o.yMin : 0;
  let yMax = o.yMax != null ? o.yMax : 105;
  if (allNums.length && o.yMin == null) {
    const mn = Math.min(...allNums);
    const mx = Math.max(...allNums);
    if (o.isUnit) {
      yMin = Math.max(0, Math.floor((mn * 0.6) / 5) * 5);
      yMax = Math.ceil((mx * 1.25) / 5) * 5 || 20;
    } else {
      yMin = mn >= 70 ? 60 : (mn >= 45 ? 30 : 0);
      yMax = mx > 100 ? Math.ceil((mx + 8) / 10) * 10 : 105;
    }
  }
  const suffix = o.isUnit ? "" : "%";
  const actualColor = o.actualColor || "#111111";
  const targetColor = o.targetColor || "#be3b36";
  return new Chart(canvas, {
    type: "line",
    data: {
      labels: labels,
      datasets: [
        {
          label: o.targetLabel || "Target",
          data: targets,
          borderColor: targetColor,
          backgroundColor: targetColor,
          borderWidth: o.borderWidth || 3.5,
          pointRadius: o.pointRadius || 5,
          pointHoverRadius: 7,
          tension: 0,
          spanGaps: true,
          _hideLabels: o.showTargetLabels ? false : true,
          _labelPos: "bottom",
          _labelColor: targetColor
        },
        {
          label: o.actualLabel || "Realisasi",
          data: actuals,
          borderColor: actualColor,
          backgroundColor: actualColor,
          borderWidth: o.borderWidth || 3.5,
          pointRadius: o.pointRadius || 5.5,
          pointHoverRadius: 7.5,
          tension: 0,
          spanGaps: true,
          _labelPos: "top",
          _labelColor: actualColor
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 400 },
      layout: { padding: { top: 20, right: 16, left: 6, bottom: 0 } },
      plugins: {
        legend: {
          display: o.showLegend === true,
          position: "bottom",
          labels: { boxWidth: 12, font: { family: "Inter", weight: "700", size: 10 }, color: "#334155" }
        },
        tooltip: {
          callbacks: {
            label: c => c.dataset.label + ": " + (c.raw == null ? "-" : fmtNumClean(c.raw, o.isUnit ? 0 : 2) + suffix)
          }
        },
        pptxDataLabels: { enabled: true, fontSize: o.fontSize || 11, mode: o.isUnit ? "unit" : "pct" }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: "#111111", font: { family: "Inter", weight: "800", size: o.tickSize || 10.5 } }
        },
        y: {
          min: yMin,
          max: yMax,
          border: { display: false },
          grid: { color: "#d1d5db" },
          ticks: {
            color: "#111111",
            maxTicksLimit: 6,
            font: { family: "Inter", weight: "800", size: o.tickSize ? o.tickSize - 0.5 : 10 },
            callback: v => Number(v).toFixed(o.isUnit ? 0 : 1)
          }
        }
      }
    },
    plugins: [PPTX_DATALABEL_PLUGIN]
  });
}

const PPTX_DONUT_PALETTE = ["#be3b36", "#999999", "#ff6b00", "#4b6b94", "#5e548e"];
