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
