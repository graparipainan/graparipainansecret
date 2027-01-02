const BESTCS_API_URL = "https://script.google.com/macros/s/AKfycbwlfr073aB7XYBCHQlfeE7UTk_2kQzshz2M9oLQfPTdiKU-gGMSz8gyNWmNfYdKSWf3/exec";
const TNPS_API_URL   = "https://script.google.com/macros/s/AKfycbz_DmLDo66qcm9rA_AoBbAgFU5dl9WyUKAFpXppy-VD7H9YOVUiVPz7bH4WFMykUC35Zw/exec";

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
  const sess = await gpEnsureAuthenticated();
  const reqParams = Object.assign({}, params || {});
  if (sess && sess.backend === "gas" && sess.token) reqParams.token = sess.token;
  const qs = new URLSearchParams(reqParams).toString();
  const res = await fetch(getApiUrl() + "?" + qs, { method: "GET", redirect: "follow" });
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { throw new Error("Respon server bukan JSON. Pastikan Deploy Web App akses = Anyone."); }
  if (parsed && parsed.unauthorized) {
    gpClearSession(true);
    throw new Error(parsed.error || "Sesi berakhir. Silakan login kembali.");
  }
  return parsed;
}

async function apiPost(payload) {
  if (!isApiConfigured()) throw new Error("URL Web App API belum diatur. Klik 'Atur URL API Sheet' di kiri bawah sidebar atau edit shared.js.");
  const sess = await gpEnsureAuthenticated();
  const bodyObj = Object.assign({}, payload || {});
  if (sess && sess.backend === "gas" && sess.token) bodyObj.token = sess.token;
  const res = await fetch(getApiUrl(), {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(bodyObj),
    redirect: "follow"
  });
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { throw new Error("Gagal simpan ke server. Pastikan Deploy Web App akses = Anyone."); }
  if (parsed && parsed.unauthorized) {
    gpClearSession(true);
    throw new Error(parsed.error || "Sesi berakhir. Silakan login kembali.");
  }
  return parsed;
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
    customKpis: [],
    notes: {
      coverBadge: "TELKOMSEL • GRAPARI PAINAN",
      coverTitle: "REVIEW\nPERFORMANCE\nGRAPARI PAINAN",
      coverSubtitle: "",
      coverBg: "",
      slideBg: "",
      slideBgPreset: "crimson",
      bgOverlay: 78,
      closingBadge: "GRAPARI PAINAN • TELKOMSEL",
      closingTitle: "TERIMO KASIH",
      closingSubtitle: "",
      closingQuote: "Bersama Memberikan Layanan Terbaik untuk Pelanggan Telkomsel",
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

function getFullYearMonths(tahun) {
  const y = Number(tahun);
  const res = [];
  for (let mm = 1; mm <= 12; mm++) {
    res.push({
      tahun: y, bulan: mm,
      periodeKey: makePeriodeKey(y, mm),
      label: BULAN_UPPER[mm],
      labelTitle: BULAN_ID[mm],
      shortLabel: BULAN_UPPER[mm].slice(0, 3)
    });
  }
  return res;
}

function escHtmlSafe(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function getStoredSlideTheme() {
  try { return JSON.parse(localStorage.getItem("gp_slide_theme_v1") || "{}") || {}; } catch (e) { return {}; }
}
function saveStoredSlideTheme(patch) {
  try {
    const cur = getStoredSlideTheme();
    localStorage.setItem("gp_slide_theme_v1", JSON.stringify(Object.assign({}, cur, patch || {})));
  } catch (e) {}
}

function compressBgImageFile(file, maxW, maxChars) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("File tidak ditemukan"));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak valid"));
      img.onload = () => {
        const limitW = maxW || 960;
        const limitChars = maxChars || 22000;
        let w = img.width, h = img.height;
        if (w > limitW) { h = Math.round(h * (limitW / w)); w = limitW; }
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        let q = 0.72;
        let out = "";
        for (let attempt = 0; attempt < 8; attempt++) {
          canvas.width = Math.max(320, Math.round(w));
          canvas.height = Math.max(180, Math.round(h));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          out = canvas.toDataURL("image/jpeg", q);
          if (out.length <= limitChars) break;
          if (q > 0.34) { q -= 0.12; }
          else { w *= 0.8; h *= 0.8; q = 0.48; }
        }
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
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
  const stroke = Math.max(6, Math.round(s * 0.132));
  const r = (s - stroke) / 2 - 1;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  const isOk = hasVal && val >= tgt;
  const color = ringColor || (!hasVal ? "#cbd5e1" : (isOk ? "#10b981" : "#f59e0b"));
  const track = !hasVal ? "#e2e8f0" : (isOk ? "#dcfce7" : "#fef3c7");
  const txt = hasVal ? (fmtNumClean(val, val >= 100 && val % 1 === 0 ? 0 : 2) + "%") : "-";
  const fontSize = Math.round(s * (txt.length >= 7 ? 0.165 : (txt.length >= 6 ? 0.182 : 0.215)));
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" style="display:block;margin:0 auto;">
    <circle cx="${s/2}" cy="${s/2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
    <circle cx="${s/2}" cy="${s/2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
      stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-linecap="round"
      transform="rotate(-90 ${s/2} ${s/2})"/>
    <text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle"
      font-family="Inter,sans-serif" font-weight="900" font-size="${fontSize}" fill="#0f172a">${txt}</text>
  </svg>`;
}

// Custom Chart.js plugin untuk menulis data label anti tumpang tindih (collision-avoidance + pill halo)
const PPTX_DATALABEL_PLUGIN = {
  id: "pptxDataLabels",
  afterDatasetsDraw(chart) {
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    const cfg = chart.options && chart.options.plugins && chart.options.plugins.pptxDataLabels;
    if (!cfg || cfg.enabled === false) return;

    const formatVal = (val) => {
      if (val === null || val === undefined || isNaN(Number(val))) return "";
      if (cfg.mode === "visit") return Number(val) > 0 ? Math.round(Number(val)).toLocaleString("id-ID") : "";
      if (cfg.mode === "unit")  return fmtNumClean(val, 0);
      if (cfg.mode === "pct")   return fmtNumClean(val, 1) + "%";
      return String(val);
    };

    const items = [];
    const byXIndex = {};

    chart.data.datasets.forEach((ds, dsIdx) => {
      if (ds._hideLabels) return;
      const meta = chart.getDatasetMeta(dsIdx);
      if (!meta || meta.hidden) return;
      const isBar = meta.type === "bar" || chart.config.type === "bar";
      const fs = cfg.fontSize || (isBar ? 13 : 10.5);
      ctx.font = "800 " + fs + "px Inter, sans-serif";

      meta.data.forEach((pt, i) => {
        const val = ds.data[i];
        const txt = formatVal(val);
        if (!txt || pt.x == null || pt.y == null || isNaN(pt.x) || isNaN(pt.y)) return;
        const tw = ctx.measureText(txt).width;
        const padX = isBar ? 2 : 4;
        const w = tw + padX * 2;
        const h = fs + 4;
        const entry = {
          dsIdx, i, isBar, pt, txt, fs, w, h,
          x: pt.x,
          y: pt.y,
          color: isBar ? (ds._labelColor || "#ffffff") : (ds._labelColor || ds.borderColor || "#111111"),
          insideBar: false,
          pref: ds._labelPos || "top"
        };
        if (isBar) {
          const barH = Math.abs(chartArea.bottom - pt.y);
          if (!cfg.barLabelsAbove && barH >= h + 10) {
            entry.insideBar = true;
            entry.y = Math.min(pt.y + 8 + h / 2, chartArea.bottom - h / 2 - 4);
          } else {
            entry.insideBar = false;
            entry.color = "#0f172a";
            entry.y = pt.y - h / 2 - 4;
          }
        }
        items.push(entry);
        if (!isBar) {
          if (!byXIndex[i]) byXIndex[i] = [];
          byXIndex[i].push(entry);
        }
      });
    });

    // Untuk line chart: pisahkan titik di x-index yang sama secara cerdas (yang lebih tinggi di atas, yang lebih rendah di bawah)
    Object.values(byXIndex).forEach(group => {
      group.sort((a, b) => a.pt.y - b.pt.y);
      if (group.length === 1) {
        const it = group[0];
        const gap = it.h / 2 + 8;
        it.y = it.pref === "bottom" ? (it.pt.y + gap) : (it.pt.y - gap);
        if (it.y - it.h / 2 < chartArea.top + 1) it.y = it.pt.y + gap;
        if (it.y + it.h / 2 > chartArea.bottom - 1) it.y = it.pt.y - gap;
      } else {
        const topItem = group[0];
        const botItem = group[group.length - 1];
        const gapT = topItem.h / 2 + 8;
        const gapB = botItem.h / 2 + 9;
        topItem.y = topItem.pt.y - gapT;
        botItem.y = botItem.pt.y + gapB;
        if (botItem.y - topItem.y < (topItem.h + botItem.h) / 2 + 4) {
          const mid = (topItem.pt.y + botItem.pt.y) / 2;
          const sep = (topItem.h + botItem.h) / 2 + 5;
          topItem.y = mid - sep / 2 - 2;
          botItem.y = mid + sep / 2 + 2;
        }
        for (let k = 1; k < group.length - 1; k++) {
          group[k].y = group[k].pt.y - group[k].h / 2 - 8;
        }
      }
    });

    // Clamp & 2D collision resolver agar label tidak pernah bertumpuk atau terpotong tepi chart
    const placed = [];
    const minY = Math.max(8, chartArea.top - 12);
    const maxY = chartArea.bottom - 2;

    items.forEach(it => {
      const halfW = it.w / 2;
      const halfH = it.h / 2;
      it.x = Math.max(chartArea.left + halfW + 2, Math.min(chartArea.right - halfW - 2, it.x));
      if (!it.insideBar) {
        it.y = Math.max(minY + halfH, Math.min(maxY - halfH, it.y));
        for (let iter = 0; iter < 8; iter++) {
          let hit = null;
          for (const p of placed) {
            const dx = Math.abs(it.x - p.x);
            const dy = Math.abs(it.y - p.y);
            if (dx < (it.w + p.w) / 2 + 4 && dy < (it.h + p.h) / 2 + 2) {
              hit = p;
              break;
            }
          }
          if (!hit) break;
          const pushDown = it.pt.y >= hit.pt.y;
          const nextY = pushDown ? (hit.y + (it.h + hit.h) / 2 + 3) : (hit.y - (it.h + hit.h) / 2 - 3);
          if (nextY - halfH >= minY && nextY + halfH <= maxY) {
            it.y = nextY;
          } else {
            const altY = pushDown ? (hit.y - (it.h + hit.h) / 2 - 3) : (hit.y + (it.h + hit.h) / 2 + 3);
            it.y = Math.max(minY + halfH, Math.min(maxY - halfH, altY));
          }
        }
      }
      placed.push(it);
    });

    ctx.save();
    placed.forEach(it => {
      ctx.font = "800 " + it.fs + "px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (!it.insideBar) {
        const rx = it.x - it.w / 2;
        const ry = it.y - it.h / 2;
        const r = 4;
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.beginPath();
        ctx.moveTo(rx + r, ry);
        ctx.lineTo(rx + it.w - r, ry);
        ctx.quadraticCurveTo(rx + it.w, ry, rx + it.w, ry + r);
        ctx.lineTo(rx + it.w, ry + it.h - r);
        ctx.quadraticCurveTo(rx + it.w, ry + it.h, rx + it.w - r, ry + it.h);
        ctx.lineTo(rx + r, ry + it.h);
        ctx.quadraticCurveTo(rx, ry + it.h, rx, ry + it.h - r);
        ctx.lineTo(rx, ry + r);
        ctx.quadraticCurveTo(rx, ry, rx + r, ry);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = it.color;
      ctx.fillText(it.txt, it.x, it.y + 0.5);
    });
    ctx.restore();
  }
};

const PPTX_OFFSCREEN_BG_PLUGIN = {
  id: "pptxOffscreenBg",
  beforeDraw(chart) {
    if (!(chart && chart.canvas && chart.canvas.dataset && chart.canvas.dataset.offscreen === "1")) return;
    const ctx = chart.ctx;
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, chart.width, chart.height);
    ctx.restore();
  }
};

function prepareUnscaledStageCanvas(canvas) {
  if (!canvas) return null;
  if (canvas.dataset && canvas.dataset.offscreen === "1") {
    return { responsive: false, devicePixelRatio: 2, isOffscreen: true };
  }
  if (!window.__GP_SLIDE_STAGE_MODE) return null;
  const box = canvas.parentElement;
  if (!box || box === document.body) return null;
  const w = Math.max(80, Math.floor(box.clientWidth));
  const h = Math.max(60, Math.floor(box.clientHeight));
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  const dpr = Math.max(typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1, 2);
  return { responsive: false, devicePixelRatio: dpr, width: w, height: h, isOffscreen: false };
}

function buildPptxVisitBarChart(canvas, labels, values, fontSize) {
  if (!window.Chart) return null;
  const stageLock = prepareUnscaledStageCanvas(canvas);
  const isOff = !!(stageLock && stageLock.isOffscreen);
  const isDense = Array.isArray(labels) && labels.length > 6;
  const nums = values.map(v => (v === "" || v == null || isNaN(Number(v))) ? 0 : Number(v));
  const nonZero = nums.filter(v => v > 0);
  const maxV = nonZero.length ? Math.max(...nonZero) : 1000;
  const minV = isDense ? 0 : (nonZero.length ? Math.max(0, Math.floor((Math.min(...nonZero) * 0.72) / 100) * 100) : 0);
  const suggestedMax = Math.ceil((maxV * (isDense ? 1.24 : 1.15)) / 100) * 100;
  const effFs = isDense ? Math.max(8, (fontSize || 12) - (isOff ? 4 : 3.5)) : (fontSize || 13);
  const xTickFs = isDense ? Math.max(8, effFs - 0.5) : (fontSize ? fontSize - 1 : 11);
  return new Chart(canvas, {
    type: "bar",
    data: {
      labels: labels,
      datasets: [{
        label: "Visit",
        data: nums,
        backgroundColor: "#be3b36",
        hoverBackgroundColor: "#a32f2b",
        borderRadius: { topLeft: isDense ? 5 : 10, topRight: isDense ? 5 : 10, bottomLeft: 0, bottomRight: 0 },
        borderSkipped: "bottom",
        barPercentage: isDense ? 0.72 : 0.78,
        categoryPercentage: isDense ? 0.84 : 0.82,
        _labelColor: isDense ? "#0f172a" : "#ffffff"
      }]
    },
    options: {
      responsive: stageLock ? false : true,
      maintainAspectRatio: false,
      devicePixelRatio: stageLock ? stageLock.devicePixelRatio : undefined,
      animation: isOff ? false : { duration: 450 },
      animations: isOff ? false : undefined,
      layout: { padding: { top: isDense ? 16 : 8, right: 8, left: 4, bottom: 0 } },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => "Visit: " + Number(c.raw || 0).toLocaleString("id-ID") } },
        pptxDataLabels: { enabled: true, fontSize: effFs, mode: "visit", barLabelsAbove: isDense }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: "#111111", autoSkip: false, maxRotation: 0, font: { family: "Inter", weight: "800", size: xTickFs } }
        },
        y: {
          min: minV,
          suggestedMax: suggestedMax,
          border: { display: false },
          grid: { color: "#e5e7eb" },
          ticks: {
            color: "#111111",
            maxTicksLimit: isDense ? 5 : 6,
            font: { family: "Inter", weight: "800", size: isDense ? Math.max(8, xTickFs - 0.5) : (fontSize ? fontSize - 2 : 10) },
            callback: v => Number(v).toLocaleString("id-ID")
          }
        }
      }
    },
    plugins: isOff ? [PPTX_OFFSCREEN_BG_PLUGIN, PPTX_DATALABEL_PLUGIN] : [PPTX_DATALABEL_PLUGIN]
  });
}

function buildPptxDualLineChart(canvas, labels, actualArr, targetArr, opts) {
  if (!window.Chart) return null;
  const stageLock = prepareUnscaledStageCanvas(canvas);
  const isOff = !!(stageLock && stageLock.isOffscreen);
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
      const span = Math.max(4, mx - mn);
      yMin = Math.max(0, Math.floor((mn - span * 0.25) / 2) * 2);
      yMax = Math.ceil((mx + Math.max(2, span * 0.28)) / 2) * 2 || 10;
    } else {
      yMin = mn >= 75 ? 60 : (mn >= 45 ? 30 : 0);
      yMax = mx > 100 ? Math.ceil((mx + 12) / 10) * 10 : (mx >= 92 ? 110 : 105);
    }
  }
  const suffix = o.isUnit ? "" : "%";
  const actualColor = o.actualColor || "#0f172a";
  const targetColor = o.targetColor || "#dc2626";
  const areaTint = actualColor === "#0f172a" || actualColor === "#111111" ? "rgba(15,23,42,0.08)" : "rgba(229,9,20,0.09)";
  const isDense = Array.isArray(labels) && labels.length > 6;
  const effFont = isDense ? Math.max(8, (o.fontSize || 11) - (isOff ? 3 : 2.2)) : (o.fontSize || 11);
  const effTick = isDense ? Math.max(8, (o.tickSize || 10.5) - (isOff ? 2.5 : 1.8)) : (o.tickSize || 10.5);
  return new Chart(canvas, {
    type: "line",
    data: {
      labels: labels,
      datasets: [
        {
          label: o.targetLabel || "Target",
          data: targets,
          borderColor: targetColor,
          backgroundColor: "transparent",
          borderWidth: isDense ? 1.8 : 2.3,
          borderDash: [6, 4],
          pointRadius: isDense ? (o.showTargetLabels ? 2.8 : 1.8) : (o.showTargetLabels ? 4 : 3),
          pointBackgroundColor: "#ffffff",
          pointBorderColor: targetColor,
          pointBorderWidth: isDense ? 1.5 : 2,
          pointHoverRadius: 5.5,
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
          backgroundColor: areaTint,
          fill: "start",
          borderWidth: o.borderWidth || (isDense ? 2.6 : 3.4),
          pointRadius: o.pointRadius || (isDense ? 3.8 : 5.5),
          pointBackgroundColor: "#ffffff",
          pointBorderColor: actualColor,
          pointBorderWidth: isDense ? 2.2 : 3,
          pointHoverRadius: 6.5,
          tension: 0.22,
          spanGaps: true,
          _labelPos: "top",
          _labelColor: actualColor
        }
      ]
    },
    options: {
      responsive: stageLock ? false : true,
      maintainAspectRatio: false,
      devicePixelRatio: stageLock ? stageLock.devicePixelRatio : undefined,
      animation: isOff ? false : { duration: 400 },
      animations: isOff ? false : undefined,
      layout: { padding: { top: 22, right: isDense ? 14 : 20, left: isDense ? 6 : 10, bottom: 6 } },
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
        pptxDataLabels: { enabled: true, fontSize: effFont, mode: o.isUnit ? "unit" : "pct" }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: "#111111", autoSkip: false, maxRotation: 0, font: { family: "Inter", weight: "800", size: effTick } }
        },
        y: {
          min: yMin,
          max: yMax,
          border: { display: false },
          grid: { color: "#d1d5db" },
          ticks: {
            color: "#111111",
            maxTicksLimit: 6,
            font: { family: "Inter", weight: "800", size: Math.max(8, effTick - 0.5) },
            callback: v => Number(v).toFixed(o.isUnit ? 0 : 1)
          }
        }
      }
    },
    plugins: isOff ? [PPTX_OFFSCREEN_BG_PLUGIN, PPTX_DATALABEL_PLUGIN] : [PPTX_DATALABEL_PLUGIN]
  });
}

const PPTX_DONUT_PALETTE = ["#be3b36", "#999999", "#ff6b00", "#4b6b94", "#5e548e"];

/* ==================== AUTO-ANALISA GRAFIK OTOMATIS (SLIDE 4, 5, 6, 8, 9, 10, 11) ==================== */
function generateAutoSlideNotes(ctx, deckRecords) {
  const d = (ctx && ctx.curDeck) || makeDefaultDeckMonth();
  const months = (ctx && ctx.months) || getLast3Months(ctx && ctx.tahun || 2026, ctx && ctx.bulan || 11);
  const curLabel = months[2] ? (months[2].labelTitle + " " + months[2].tahun) : "";
  const prevLabel = months[1] ? months[1].labelTitle : "bulan lalu";
  const getDeck = key => {
    const f = (deckRecords || []).find(r => r.periodeKey === key);
    return f ? f.deck : null;
  };
  const prevDeck = months[1] ? getDeck(months[1].periodeKey) : null;
  const kpiVal = (deck, k) => {
    const item = deck && deck.kpi && deck.kpi[k];
    const a = item && item.actual !== "" && item.actual != null && !isNaN(Number(item.actual)) ? Number(item.actual) : null;
    const def = (KPI_DECK_ITEMS.find(x => x.key === k) || {}).defaultTarget || 0;
    const t = item && item.target !== "" && item.target != null && !isNaN(Number(item.target)) ? Number(item.target) : def;
    return { actual: a, target: t };
  };
  const momStr = (cur, prev) => {
    if (cur == null || prev == null) return "";
    const diff = cur - prev;
    if (Math.abs(diff) < 0.05) return " (stabil MoM)";
    return diff > 0 ? ` (naik +${diff.toFixed(1)}% vs ${prevLabel})` : ` (turun ${diff.toFixed(1)}% vs ${prevLabel})`;
  };
  const fmtP = v => v == null ? "-" : (Number(v).toFixed(2).replace(/\.00$/, "") + "%");

  // --- SLIDE 4: KPI OVERALL (18 PARAMETER) ---
  const filled = [], achieved = [], missed = [];
  KPI_DECK_ITEMS.forEach(item => {
    const v = kpiVal(d, item.key);
    if (v.actual != null) {
      const rec = { label: item.label, actual: v.actual, target: v.target, gap: v.actual - v.target };
      filled.push(rec);
      if (v.actual >= v.target) achieved.push(rec);
      else missed.push(rec);
    }
  });
  let kpiHighlight = "", kpiAction = "";
  if (!filled.length) {
    kpiHighlight = `Data KPI ${curLabel} belum terisi lengkap. Tarik data dari Sheet KPI atau isi nilai realisasi terlebih dahulu.`;
    kpiAction = "Melengkapi seluruh realisasi 18 parameter KPI GraPARI dan melakukan review rutin mingguan bersama CSR.";
  } else if (!missed.length) {
    const top2 = achieved.slice().sort((a,b) => b.actual - a.actual).slice(0,2).map(x => `${x.label} (${fmtP(x.actual)})`).join(" & ");
    kpiHighlight = `Luar biasa! Seluruh ${achieved.length} dari ${filled.length} KPI terisi pada ${curLabel} berhasil melampaui target, dipimpin ${top2}.`;
    kpiAction = "Mempertahankan konsistensi seluruh parameter service & sales melalui briefing pagi harian dan monitoring capaian real-time.";
  } else {
    const missTxt = missed.slice().sort((a,b) => a.gap - b.gap).slice(0,3).map(x => `${x.label} (${fmtP(x.actual)} vs ${fmtP(x.target)})`).join(", ");
    kpiHighlight = `Pada ${curLabel}, ${achieved.length} dari ${filled.length} KPI tercapai di atas target (${Math.round(achieved.length/filled.length*100)}%). Parameter di bawah target: ${missTxt}.`;
    kpiAction = `Fokus perbaikan pada ${missed.slice(0,3).map(x => x.label).join(", ")} melalui coaching harian CSR, evaluasi penyebab gap, dan tracking harian.`;
  }

  // --- SLIDE 5: SERVICE (WAITING TIME, FCR, SLA) ---
  const wC = kpiVal(d, "inWaitingTime"), wP = kpiVal(prevDeck, "inWaitingTime");
  const fC = kpiVal(d, "fcrMobile"),     fP = kpiVal(prevDeck, "fcrMobile");
  const sC = kpiVal(d, "inSlaMobile"),   sP = kpiVal(prevDeck, "inSlaMobile");
  const svcParts = [];
  if (wC.actual != null) svcParts.push(`In Waiting Time ${fmtP(wC.actual)}${momStr(wC.actual, wP.actual)}`);
  if (fC.actual != null) svcParts.push(`FCR Mobile ${fmtP(fC.actual)}${momStr(fC.actual, fP.actual)}`);
  if (sC.actual != null) svcParts.push(`In SLA Mobile ${fmtP(sC.actual)}${momStr(sC.actual, sP.actual)}`);
  const svcMiss = [];
  if (wC.actual != null && wC.actual < wC.target) svcMiss.push("In Waiting Time");
  if (fC.actual != null && fC.actual < fC.target) svcMiss.push("FCR Mobile");
  if (sC.actual != null && sC.actual < sC.target) svcMiss.push("In SLA Mobile");
  const serviceHighlight = svcParts.length
    ? `Realisasi Service ${curLabel}: ${svcParts.join("; ")}. ${svcMiss.length ? "Perlu peningkatan pada " + svcMiss.join(" & ") + "." : "Seluruh parameter Service melampaui target."}`
    : `Belum ada data realisasi Service (Waiting Time, FCR, SLA) untuk ${curLabel}.`;
  const serviceAction = svcMiss.length
    ? `Mengoptimalkan manajemen antrian di jam puncak & memastikan penyelesaian tuntas di frontliner untuk mengejar target ${svcMiss.join(" & ")}.`
    : "Menjaga kecepatan layanan di bawah batas waiting time, meminimalkan eskalasi tiket berulang, dan monitoring SLA tiket harian.";

  // --- SLIDE 6: TNPS ---
  const tmC = kpiVal(d, "tnpsMobile"), tfC = kpiVal(d, "tnpsFix");
  const tnpsAction = (tmC.actual != null && tmC.actual < tmC.target) || (tfC.actual != null && tfC.actual < tfC.target)
    ? `Meningkatkan edukasi pengisian survei SMS/WA secara personal & menindaklanjuti seluruh feedback pasif/detractor dalam 1x24 jam (TNPS Mob ${fmtP(tmC.actual)}, Fix ${fmtP(tfC.actual)}).`
    : `Mempertahankan performa TNPS di atas target (Mobile ${fmtP(tmC.actual)}, Fix ${fmtP(tfC.actual)}) dengan edukasi ramah & konsisten di akhir transaksi.`;

  // --- SLIDE 8: SALES HALO ---
  const hmC = kpiVal(d, "acqMobile"), hmP = kpiVal(prevDeck, "acqMobile");
  const haloCs = (d.salesHalo && d.salesHalo.perCs) || [];
  const haloSorted = haloCs.slice().filter(c => c.nama).sort((a,b) => Number(b.actual||0) - Number(a.actual||0));
  const topH = haloSorted[0], lowH = haloSorted[haloSorted.length - 1];
  const mtd = ctx && ctx.rekapMtd;
  const hTgtUnit = Number((d.salesHalo && d.salesHalo.unitTarget) || 90);
  const hAchUnit = Number((d.salesHalo && d.salesHalo.unitActual) || haloCs.reduce((s,c)=>s+Number(c.actual||0), 0));
  let haloHighlight = `Acquisition Mobile (Halo) ${curLabel} mencapai ${fmtP(hmC.actual)} (target ${fmtP(hmC.target)})${momStr(hmC.actual, hmP.actual)} dengan realisasi ${hAchUnit}/${hTgtUnit} unit.`;
  if (topH && Number(topH.actual) > 0) haloHighlight += ` Kontributor tertinggi: ${topH.nama} (${topH.actual}/${topH.target} unit).`;
  if (mtd) haloHighlight += ` Realisasi berjalan ${BULAN_ID[mtd.bulan]} s/d ${mtd.lastDate}: ${mtd.halo} Halo (${(mtd.halo/hTgtUnit*100).toFixed(1)}%).`;
  const haloBelow = haloCs.filter(c => Number(c.actual||0) < Number(c.target||0));
  const haloActions = [
    "Konsisten melakukan offering & cross-selling migrasi Halo pada setiap pelanggan walk-in potensial (ganti kartu, upgrade, komplain jaringan).",
    haloBelow.length
      ? `Coaching intensif & pendampingan script offering untuk ${haloBelow.map(c => c.nama + " (" + c.actual + "/" + c.target + ")").join(", ")}.`
      : "Mempertahankan ritme closing harian seluruh CSR & memaksimalkan paket Halo+ ber-ARPU tinggi.",
    mtd
      ? `Akselerasi sisa hari ${BULAN_ID[mtd.bulan]} (kekurangan ${Math.max(0, hTgtUnit - mtd.halo)} unit Halo lagi untuk mencapai 100% target ${hTgtUnit} unit).`
      : "Monitoring harian pencapaian Halo per CSR setiap akhir shift dan evaluasi konversi penawaran."
  ];

  // --- SLIDE 9: SALES FMC (INDIHOME & ORBIT) ---
  const fmC = kpiVal(d, "acqFmc"), fmP = kpiVal(prevDeck, "acqFmc");
  const ihCs = (d.salesFmc && d.salesFmc.indihomePerCs) || [];
  const orbCs = (d.salesFmc && d.salesFmc.orbitPerCs) || [];
  const sumIh = ihCs.reduce((s,c)=>s+Number(c.actual||0),0);
  const sumOrb = orbCs.reduce((s,c)=>s+Number(c.actual||0),0);
  const fTgtUnit = Number((d.salesFmc && d.salesFmc.unitTarget) || 39);
  let fmcHighlight = `Acquisition FMC ${curLabel} mencapai ${fmtP(fmC.actual)} (target ${fmtP(fmC.target)})${momStr(fmC.actual, fmP.actual)} — terdiri dari IndiHome ${sumIh} unit & Orbit ${sumOrb} unit.`;
  if (mtd) fmcHighlight += ` Realisasi berjalan ${BULAN_ID[mtd.bulan]} s/d ${mtd.lastDate}: IndiHome ${mtd.indihome} & Orbit ${mtd.orbit} (Total ${mtd.fmc}/${fTgtUnit} • ${(mtd.fmc/fTgtUnit*100).toFixed(1)}%).`;
  const fmcAction = (mtd && mtd.orbit === 0) || sumOrb === 0
    ? "Mendorong offering Orbit khususnya bagi pelanggan di area non-ODP IndiHome serta mempercepat follow-up leads IndiHome hingga PS/aktif."
    : "Konsisten menggali kebutuhan internet rumah (IndiHome & Orbit) setiap interaksi walk-in dan memantau progres instalasi hingga aktif.";

  // --- SLIDE 10: CHURN PREVENTION ---
  const cmC = kpiVal(d, "churnPrevMobile"), cmP = kpiVal(prevDeck, "churnPrevMobile");
  const cfC = kpiVal(d, "churnPrevFix"),    cfP = kpiVal(prevDeck, "churnPrevFix");
  const churnHighlightMob = `Churn Prevention Mobile ${curLabel}: ${fmtP(cmC.actual)} (target ${fmtP(cmC.target)})${momStr(cmC.actual, cmP.actual)} — ${cmC.actual != null && cmC.actual >= cmC.target ? "tercapai di atas target" : "perlu penguatan retensi"}.`;
  const churnHighlightFix = `Churn Prevention FMC ${curLabel}: ${fmtP(cfC.actual)} (target ${fmtP(cfC.target)})${momStr(cfC.actual, cfP.actual)} — ${cfC.actual != null && cfC.actual >= cfC.target ? "tercapai di atas target" : "perlu penguatan retensi"}.`;
  const churnAction = "Menggali akar alasan berhenti/CAPS setiap pelanggan dan menawarkan paket retensi, diskon loyalitas, atau downgrade paket sesuai kebutuhan.";

  // --- SLIDE 11: HEALTHY ACQUISITION ---
  const hmAC = kpiVal(d, "healthyAcqMobile"), hmAP = kpiVal(prevDeck, "healthyAcqMobile");
  const hfAC = kpiVal(d, "healthyAcqFix"),    hfAP = kpiVal(prevDeck, "healthyAcqFix");
  const healthyHighlightMob = `Healthy Acquisition Mobile (Halo M4) ${curLabel}: ${fmtP(hmAC.actual)} (target ${fmtP(hmAC.target)})${momStr(hmAC.actual, hmAP.actual)}.`;
  const healthyHighlightFix = `Healthy Acquisition Fix (IndiHome M4) ${curLabel}: ${fmtP(hfAC.actual)} (target ${fmtP(hfAC.target)})${momStr(hfAC.actual, hfAP.actual)}.`;
  const healthyAction = "Melakukan proactive reminder pembayaran & edukasi jatuh tempo billing kepada pelanggan baru PSB selama periode M1–M4 agar tetap aktif.";

  return {
    kpiHighlight, kpiAction,
    serviceHighlight, serviceAction,
    tnpsAction,
    haloHighlight, haloActions,
    fmcHighlight, fmcAction,
    churnHighlightMob, churnHighlightFix, churnAction,
    healthyHighlightMob, healthyHighlightFix, healthyAction
  };
}

/* ==================== LIVE TNPS ENGINE (DATA_TNPS & DATA_TNPS_FIX) ==================== */
function getTnpsApiUrl() {
  try {
    const ov = localStorage.getItem("tnps_api_url_override");
    if (ov && /^https:\/\/script\.google\.com\/macros\/s\//.test(ov.trim())) return ov.trim();
  } catch (e) {}
  return TNPS_API_URL;
}

async function fetchTnpsAllData() {
  await gpEnsureAuthenticated();
  const tnpsUrl = getTnpsApiUrl();
  const fetchOne = async action => {
    // 1. Prioritas utama: lewat BESTCS_API yang sudah terautentikasi sesi login portal
    if (isApiConfigured()) {
      try {
        const resMain = await apiGet({ action });
        if (resMain && resMain.success && Array.isArray(resMain.data)) {
          return resMain.data;
        }
      } catch (e) {}
    }
    // 2. Fallback: langsung ke TNPS_API_URL
    if (!tnpsUrl) return [];
    try {
      const res = await fetch(tnpsUrl + "?action=" + encodeURIComponent(action), { method: "GET", redirect: "follow" });
      const txt = await res.text();
      const j = JSON.parse(txt);
      return (j && j.success && Array.isArray(j.data)) ? j.data : [];
    } catch (e) {
      return [];
    }
  };
  const [mobile, fix] = await Promise.all([
    fetchOne("ambilDataTNPS"),
    fetchOne("ambilDataTNPSFix")
  ]);
  return { mobile, fix };
}

function parseTnpsYearMonth(row) {
  if (!row) return null;
  if (row.year && row.monthNum) {
    const y = parseInt(row.year, 10), m = parseInt(row.monthNum, 10);
    if (y >= 2020 && m >= 1 && m <= 12) return { tahun: y, bulan: m };
  }
  const s = String(row.survey_date || row.tanggal || "").trim();
  if (!s) return null;
  // Format "20261116 16:22:11" or "20261116"
  let m1 = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m1) return { tahun: parseInt(m1[1], 10), bulan: parseInt(m1[2], 10) };
  // Format "2026-11-16" or "2026/11/16"
  let m2 = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (m2) return { tahun: parseInt(m2[1], 10), bulan: parseInt(m2[2], 10) };
  // Format "16-11-2026" or "16/11/2026"
  let m3 = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
  if (m3) return { tahun: parseInt(m3[3], 10), bulan: parseInt(m3[2], 10) };
  return null;
}

function classifyTnpsRow(row) {
  const candidates = [row.q1_ans, row.q2_ans, row.q3_ans, row.q4_ans, row.q5_ans, row.skor_hitung];
  let score = null;
  for (let i = 0; i < candidates.length; i++) {
    const raw = candidates[i];
    if (raw === "" || raw === null || raw === undefined) continue;
    const n = Number(String(raw).trim());
    if (!isNaN(n) && n >= 0 && n <= 10) { score = n; break; }
  }
  let bucket = "unknown";
  if (score !== null) {
    if (score >= 9) bucket = "promoter";
    else if (score >= 7) bucket = "passive";
    else bucket = "detractor";
  }
  const rawQ6 = String(row.q6_ans || "").trim();
  let topic = "", subTopic = "", comment = "";
  if (rawQ6) {
    if (rawQ6.includes("~")) {
      const parts = rawQ6.split("~").map(p => p.trim());
      topic = parts[0] || "";
      subTopic = parts[1] || "";
      comment = parts.slice(2).join(" - ").trim();
    } else {
      comment = rawQ6;
    }
  }
  const cleanedComment = comment.replace(/\s+/g, " ").trim();
  const isMeaningful = cleanedComment.length >= 4 && !/^[-._]+$/.test(cleanedComment);
  return {
    score,
    bucket,
    topic,
    subTopic,
    comment: cleanedComment,
    isMeaningful,
    surveyDate: String(row.survey_date || "").trim()
  };
}

function isDefaultTnpsPlaceholder(arr, kind) {
  if (!Array.isArray(arr) || !arr.length) return true;
  const joined = arr.map(s => String(s || "").trim()).filter(Boolean);
  if (!joined.length) return true;
  if (joined.length === 1) {
    if (kind === "mobile" && /CS sangat ramah dan membantu dengan baik/i.test(joined[0])) return true;
    if (kind === "fix" && /Konsisten mengedukasi paket & tarif dengan jelas kepada pelanggan IndiHome/i.test(joined[0])) return true;
  }
  return false;
}

const TNPS_CS_DIRECTORY = {
  "25286808": { name: "Putri Rahayu", isMachine: false },
  "25288220": { name: "Haura Putri", isMachine: false },
  "24281602": { name: "M. Ari Rafli", isMachine: false },
  "18011353": { name: "Sepryanda Yon", isMachine: false },
  "24282395": { name: "Ratih Hairani", isMachine: false },
  "T0000284": { name: "MyGraPARI", isMachine: true }
};

function resolveTnpsCsInfo(rawNik) {
  const nik = String(rawNik || "").trim().toUpperCase();
  if (!nik || nik === "-" || nik === "TANPA_LACCI" || nik === "N/A" || nik === "NULL") return null;
  if (TNPS_CS_DIRECTORY[nik]) return { nik, ...TNPS_CS_DIRECTORY[nik] };
  try {
    if (typeof sessionStorage !== "undefined") {
      const cached = JSON.parse(sessionStorage.getItem("gp_master_cs_cache_v1") || "null");
      if (cached && Array.isArray(cached.list)) {
        const hit = cached.list.find(c => String(c.nikAgent || c.nikRoster || "").trim().toUpperCase() === nik);
        if (hit && hit.nama) {
          const titleName = String(hit.nama).trim().toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase());
          return { nik, name: titleName, isMachine: String(hit.group || "").toUpperCase() === "MACHINE" || /^T\d/i.test(nik) };
        }
      }
    }
  } catch (e) {}
  try {
    if (typeof localStorage !== "undefined") {
      const cfg = JSON.parse(localStorage.getItem("grapari_master_config_v1") || "null");
      if (cfg && Array.isArray(cfg.csList)) {
        const hit = cfg.csList.find(c => String(c.nik || c.id || "").trim().toUpperCase() === nik);
        if (hit && hit.nama) return { nik, name: String(hit.nama).trim(), isMachine: /^T\d/i.test(nik) };
      }
    }
  } catch (e) {}
  const isMachine = /^T\d/i.test(nik) || /MYGRAPARI/i.test(nik);
  return { nik, name: isMachine ? ("MyGraPARI (" + nik + ")") : nik, isMachine };
}

function summarizeTnpsForPeriod(rows, tahun, bulan, maxNotes) {
  const limit = maxNotes || 3;
  const list = Array.isArray(rows) ? rows : [];
  const y = Number(tahun), m = Number(bulan);
  const filtered = list.filter(r => {
    const ym = parseTnpsYearMonth(r);
    return ym && ym.tahun === y && (!m || ym.bulan === m);
  });

  let promoter = 0, passive = 0, detractor = 0, validTotal = 0;
  const detractorItems = [], passiveItems = [], promoterItems = [];
  const csMap = {};

  filtered.forEach(r => {
    const c = classifyTnpsRow(r);
    if (c.bucket === "promoter") { promoter++; validTotal++; }
    else if (c.bucket === "passive") { passive++; validTotal++; }
    else if (c.bucket === "detractor") { detractor++; validTotal++; }

    if (c.bucket === "promoter" || c.bucket === "passive" || c.bucket === "detractor") {
      const rawNik = r.area_lacci ?? r.AREA_LACCI ?? r.nik ?? r.NIK ?? "";
      const csInfo = resolveTnpsCsInfo(rawNik);
      if (csInfo) {
        if (!csMap[csInfo.nik]) {
          csMap[csInfo.nik] = {
            nik: csInfo.nik,
            name: csInfo.name,
            isMachine: csInfo.isMachine,
            total: 0,
            promoter: 0,
            passive: 0,
            detractor: 0
          };
        }
        const entry = csMap[csInfo.nik];
        entry.total++;
        if (c.bucket === "promoter") entry.promoter++;
        else if (c.bucket === "passive") entry.passive++;
        else if (c.bucket === "detractor") entry.detractor++;
      }
    }

    if (c.isMeaningful) {
      if (c.bucket === "detractor") detractorItems.push(c);
      else if (c.bucket === "passive") passiveItems.push(c);
      else promoterItems.push(c);
    }
  });

  const byCs = Object.values(csMap).map(item => ({
    ...item,
    tnpsScore: item.total > 0 ? Number((((item.promoter - item.detractor) / item.total) * 100).toFixed(1)) : 0
  })).sort((a, b) => {
    if (a.isMachine !== b.isMachine) return a.isMachine ? 1 : -1;
    if (b.total !== a.total) return b.total - a.total;
    if (b.tnpsScore !== a.tnpsScore) return b.tnpsScore - a.tnpsScore;
    return a.name.localeCompare(b.name);
  });

  const tnpsScore = validTotal > 0 ? Number((((promoter - detractor) / validTotal) * 100).toFixed(2)) : null;
  const pctProm = validTotal > 0 ? Math.round((promoter / validTotal) * 100) : 0;
  const pctPass = validTotal > 0 ? Math.round((passive / validTotal) * 100) : 0;
  const pctDetr = validTotal > 0 ? Math.round((detractor / validTotal) * 100) : 0;

  const formatQuote = (item, prefixTag) => {
    let txt = item.comment;
    if (txt.length > 98) txt = txt.slice(0, 95).trim() + "...";
    const isGenericTopic = !item.topic || /pelayanan pelanggan|customer service/i.test(item.topic);
    const body = (!isGenericTopic && item.subTopic)
      ? `${item.subTopic}: ${txt}`
      : txt;
    return prefixTag ? `${prefixTag} ${body}` : body;
  };

  const normalizeFingerprint = txt => {
    const t = String(txt || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (/^(cs|petugas|pelayanan|pelayana|kakak|mbak)?\s*(nya\s*)?(sangat+\s*)?(ramah+|baik|bagus|sopan)(\s*(banget|sekali+|dan|baik|ramah+|bagus|sopan|pelayanannya|sekalii+))*$/.test(t)) {
      return "__GENERIC_RAMAH__";
    }
    return t.slice(0, 28);
  };

  const highlights = [];
  const usedFp = new Set();
  const pushUnique = (item, tag) => {
    if (highlights.length >= limit) return;
    const fp = normalizeFingerprint(item.comment);
    if (usedFp.has(fp)) return;
    usedFp.add(fp);
    highlights.push(formatQuote(item, tag));
  };

  detractorItems.sort((a, b) => b.comment.length - a.comment.length).forEach(it => pushUnique(it, "[Detractor]"));
  passiveItems.sort((a, b) => b.comment.length - a.comment.length).forEach(it => pushUnique(it, "[Passive]"));
  const scoredPromoters = promoterItems.slice().sort((a, b) => {
    const scoreItem = it => {
      let s = 0;
      const isNonGenericTopic = it.topic && !/pelayanan pelanggan|customer service/i.test(it.topic);
      if (isNonGenericTopic) s += 30;
      const len = it.comment.length;
      if (len >= 22 && len <= 95) s += 20;
      else if (len > 12) s += 10;
      if (/jelas|solutif|promo|mudah|bintang|mantap|membantu|cepat|arahan/i.test(it.comment)) s += 15;
      if (normalizeFingerprint(it.comment) === "__GENERIC_RAMAH__") s -= 12;
      return s;
    };
    return scoreItem(b) - scoreItem(a);
  });
  scoredPromoters.forEach(it => pushUnique(it, ""));
  if (highlights.length < limit) {
    promoterItems.forEach(it => {
      if (highlights.length >= limit) return;
      const q = formatQuote(it, "");
      if (!highlights.includes(q)) highlights.push(q);
    });
  }

  return {
    total: validTotal,
    rawCount: filtered.length,
    promoter,
    passive,
    detractor,
    pctProm,
    pctPass,
    pctDetr,
    tnpsScore,
    commentCount: detractorItems.length + passiveItems.length + promoterItems.length,
    highlights,
    byCs
  };
}

function findTeamMemberByName(teamList, nama) {
  const list = Array.isArray(teamList) ? teamList : [];
  const raw = String(nama || "").trim().toUpperCase();
  if (!raw || !list.length) return null;
  const norm = s => String(s || "").trim().toUpperCase().replace(/[^A-Z0-9\s]/g, " ").replace(/\s+/g, " ");
  const squeeze = s => norm(s).replace(/([A-Z])\1+/g, "$1"); // MUHAMMAD -> MUHAMAD

  const qNorm = norm(raw);
  const qSq = squeeze(raw);

  // 1. Exact or squeezed match
  let found = list.find(t => norm(t.nama) === qNorm || squeeze(t.nama) === qSq);
  if (found) return found;

  // 2. ShortName match
  const qTokens = qSq.split(" ").filter(Boolean);
  found = list.find(t => {
    const sn = squeeze(t.shortName);
    return sn && (qSq === sn || qTokens.includes(sn));
  });
  if (found) return found;

  // 3. Best token overlap (handles middle/last name or spelling variants like MUHAMMAD ARI RAFLI <-> MUHAMAD ARI RAFLI)
  let best = null, bestScore = 0;
  list.forEach(t => {
    const tTokens = squeeze(t.nama).split(" ").filter(Boolean);
    if (!tTokens.length) return;
    const shared = qTokens.filter(w => tTokens.includes(w));
    const score = shared.length / Math.max(qTokens.length, tTokens.length);
    if (shared.length >= 2 || (shared.length === 1 && shared[0].length >= 4 && score >= 0.45)) {
      if (score > bestScore) { bestScore = score; best = t; }
    }
  });
  return best;
}

/* ========================================================================
 * GLOBAL PORTAL AUTH SHIELD — PROTEKSI SEMUA HALAMAN HTML (ANTI-BOCOR)
 * - Token sesi hanya disimpan di memori JS same-origin parent (tanpa localStorage)
 * - Verifikasi password 100% di server (Apps Script AuthGuard.gs / Preview Server)
 * - Setiap HTML yang dibuka langsung lewat URL otomatis terkunci sebelum data dimuat
 * ======================================================================== */
(function initGlobalAuthShield() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const DAILY_GAS_COOKIE_NAME = "gp_portal_daily_v1";

  function checkAndConsumeForceLogin() {
    try {
      const qs = new URLSearchParams(window.location.search || "");
      if (qs.get("forceLogin") === "1" || qs.get("reauth") === "1") {
        qs.delete("forceLogin");
        qs.delete("reauth");
        const nextUrl = window.location.pathname + (qs.toString() ? "?" + qs.toString() : "") + (window.location.hash || "");
        try { window.history.replaceState(null, "", nextUrl); } catch (e) {}
        return true;
      }
    } catch (e) {}
    return false;
  }

  let forceFreshLogin = checkAndConsumeForceLogin();

  function getTodayWibKey() {
    const d = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${d.getUTCFullYear()}-${m}-${day}`;
  }

  function getEndOfTodayWibMs() {
    const offsetMs = 7 * 60 * 60 * 1000;
    const d = new Date(Date.now() + offsetMs);
    const endUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999);
    return Math.max(Date.now() + 60000, endUtc - offsetMs);
  }

  function readDailyGasCookie() {
    try {
      const rawCookie = String(document.cookie || "");
      const m = rawCookie.match(new RegExp("(?:^|;\\s*)" + DAILY_GAS_COOKIE_NAME + "=([^;]+)"));
      if (!m || !m[1]) return null;
      const parsed = JSON.parse(decodeURIComponent(m[1]));
      if (!parsed || !parsed.token || !parsed.exp || Date.now() > parsed.exp) {
        clearDailyGasCookie();
        return null;
      }
      if (parsed.dayKey && parsed.dayKey !== getTodayWibKey()) {
        clearDailyGasCookie();
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function writeDailyGasCookie(sess) {
    try {
      if (!sess || sess.backend !== "gas" || !sess.token) return;
      const expMs = Math.min(Number(sess.exp || getEndOfTodayWibMs()), getEndOfTodayWibMs());
      const maxAge = Math.max(60, Math.floor((expMs - Date.now()) / 1000));
      const payload = encodeURIComponent(JSON.stringify({
        token: sess.token,
        user: sess.user || "admin",
        role: sess.role || "admin",
        exp: expMs,
        dayKey: sess.dayKey || getTodayWibKey(),
        backend: "gas"
      }));
      const secureFlag = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${DAILY_GAS_COOKIE_NAME}=${payload}; Path=/; Max-Age=${maxAge}; SameSite=Strict${secureFlag}`;
    } catch (e) {}
  }

  function clearDailyGasCookie() {
    try {
      const secureFlag = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${DAILY_GAS_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Strict${secureFlag}`;
    } catch (e) {}
  }

  function getAuthHost() {
    let cur = window;
    try {
      while (cur.parent && cur.parent !== cur) {
        void cur.parent.location.origin;
        cur = cur.parent;
      }
    } catch (e) {}
    return cur;
  }

  // Jika masuk lewat link ?forceLogin=1 (dari portal graparipainan), hapus sesi lama & wajib login ulang
  if (forceFreshLogin) {
    getAuthHost().__gpAuthSession = null;
    clearDailyGasCookie();
  }

  function getSession() {
    if (forceFreshLogin) return null;
    const host = getAuthHost();
    const s = host.__gpAuthSession;
    if (!s || !s.token || !s.exp || Date.now() > s.exp || (s.dayKey && s.dayKey !== getTodayWibKey())) {
      if (s) host.__gpAuthSession = null;
      return null;
    }
    return s;
  }

  function setSession(sess) {
    const host = getAuthHost();
    if (sess) forceFreshLogin = false;
    host.__gpAuthSession = sess;
    if (!sess) {
      clearDailyGasCookie();
    } else if (sess.backend === "gas") {
      writeDailyGasCookie(sess);
    }
  }

  const waiters = [];
  let restorePromise = null;

  function resolveWaiters(sess) {
    while (waiters.length) {
      const fn = waiters.shift();
      try { fn(sess); } catch (e) {}
    }
  }

  function setPageLocked(locked) {
    const styleId = "gpAuthLockStyle";
    let st = document.getElementById(styleId);
    if (locked) {
      if (!st) {
        st = document.createElement("style");
        st.id = styleId;
        st.textContent = "body > *:not(#gpAuthShield){visibility:hidden !important;pointer-events:none !important;}";
        (document.head || document.documentElement).appendChild(st);
      }
    } else if (st) {
      st.remove();
    }
  }

  async function tryRestoreDailySession() {
    if (forceFreshLogin) return null;
    const inMem = getSession();
    if (inMem) return inMem;

    const host = getAuthHost();
    if (host.__gpAuthRestorePromise) return host.__gpAuthRestorePromise;

    const task = (async () => {
      // 1. Cek sesi harian Apps Script (tersimpan di cookie harian SameSite=Strict, WAJIB verifikasi ke server GAS)
      const savedGas = readDailyGasCookie();
      if (savedGas && savedGas.token && isApiConfigured()) {
        try {
          const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
          const r = await fetch(getApiUrl() + "?action=authVerify&token=" + encodeURIComponent(savedGas.token), {
            method: "GET",
            redirect: "follow",
            signal: ctrl ? ctrl.signal : undefined
          });
          if (timer) clearTimeout(timer);
          const j = JSON.parse(await r.text());
          if (j && j.success === true && j.authenticated === true) {
            const restored = {
              token: savedGas.token,
              user: j.user || savedGas.user || "admin",
              role: j.role || savedGas.role || "admin",
              exp: Number(j.exp || savedGas.exp || getEndOfTodayWibMs()),
              dayKey: j.dayKey || getTodayWibKey(),
              backend: "gas"
            };
            setSession(restored);
            try { window.parent.postMessage({ type: "GP_AUTH_CHANGED", authenticated: true, user: restored.user }, "*"); } catch (e) {}
            return restored;
          }
        } catch (e) {}
        clearDailyGasCookie();
      }

      // 2. Cek sesi harian Preview Server (HttpOnly cookie otomatis via /api/auth/me)
      try {
        const r2 = await fetch("/api/auth/me", { method: "GET", credentials: "same-origin" });
        if (r2.ok) {
          const j2 = JSON.parse(await r2.text());
          if (j2 && j2.success === true && j2.authenticated === true && j2.token) {
            const restoredLocal = {
              token: j2.token,
              user: j2.user || "admin",
              role: j2.role || "admin",
              exp: Number(j2.exp || getEndOfTodayWibMs()),
              dayKey: getTodayWibKey(),
              backend: "local"
            };
            setSession(restoredLocal);
            try { window.parent.postMessage({ type: "GP_AUTH_CHANGED", authenticated: true, user: restoredLocal.user }, "*"); } catch (e) {}
            return restoredLocal;
          }
        }
      } catch (e) {}

      return null;
    })();

    host.__gpAuthRestorePromise = task;
    restorePromise = task;
    task.finally(() => {
      if (host.__gpAuthRestorePromise === task) host.__gpAuthRestorePromise = null;
      if (restorePromise === task) restorePromise = null;
    });
    return task;
  }

  async function detectAuthBackend() {
    let gasReason = "";
    // 1. Prioritas utama: Google Apps Script BestCS_API (AuthGuard.gs)
    if (isApiConfigured()) {
      try {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
        const r = await fetch(getApiUrl() + "?action=authStatus", { method: "GET", redirect: "follow", signal: ctrl ? ctrl.signal : undefined });
        if (timer) clearTimeout(timer);
        const rawTxt = await r.text();
        let j = null;
        try { j = JSON.parse(rawTxt); } catch (pe) { gasReason = "Respon Apps Script bukan JSON (cek akses Deploy = Anyone)."; }
        if (j && j.success === true && typeof j.configured === "boolean") {
          return { backend: "gas", configured: j.configured, mode: j.mode || "gas" };
        }
        if (j && j.error) gasReason = String(j.error);
      } catch (e) {
        gasReason = (e && e.name === "AbortError") ? "Timeout menghubungi Apps Script." : "Gagal terhubung ke Apps Script.";
      }
    }
    // 2. Preview Server Auth (/api/auth/status)
    try {
      const r2 = await fetch("/api/auth/status", { method: "GET", credentials: "same-origin" });
      if (r2.ok) {
        const j2 = JSON.parse(await r2.text());
        if (j2 && j2.success === true && typeof j2.configured === "boolean") {
          return { backend: "local", configured: j2.configured, mode: j2.mode || "local" };
        }
      }
    } catch (e) {}
    // 3. Fail-closed: AuthGuard.gs belum aktif di URL Apps Script yang terpasang
    return { backend: "unconfigured", configured: false, mode: "missing", reason: gasReason };
  }

  async function submitAuthRequest(backend, isSetup, username, password) {
    if (backend === "gas") {
      const res = await fetch(getApiUrl(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: isSetup ? "authSetup" : "authLogin", username, password }),
        redirect: "follow"
      });
      return JSON.parse(await res.text());
    }
    if (backend === "local") {
      const res = await fetch(isSetup ? "/api/auth/setup" : "/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      return JSON.parse(await res.text());
    }
    return { success: false, error: "Server autentikasi belum aktif. Pasang AuthGuard.gs di Apps Script terlebih dahulu." };
  }

  function removeShield() {
    const el = document.getElementById("gpAuthShield");
    if (el) el.remove();
    setPageLocked(false);
  }

  function mountShield() {
    if (getSession()) {
      removeShield();
      return;
    }
    setPageLocked(true);
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", mountShield, { once: true });
      return;
    }
    if (document.getElementById("gpAuthShield")) return;

    const overlay = document.createElement("div");
    overlay.id = "gpAuthShield";
    overlay.style.cssText = [
      "position:fixed", "inset:0", "z-index:2147483647",
      "background:radial-gradient(circle at 20% 20%, #2a0a10 0%, #090d16 55%, #05070e 100%)",
      "display:flex", "align-items:center", "justify-content:center",
      "padding:20px", "font-family:Inter,system-ui,-apple-system,sans-serif", "color:#f8fafc"
    ].join(";");

    const card = document.createElement("div");
    card.style.cssText = [
      "width:100%", "max-width:430px",
      "background:rgba(15,23,42,0.92)", "border:1px solid rgba(255,255,255,0.12)",
      "border-top:4px solid #e50914", "border-radius:18px",
      "padding:28px 26px 24px", "box-shadow:0 28px 80px rgba(0,0,0,0.65)",
      "backdrop-filter:blur(12px)"
    ].join(";");

    const head = document.createElement("div");
    head.style.cssText = "text-align:center;margin-bottom:18px;";

    const badge = document.createElement("div");
    badge.style.cssText = "width:52px;height:52px;margin:0 auto 12px;border-radius:14px;background:linear-gradient(135deg,#e50914,#f97316);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:900;color:#fff;box-shadow:0 10px 24px rgba(229,9,20,0.4);";
    badge.textContent = "GP";

    const title = document.createElement("h2");
    title.style.cssText = "margin:0;font-size:19px;font-weight:900;letter-spacing:-0.02em;color:#ffffff;";
    title.textContent = "Portal Internal GraPARI Painan";

    const sub = document.createElement("p");
    sub.id = "gpAuthSub";
    sub.style.cssText = "margin:6px 0 0;font-size:12px;color:#94a3b8;line-height:1.45;";
    sub.textContent = "Memeriksa sesi login harian...";

    head.appendChild(badge);
    head.appendChild(title);
    head.appendChild(sub);
    card.appendChild(head);

    const errBox = document.createElement("div");
    errBox.id = "gpAuthErr";
    errBox.style.cssText = "display:none;background:rgba(220,38,38,0.16);border:1px solid rgba(248,113,113,0.45);color:#fecaca;border-radius:10px;padding:10px 12px;font-size:12px;font-weight:600;margin-bottom:14px;line-height:1.45;white-space:pre-line;";
    card.appendChild(errBox);

    const cfgBox = document.createElement("div");
    cfgBox.id = "gpAuthCfgBox";
    cfgBox.style.cssText = "display:none;flex-direction:column;gap:9px;margin-bottom:6px;";

    const cfgLbl = document.createElement("label");
    cfgLbl.style.cssText = "font-size:11px;font-weight:700;color:#cbd5e1;";
    cfgLbl.textContent = "URL Web App BestCS_API (tempel jika Anda membuat New Deployment baru):";

    const cfgInp = document.createElement("input");
    cfgInp.type = "url";
    cfgInp.value = getApiUrl();
    cfgInp.placeholder = "https://script.google.com/macros/s/.../exec";
    cfgInp.style.cssText = "width:100%;box-sizing:border-box;background:#0b1120;border:1.5px solid #334155;border-radius:10px;padding:9px 11px;font-size:12px;color:#fff;font-family:inherit;outline:none;";

    const cfgBtn = document.createElement("button");
    cfgBtn.type = "button";
    cfgBtn.style.cssText = "width:100%;border:none;border-radius:10px;padding:10px 12px;background:#1e293b;border:1px solid #475569;color:#fff;font-size:12.5px;font-weight:800;cursor:pointer;font-family:inherit;";
    cfgBtn.textContent = "Simpan URL & Cek Ulang";

    cfgBox.appendChild(cfgLbl);
    cfgBox.appendChild(cfgInp);
    cfgBox.appendChild(cfgBtn);
    card.appendChild(cfgBox);

    const form = document.createElement("form");
    form.style.cssText = "display:flex;flex-direction:column;gap:12px;";
    form.autocomplete = "off";

    const makeField = (id, labelText, type, placeholder) => {
      const wrap = document.createElement("div");
      const lbl = document.createElement("label");
      lbl.htmlFor = id;
      lbl.style.cssText = "display:block;font-size:11.5px;font-weight:700;color:#cbd5e1;margin-bottom:5px;";
      lbl.textContent = labelText;
      const inp = document.createElement("input");
      inp.id = id;
      inp.type = type;
      inp.placeholder = placeholder;
      inp.required = true;
      inp.style.cssText = "width:100%;box-sizing:border-box;background:#0b1120;border:1.5px solid #334155;border-radius:10px;padding:10px 12px;font-size:13.5px;color:#ffffff;font-family:inherit;outline:none;";
      inp.addEventListener("focus", () => { inp.style.borderColor = "#e50914"; });
      inp.addEventListener("blur", () => { inp.style.borderColor = "#334155"; });
      wrap.appendChild(lbl);
      wrap.appendChild(inp);
      return { wrap, inp };
    };

    const fUser = makeField("gpAuthUser", "Username", "text", "Masukkan username admin");
    const fPass = makeField("gpAuthPass", "Password", "password", "Masukkan password");
    const fConf = makeField("gpAuthConf", "Konfirmasi Password", "password", "Ulangi password");
    fConf.wrap.style.display = "none";
    fConf.inp.required = false;

    const btn = document.createElement("button");
    btn.type = "submit";
    btn.disabled = true;
    btn.style.cssText = "margin-top:4px;width:100%;border:none;border-radius:10px;padding:11px 14px;background:linear-gradient(135deg,#e50914,#dc2626);color:#fff;font-size:13.5px;font-weight:800;cursor:pointer;font-family:inherit;box-shadow:0 8px 20px rgba(229,9,20,0.35);";
    btn.textContent = "Menghubungkan...";

    const foot = document.createElement("div");
    foot.id = "gpAuthFoot";
    foot.style.cssText = "margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;color:#64748b;text-align:center;line-height:1.45;";
    foot.textContent = "Sesi login berlaku 1 hari penuh hingga 23:59 WIB. Lupa password? Jalankan resetPortalAdmin di Apps Script BestCS_API.";

    form.appendChild(fUser.wrap);
    form.appendChild(fPass.wrap);
    form.appendChild(fConf.wrap);
    form.appendChild(btn);
    card.appendChild(form);
    card.appendChild(foot);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    let authState = { backend: "unconfigured", configured: false };

    const showErr = msg => {
      errBox.textContent = msg;
      errBox.style.display = msg ? "block" : "none";
    };

    const runBackendCheck = () => {
      showErr("");
      sub.textContent = "Memeriksa sesi login harian...";
      cfgBtn.disabled = true;
      cfgBtn.textContent = "Memeriksa...";
      tryRestoreDailySession().then(restored => {
        if (restored) {
          removeShield();
          resolveWaiters(restored);
          return;
        }
        sub.textContent = "Memeriksa koneksi keamanan server...";
        detectAuthBackend().then(info => {
          authState = info;
          cfgBtn.disabled = false;
          cfgBtn.textContent = "Simpan URL & Cek Ulang";
          if (info.backend === "unconfigured") {
            form.style.display = "none";
            cfgBox.style.display = "flex";
            sub.textContent = "Server Apps Script belum merespon fungsi login.";
            const detail = info.reason ? "\nRespon server: " + info.reason : "";
            showErr("Pastikan di Apps Script BestCS_API:\n1) Baris handlePortalAuth(e, ...) sudah ditaruh di paling atas doGet & doPost.\n2) Deploy lewat Manage deployments -> Edit -> Version: New version -> Deploy (atau tempel URL baru di bawah)." + detail);
            return;
          }
          cfgBox.style.display = "none";
          form.style.display = "flex";
          btn.disabled = false;
          if (!info.configured) {
            sub.textContent = "Pertama kali masuk: buat akun & password Admin untuk mengunci seluruh halaman portal.";
            fUser.inp.value = "admin";
            fConf.wrap.style.display = "block";
            fConf.inp.required = true;
            btn.textContent = "Buat Password Admin & Masuk";
          } else {
            sub.textContent = forceFreshLogin
              ? "Akses dari Portal Aplikasi — wajib login ulang (mengabaikan sesi harian)."
              : "Login harian — cukup 1x masuk untuk hari ini (berlaku hingga 23:59 WIB).";
            fConf.wrap.style.display = "none";
            fConf.inp.required = false;
            btn.textContent = "Masuk ke Portal";
          }
          fUser.inp.focus();
        });
      });
    };

    cfgBtn.addEventListener("click", () => {
      const val = cfgInp.value.trim();
      if (!/^https:\/\/script\.google\.com\/macros\/s\//.test(val)) {
        showErr("URL harus diawali https://script.google.com/macros/s/...");
        return;
      }
      try { localStorage.setItem("bestcs_api_url_override", val); } catch (e) {}
      runBackendCheck();
    });

    runBackendCheck();

    form.addEventListener("submit", async e => {
      e.preventDefault();
      showErr("");
      const username = fUser.inp.value.trim();
      const password = fPass.inp.value;
      const isSetup = !authState.configured;
      if (isSetup) {
        if (password.length < 6) { showErr("Password minimal 6 karakter."); return; }
        if (password !== fConf.inp.value) { showErr("Konfirmasi password tidak cocok."); return; }
      }
      btn.disabled = true;
      const prevTxt = btn.textContent;
      btn.textContent = "Memverifikasi...";
      try {
        const res = await submitAuthRequest(authState.backend, isSetup, username, password);
        if (!res || !res.success || !res.token) {
          showErr((res && res.error) || "Login gagal. Periksa username & password Anda.");
          btn.disabled = false;
          btn.textContent = prevTxt;
          return;
        }
        const sess = {
          token: res.token,
          user: res.user || username,
          role: res.role || "admin",
          exp: res.exp || getEndOfTodayWibMs(),
          dayKey: res.dayKey || getTodayWibKey(),
          backend: authState.backend
        };
        setSession(sess);
        removeShield();
        try { window.parent.postMessage({ type: "GP_AUTH_CHANGED", authenticated: true, user: sess.user }, "*"); } catch (err) {}
        resolveWaiters(sess);
      } catch (err) {
        showErr("Gagal menghubungi server login: " + (err && err.message ? err.message : "Coba lagi"));
        btn.disabled = false;
        btn.textContent = prevTxt;
      }
    });
  }

  window.gpGetCurrentUser = function () {
    const s = getSession();
    return s ? { user: s.user, role: s.role, backend: s.backend } : null;
  };

  window.gpEnsureAuthenticated = function () {
    const existing = getSession();
    if (existing) {
      removeShield();
      return Promise.resolve(existing);
    }
    mountShield();
    return new Promise(resolve => { waiters.push(resolve); });
  };

  window.gpClearSession = function (remount) {
    setSession(null);
    if (remount !== false) mountShield();
  };

  window.gpLogout = async function () {
    const s = getSession() || readDailyGasCookie();
    setSession(null);
    try {
      if (s && s.token) {
        if (s.backend === "gas" && isApiConfigured()) {
          await fetch(getApiUrl(), {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "authLogout", token: s.token }),
            redirect: "follow"
          }).catch(() => {});
        } else if (s.backend === "local") {
          await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Authorization": "Bearer " + s.token }
          }).catch(() => {});
        }
      }
    } catch (e) {}
    try { window.parent.postMessage({ type: "GP_AUTH_CHANGED", authenticated: false }, "*"); } catch (e) {}
    mountShield();
  };

  // Kunci halaman saat boot lalu coba pulihkan sesi harian yang terverifikasi server
  if (!getSession()) {
    setPageLocked(true);
    if (document.body) mountShield();
    else document.addEventListener("DOMContentLoaded", mountShield, { once: true });
  }
})();

