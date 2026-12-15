#!/usr/bin/env node
// Daily collector for /xrp-etf-tracker. Updates data/xrp-etf.json in place.
//
// Sources (all public, no keys), one adapter per issuer:
//   XRP  (Bitwise)   bitwiseetfs.com/single-asset/xrp       server-rendered HTML
//   XRPZ (Franklin)  franklintempleton.com/api/pds/...       public GraphQL
//   XRPC (Canary)    canaryetfs.com/xrpc/                    HTML, daily history table since launch
//   TOXR (21Shares)  api.primary.21shares.com/api/...        JSON, daily history
//   GXRP (Grayscale) etfs.grayscale.com/gxrp                 blocks bots (HTTP 429): best effort
//
// Flows: a day's net flow is Δ shares outstanding × NAV. Canary and 21Shares
// publish their full history, so their flows come from it. Bitwise and
// Grayscale are snapshotted daily (data.snapshots) and differenced. Franklin's
// share count lags its XRP holdings by a day, so its flow is Δ XRP held × price.
//
// Safety: an adapter that fails, or returns figures that do not reconcile
// (assets vs shares × NAV, assets vs XRP held × price), keeps the fund's last
// good values and is marked stale; it never writes nulls over good data. Rows
// already in data.flows (reconciled history) are never overwritten.
//
// Usage: node scripts/fetch-xrp-etf.mjs [--dry-run]   (exit 0 even when a
// source is stale; exit 1 only when nothing could be read at all)

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const DRY = process.argv.includes("--dry-run");
const FILE = join(process.cwd(), "data", "xrp-etf.json");
const RICH = join(process.cwd(), "data", "xrp-richlist.json");
const UA = "Mozilla/5.0 (compatible; HarvestFinanceDataBot/1.0; +https://harvest.finance/xrp-etf-tracker)";
const TIMEOUT_MS = 25_000;