/* ==================== MASTER CS GLOBAL LOADER (1 SUMBER) ==================== */
const GP_MASTER_CS_CACHE_KEY = "gp_master_cs_cache_v1";

function gpApplyMasterCsToGlobals(data) {
  if (!data || !Array.isArray(data.list) || !data.list.length) return data;
  try {
    if (Array.isArray(DEFAULT_CS_LIST)) {
      const activeCsr = data.list
        .filter(x => x && x.aktif !== false && String(x.group || "").toUpperCase() === "CSR")
        .map(x => String(x.nama || "").trim().toUpperCase())
        .filter(Boolean);
      if (activeCsr.length) {
        DEFAULT_CS_LIST.length = 0;
        activeCsr.forEach(nm => DEFAULT_CS_LIST.push(nm));
      }
    }
    if (typeof TNPS_CS_DIRECTORY === "object" && TNPS_CS_DIRECTORY) {
      data.list.forEach(x => {
        const nik = String(x.nikAgent || "").trim().toUpperCase();
        if (!nik) return;
        const titleName = String(x.nama || "").toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase());
        TNPS_CS_DIRECTORY[nik] = {
          name: titleName,
          isMachine: String(x.group || "").toUpperCase() === "MACHINE"
        };
      });
    }
  } catch (e) {}
  return data;
}

function gpClearMasterCsCache() {
  try { sessionStorage.removeItem(GP_MASTER_CS_CACHE_KEY); } catch (e) {}
}

async function gpLoadMasterCs(forceRefresh) {
  try {
    if (!forceRefresh) {
      const raw = sessionStorage.getItem(GP_MASTER_CS_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached && cached.ts && (Date.now() - cached.ts) < 5 * 60 * 1000 && Array.isArray(cached.list)) {
          return gpApplyMasterCsToGlobals(cached);
        }
      }
    }
  } catch (e) {}
  try {
    const res = await apiGet({ action: "ambilMasterCs" });
    if (res && res.success && Array.isArray(res.list)) {
      const payload = { ts: Date.now(), list: res.list, activeCsr: res.activeCsr || [], nikMap: res.nikMap || {}, agentNikMap: res.agentNikMap || {} };
      try { sessionStorage.setItem(GP_MASTER_CS_CACHE_KEY, JSON.stringify(payload)); } catch (e) {}
      return gpApplyMasterCsToGlobals(payload);
    }
  } catch (e) {}
  return null;
}