const log = (...a) => console.log("[xrp-etf]", ...a);
const num = (s) => {
  if (s == null) return null;
  const n = Number(String(s).replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};
// A dollar amount as issuers print it: "$231.52 Million", "$40.8M", "$38,662,018".
const usd = (s) => {
  const m = String(s ?? "").match(/\$?\s*([\d,]+(?:\.\d+)?)\s*(K|M|B|thousand|million|billion)?\b/i);
  if (!m) return null;
  const n = num(m[1]);
  const unit = (m[2] || "").toLowerCase()[0];
  return n == null ? null : n * ({ k: 1e3, t: 1e3, m: 1e6, b: 1e9 }[unit] ?? 1);
};
const isoFromUs = (s) => {
  const m = String(s || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
};
const isoFromAny = (s) => {
  if (!s) return null;
  const us = isoFromUs(s);
  if (us) return us;
  const m = String(s).match(/(\d{4})-?(\d{2})-?(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const strip = (h) =>
  h
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

async function http(url, opts = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, {
      method: opts.method || "GET",
      body: opts.body,
      signal: ctl.signal,
      headers: { "user-agent": UA, accept: opts.accept || "*/*", ...(opts.headers || {}) },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return opts.json ? await r.json() : await r.text();
  } finally {
    clearTimeout(t);
  }
}

// ---------- adapters: each returns { date, xrpHeld, aumUsd, sharesOut, nav, history?, source } ----------

async function bitwise() {
  const url = "https://www.bitwiseetfs.com/single-asset/xrp";
  const t = strip(await http(url));
  const after = (label, re = /([\d,]+(?:\.\d+)?)/) => {
    const i = t.search(label);
    if (i < 0) return null;
    const m = t.slice(i, i + 160).match(re);
    return m ? num(m[1]) : null;
  };
  const dates = [...t.matchAll(/as of:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/gi)].map((m) => isoFromUs(m[1])).filter(Boolean).sort();
  return {
    date: dates[dates.length - 1] ?? null,
    xrpHeld: after(/XRP in Trust/i),
    sharesOut: after(/Shares Outstanding/i),
    nav: after(/\bNAV\b/, /\$\s*([\d,]+\.\d+)/),
    aumUsd: (() => {
      // Bitwise states AUM in short form ("$305.5M"): scale by the suffix.
      const i = t.search(/\bAUM\b|Net Assets/i);
      const m = i < 0 ? null : t.slice(i, i + 160).match(/\$\s*([\d,]+(?:\.\d+)?)\s*([KMB])?\b/i);
      if (!m) return null;
      const scale = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] || "").toUpperCase()] ?? 1;
      return num(m[1]) * scale;
    })(),
    source: url,
  };
}

async function franklin() {
  const url = "https://www.franklintempleton.com/api/pds/price-and-performance";
  const q = (query) =>
    http(url, { method: "POST", json: true, accept: "application/json", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) });
  const args = `fundid:"47318",shareclasscode:"SINGLCLASS",countrycode:"US",languagecode:"en_US"`;
  const [ff, ov] = await Promise.all([
    q(`{ FundFact(${args}){elemname elemvalue asofdate} }`),
    q(`{ Overview(${args}){ aum{asofdate totnetassets} shareclass{ nav{navdate navvalue} } } }`),
  ]);
  const facts = ff?.data?.FundFact ?? [];
  const fact = (re) => facts.find((f) => re.test(f.elemname || ""));
  const o = Array.isArray(ov?.data?.Overview) ? ov.data.Overview[0] : ov?.data?.Overview;
  const navRow = Array.isArray(o?.shareclass) ? o.shareclass[0]?.nav : o?.shareclass?.nav;
  const nav = Array.isArray(navRow) ? navRow[0] : navRow;
  const aum = Array.isArray(o?.aum) ? o.aum[0] : o?.aum;
  const xrp = fact(/XRP in Fund/i);
  return {
    date: isoFromAny(xrp?.asofdate) ?? isoFromAny(nav?.navdate) ?? isoFromAny(aum?.asofdate),
    xrpHeld: num(xrp?.elemvalue),
    sharesOut: num(fact(/Shares Outstanding/i)?.elemvalue),
    nav: num(nav?.navvalue),
    aumUsd: usd(aum?.totnetassets), // "$231.52 Million"
    source: url,
  };
}

async function canary() {
  const url = "https://canaryetfs.com/xrpc/";
  const html = await http(url);
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) =>
    [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => strip(c[1]).trim()),
  );
  // History table: find its header row by column names, then read the rows below it.
  const hi = rows.findIndex((r) => r.some((c) => /shares outstanding/i.test(c)) && r.some((c) => /^nav$/i.test(c)) && r.some((c) => /date/i.test(c)));
  if (hi < 0) throw new Error("history table not found");
  const head = rows[hi].map((c) => c.toLowerCase());
  const col = (re) => head.findIndex((c) => re.test(c));
  const cDate = col(/date/), cAssets = col(/net assets/), cShares = col(/shares outstanding/), cNav = col(/^nav$/), cTicker = col(/ticker/);
  // The table lists every Canary fund (HBR, LTCC, SOLC, ...): keep XRPC's rows only.
  if (cTicker < 0) throw new Error("history table has no ticker column");
  const hist = [];
  for (const r of rows.slice(hi + 1)) {
    if (r.length < head.length || r[cTicker] !== "XRPC") continue;
    const date = isoFromAny(r[cDate]);
    const sharesOut = num(r[cShares]), nav = num(r[cNav]), aumUsd = num(r[cAssets]);
    if (!date || sharesOut == null || nav == null) continue;
    hist.push({ date, aumUsd, sharesOut, nav });
  }
  hist.sort((a, b) => a.date.localeCompare(b.date));
  // Holdings table: XRP quantity (dated the next morning).
  const holding = rows.find((r) => r.includes("XRPC") && r.some((c) => /^XRP$/i.test(c)) && r.some((c) => /^[\d,]+\.\d+$/.test(c)));
  const xrpHeld = holding ? num(holding.find((c) => /^[\d,]+\.\d+$/.test(c) && num(c) > 1e6)) : null;
  const last = hist[hist.length - 1];
  return { date: last?.date ?? null, xrpHeld, sharesOut: last?.sharesOut ?? null, nav: last?.nav ?? null, aumUsd: last?.aumUsd ?? null, history: hist, source: url };
}

async function shares21() {
  const base = "https://api.primary.21shares.com/api";
  const [det, val] = await Promise.all([
    http(`${base}/product_details/TOXR`, { json: true, accept: "application/json" }),
    http(`${base}/product_valuation_history/TOXR`, { json: true, accept: "application/json" }),
  ]);
  const d = det?.data ?? det;
  const pick = (o, ...keys) => {
    for (const k of keys) if (o && o[k] != null) return o[k];
    return null;
  };
  const rowsRaw = Array.isArray(val) ? val : val?.data ?? val?.results ?? [];
  const hist = rowsRaw
    .map((r) => ({
      date: isoFromAny(pick(r, "date", "valuation_date", "as_of_date")),
      aumUsd: num(pick(r, "total_nav", "aum")),
      sharesOut: num(pick(r, "units_outstanding", "shares_outstanding", "shares")),
      nav: num(pick(r, "nav", "nav_per_share")),
    }))
    .filter((r) => r.date && r.sharesOut != null && r.nav != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = hist[hist.length - 1];
  const xrpPerShare = num(pick(d, "coin_entitlement_per_share"));
  const sharesOut = num(pick(d, "shares", "units_outstanding")) ?? last?.sharesOut ?? null;
  const price = num(pick(d, "constituent_price", "underlying_price", "index_price"));
  return {
    date: isoFromAny(pick(d, "as_of_date", "date", "nav_date")) ?? last?.date ?? null,
    xrpHeld: num(pick(d, "quantity")) ?? (xrpPerShare && sharesOut ? xrpPerShare * sharesOut : null),
    sharesOut,
    nav: num(pick(d, "nav")) ?? last?.nav ?? null,
    aumUsd: num(pick(d, "total_nav")) ?? last?.aumUsd ?? null,
    xrpPrice: price,
    history: hist,
    source: `${base}/product_details/TOXR`,
  };
}

async function grayscale() {
  // Behind a bot checkpoint (HTTP 429) from most networks; when it does load,
  // the page states AUM, shares outstanding, XRP in the fund and NAV.
  const url = "https://etfs.grayscale.com/gxrp";
  const t = strip(await http(url));
  const after = (label, re = /([\d,]+(?:\.\d+)?)/) => {
    const i = t.search(label);
    if (i < 0) return null;
    const m = t.slice(i, i + 160).match(re);
    return m ? num(m[1]) : null;
  };
  const dates = [...t.matchAll(/as of:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/gi)].map((m) => isoFromUs(m[1])).filter(Boolean).sort();
  return {
    date: dates[dates.length - 1] ?? null,
    xrpHeld: after(/Total XRP in (?:the )?(?:Fund|Trust)/i),
    sharesOut: after(/Shares Outstanding/i),
    nav: after(/NAV(?: per share)?/i, /\$\s*([\d,]+\.\d+)/),
    // The fund's own figure, not the firm-wide "AUM as of ..." footnote; usd() applies any M/B suffix.
    aumUsd: (() => {
      const i = t.search(/ASSETS UNDER MANAGEMENT \(NON-GAAP\)|GAAP AUM/i);
      return i < 0 ? null : usd(t.slice(i, i + 160).match(/\$\s*[\d,]+(?:\.\d+)?\s*[KMB]?\b/i)?.[0]);
    })(),
    source: url,
  };
}

const ADAPTERS = { XRP: bitwise, XRPZ: franklin, XRPC: canary, TOXR: shares21, GXRP: grayscale };

// ---------- sanity: figures must reconcile before they replace good data ----------
function reconciles(r, xrpPrice) {
  if (!r || !r.date || r.sharesOut == null || r.nav == null) return "missing shares or NAV";
  if (r.aumUsd != null && r.sharesOut * r.nav > 0) {
    const gap = Math.abs(r.aumUsd - r.sharesOut * r.nav) / r.aumUsd;
    if (gap > 0.03) return `assets ${r.aumUsd} vs shares×NAV ${Math.round(r.sharesOut * r.nav)} (${(gap * 100).toFixed(1)}%)`;
  }
  if (r.xrpHeld != null && xrpPrice && r.aumUsd) {
    const gap = Math.abs(r.aumUsd - r.xrpHeld * xrpPrice) / r.aumUsd;
    if (gap > 0.08) return `assets vs XRP held × price off by ${(gap * 100).toFixed(1)}%`;
  }
  return null;
}

function upsertFlow(data, ticker, date, flowUsd, source, method) {
  data.flows ??= {};
  const rows = (data.flows[ticker] ??= []);
  if (rows.some((r) => r.date === date)) return false; // reconciled rows are never overwritten
  rows.push({ date, flowUsd: Math.round(flowUsd), source, method });
  rows.sort((a, b) => a.date.localeCompare(b.date));
  return true;
}

// ---------- main ----------
const data = JSON.parse(readFileSync(FILE, "utf8"));
data.snapshots ??= {};
const results = {};
await Promise.all(
  Object.entries(ADAPTERS).map(async ([t, fn]) => {
    try {
      results[t] = await fn();
      log(t, "read", results[t].date, results[t].sharesOut, results[t].nav);
    } catch (e) {
      results[t] = null;
      log(t, "FAILED:", e.message);
    }
  }),
);

// XRP price: 21Shares' constituent price, else implied by a fund that reports both.
// Median across funds, so one misread fund cannot set the price it is then checked against.
const impliedAll = Object.values(results).filter((r) => r?.aumUsd && r?.xrpHeld).map((r) => r.aumUsd / r.xrpHeld).sort((a, b) => a - b);
const implied = impliedAll.length ? impliedAll[Math.floor((impliedAll.length - 1) / 2)] : NaN;
const xrpPrice = results.TOXR?.xrpPrice ?? (Number.isFinite(implied) ? implied : null) ?? data.xrpPrice;
if (xrpPrice && xrpPrice !== data.xrpPrice) {
  data.xrpPrice = +xrpPrice.toFixed(4);
  data.priceSource = results.TOXR?.xrpPrice ? "21Shares TOXR constituent price" : "implied by issuer holdings (assets / XRP held)";
}

let anyOk = false;
const newDates = new Set();
let cumDelta = 0; // change to the cumulative net inflow from rows added or corrected this run
for (const e of data.etfs) {
  const r = results[e.ticker];
  const problem = r ? reconciles(r, data.xrpPrice) : "source unavailable";
  if (problem) {
    e.stale = true;
    log(e.ticker, "kept last good values:", problem);
    continue;
  }
  anyOk = true;
  const prev = data.snapshots[e.ticker]?.at(-1);
  // Holdings and price figures.
  Object.assign(e, {
    sharesOut: r.sharesOut,
    nav: r.nav,
    aumUsd: r.aumUsd ?? Math.round(r.sharesOut * r.nav),
    xrpHeld: r.xrpHeld ?? null, // never carry an old figure into a fresh reading
    asOf: r.date,
    verified: true,
    stale: false,
    source: r.source,
  });
  delete e.aumRange;
  // Snapshot (one per date).
  const snaps = (data.snapshots[e.ticker] ??= []);
  if (!snaps.some((s) => s.date === r.date)) snaps.push({ date: r.date, sharesOut: r.sharesOut, nav: r.nav, xrpHeld: e.xrpHeld, aumUsd: e.aumUsd });
  snaps.sort((a, b) => a.date.localeCompare(b.date));
  if (snaps.length > 400) snaps.splice(0, snaps.length - 400);

  // Flows.
  if (r.history?.length) {
    // Full issuer history: refresh it, and add any new days to the flow series.
    data.history[e.ticker] = r.history.map((row, i, a) => ({
      ...row,
      flowUsd: i === 0 ? Math.round(row.sharesOut * row.nav) : Math.round((row.sharesOut - a[i - 1].sharesOut) * row.nav),
    }));
    // The issuer's own history is the record for every day it covers: it
    // replaces earlier rows for those days (snapshot deltas, press reports).
    // Only days inside the stored flow series: older days are already in the
    // cumulative figure, which was seeded rather than summed.
    data.flows ??= {};
    const from = data.flows[e.ticker]?.[0]?.date ?? "";
    const rows = data.history[e.ticker].filter((row) => row.date >= from);
    const covered = new Set(rows.map((row) => row.date));
    const known = new Map((data.flows[e.ticker] ?? []).map((row) => [row.date, row.flowUsd]));
    data.flows[e.ticker] = (data.flows[e.ticker] ?? []).filter((row) => !covered.has(row.date));
    for (const row of rows) {
      upsertFlow(data, e.ticker, row.date, row.flowUsd, r.source, "issuer_delta");
      const delta = Math.round(row.flowUsd) - (known.get(row.date) ?? 0);
      if (delta !== 0 || !known.has(row.date)) {
        newDates.add(row.date);
        cumDelta += delta;
      }
    }
  } else if (prev && prev.date < r.date) {
    const flow =
      e.ticker === "XRPZ" && prev.xrpHeld && e.xrpHeld
        ? (e.xrpHeld - prev.xrpHeld) * data.xrpPrice // Franklin: shares lag, XRP held does not
        : (r.sharesOut - prev.sharesOut) * r.nav;
    if (upsertFlow(data, e.ticker, r.date, flow, r.source, e.ticker === "XRPZ" ? "issuer_delta_xrp" : "issuer_delta")) {
      newDates.add(r.date);
      cumDelta += Math.round(flow);
    }
  }
}

if (!anyOk) {
  log("No source could be read; data left unchanged.");
  process.exit(1);
}

// Totals for the latest day every fresh fund has reached.
const latest = data.etfs.filter((e) => !e.stale).map((e) => e.asOf).sort().at(-1);
if (latest) {
  data.asOf = latest;
  // Funds with no figure for the day are left out, not counted as $0.
  const perEtf = Object.fromEntries(
    data.etfs.flatMap((e) => {
      const v = data.flows?.[e.ticker]?.find((r) => r.date === latest)?.flowUsd;
      return v == null ? [] : [[e.ticker, v]];
    }),
  );
  const day = Object.values(perEtf).reduce((a, v) => a + v, 0);
  const prevCum = data.reported?.cumulativeNetInflowUsd ?? 0;
  const added = cumDelta;
  data.reported = {
    source: "Harvest calculation from issuer data",
    date: latest,
    dailyNetFlowUsd: day,
    totalNetAssetsUsd: data.etfs.reduce((s, e) => s + (e.aumUsd ?? 0), 0),
    cumulativeNetInflowUsd: prevCum + added,
    // The cumulative figure is a seed (a third-party total) moved by the flows added since.
    cumulativeBasis: data.reported?.cumulativeBasis ?? null,
    fundsCovered: Object.keys(perEtf),
    perEtf,
  };
}
if (existsSync(RICH)) {
  const m = readFileSync(RICH, "utf8").match(/"totalSupplyXrp":\s*([0-9.e+]+)/);
  if (m) data.totalSupplyXrp = Number(m[1]);
}
// Touch updatedAt only when the figures changed, so a run with nothing new
// leaves the file as it was: no commit, no rebuild.
const strip_ = (o) => JSON.stringify({ ...o, updatedAt: undefined });
const before = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
const changed = strip_(before) !== strip_(data);
data.updatedAt = changed ? new Date().toISOString() : before.updatedAt;

const stale = data.etfs.filter((e) => e.stale).map((e) => e.ticker);
log(`as of ${data.asOf}; new flow days: ${[...newDates].sort().join(", ") || "none"}; stale: ${stale.join(", ") || "none"}`);
if (DRY) log("dry run: not writing", FILE);
else if (changed) writeFileSync(FILE, JSON.stringify(data, null, 1) + "\n");
else log("no change; file left as is");
