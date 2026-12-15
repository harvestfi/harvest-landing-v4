// XRP ETF Tracker data: data/xrp-etf.json, built from each issuer's own holdings
// data (seoairesearch/xrp-etf-tracker/build-site.mjs). Grayscale's site blocks
// automated reads, so GXRP carries a third-party estimate flagged as such.
import fs from "node:fs";
import path from "node:path";

export type XrpEtf = {
  ticker: string;
  name: string;
  issuer: string;
  exchange: string;
  launch: string;
  feePct: number;
  feeNote: string | null;
  custodian: string;
  xrpHeld: number | null;
  aumUsd: number | null;
  aumRange: [number, number] | null;
  sharesOut: number | null;
  nav: number | null;
  asOf: string;
  verified: boolean;
  source: string;
};
export type HistRow = { date: string; aumUsd: number; sharesOut: number; nav: number; flowUsd: number };
export type FlowRow = { date: string; flowUsd: number; source: string; method: string };
export type XrpEtfData = {
  /** Per-fund daily net flows (USD) for every fund, each with its source. */
  flows?: Record<string, FlowRow[]>;
  asOf: string;
  xrpPrice: number;
  priceSource: string;
  totalSupplyXrp: number | null;
  etfs: XrpEtf[];
  other: { ticker: string; name: string; issuer: string; venue: string; aumUsd: number | null; feePct: number | null; note: string; source: string }[];
  reported: {
    source: string;
    date: string;
    dailyNetFlowUsd: number;
    totalNetAssetsUsd: number;
    cumulativeNetInflowUsd: number;
    perEtf: Record<string, number>;
  } | null;
  history: Record<string, HistRow[]>;
};

export function loadXrpEtf(): XrpEtfData {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "xrp-etf.json"), "utf8"));
}

export const usdShort = (x: number) => {
  const a = Math.abs(x);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `$${Math.round(a / 1e3)}K` : `$${Math.round(a)}`;
  return x < 0 ? `-${s}` : s;
};
/** Which funds the latest daily flow covers: a fund that has not published for that day is left out, never counted as $0. */
export const flowScope = (d: XrpEtfData): string => {
  const n = Object.keys(d.reported?.perEtf ?? {}).length;
  const all = d.etfs.length;
  return n >= all ? `the ${all} US spot XRP ETFs` : `the ${n} of ${all} US spot XRP ETFs that have published that day`;
};

/** One sentence on the latest daily net flow, worded for inflow, outflow or none. */
export const flowSentence = (d: XrpEtfData, money: (x: number) => string, day: (iso: string) => string): string | null => {
  const r = d.reported;
  if (!r) return null;
  const v = r.dailyNetFlowUsd;
  if (v === 0) return `On ${day(r.date)} ${flowScope(d)} had no net flow: no shares were created or redeemed.`;
  return `On ${day(r.date)} ${flowScope(d)} had net ${v < 0 ? "outflows" : "inflows"} of ${money(Math.abs(v))}.`;
};

export const flowStr = (x: number) => (x === 0 ? "$0" : `${x > 0 ? "+" : ""}${usdShort(x)}`);
export const xrpShort = (x: number) =>
  x >= 1e9 ? `${(x / 1e9).toFixed(2)}B` : x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : `${Math.round(x / 1e3)}K`;

// ---------- Machine-readable editions (served at /xrp-etf-tracker.json and .md) ----------

export const XRP_ETF_PATH = "/xrp-etf-tracker";

const dayLong = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Headline figures used by the page, the share image and the machine editions. */
export function xrpEtfSummary(d: XrpEtfData = loadXrpEtf()) {
  const aum = (e: XrpEtf) => e.aumUsd ?? 0;
  const byAum = [...d.etfs].sort((a, b) => aum(b) - aum(a));
  const totalAum = d.etfs.reduce((s, e) => s + aum(e), 0);
  const totalXrp = d.etfs.reduce((s, e) => s + (e.xrpHeld ?? 0), 0);
  const supplyPct = d.totalSupplyXrp ? (totalXrp / d.totalSupplyXrp) * 100 : null;
  return { byAum, totalAum, totalXrp, supplyPct, top: byAum[0] };
}

/** The dataset behind the page: holdings per fund, daily flows with sources, totals. */
export function xrpEtfJson(siteUrl: string) {
  const d = loadXrpEtf();
  const s = xrpEtfSummary(d);
  return {
    name: "US spot XRP ETF holdings and flows",
    url: `${siteUrl}${XRP_ETF_PATH}`,
    publisher: "Harvest Finance",
    license: "https://creativecommons.org/licenses/by/4.0/",
    asOf: d.asOf,
    notes: [
      "Holdings, shares outstanding and NAV are each issuer's own published figures.",
      "A day's net flow is the change in shares outstanding times NAV; positive = shares created, negative = redeemed.",
      "For funds that publish no daily history, daily flows are the per-fund figures as published by trackers, checked against issuer holdings.",
      "Share of supply uses the total XRP supply on the ledger.",
    ],
    totals: {
      funds: d.etfs.length,
      aumUsd: s.totalAum,
      xrpHeld: s.totalXrp,
      shareOfXrpSupplyPct: s.supplyPct,
      latestDailyNetFlowUsd: d.reported?.dailyNetFlowUsd ?? null,
      latestDailyNetFlowDate: d.reported?.date ?? null,
      cumulativeNetInflowUsd: d.reported?.cumulativeNetInflowUsd ?? null,
    },
    xrpPriceUsd: d.xrpPrice,
    totalXrpSupply: d.totalSupplyXrp,
    funds: s.byAum.map((e) => ({
      ticker: e.ticker,
      name: e.name,
      issuer: e.issuer,
      exchange: e.exchange,
      launched: e.launch,
      feePct: e.feePct,
      custodian: e.custodian,
      aumUsd: e.aumUsd,
      xrpHeld: e.xrpHeld,
      sharesOutstanding: e.sharesOut,
      navUsd: e.nav,
      shareOfEtfAssetsPct: s.totalAum ? ((e.aumUsd ?? 0) / s.totalAum) * 100 : null,
      asOf: e.asOf,
      source: e.source,
    })),
    dailyFlowsUsd: d.flows ?? {},
    issuerHistory: d.history,
    otherXrpFunds: d.other,
  };
}

const money = (x: number) => {
  const a = Math.abs(x);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `$${Math.round(a / 1e3)}K` : `$${Math.round(a)}`;
  return x < 0 ? `-${s}` : s;
};
const signedMoney = (x: number) => (x > 0 ? `+${money(x)}` : money(x));
const xrpAmt = (x: number) => (x >= 1e9 ? `${(x / 1e9).toFixed(2)}B` : `${(x / 1e6).toFixed(1)}M`);

/** The page as Markdown: same figures, same order, for agents and AI answers. */
export function xrpEtfMarkdown(siteUrl: string) {
  const d = loadXrpEtf();
  const s = xrpEtfSummary(d);
  const url = `${siteUrl}${XRP_ETF_PATH}`;
  const rep = d.reported;
  const tickers = s.byAum.map((e) => e.ticker);
  const dates = [...new Set(Object.values(d.flows ?? {}).flatMap((rows) => rows.map((r) => r.date)))].sort().reverse().slice(0, 10);
  const flowOn = (t: string, date: string) => d.flows?.[t]?.find((r) => r.date === date)?.flowUsd ?? 0;
  const lines: string[] = [
    "---",
    `title: "XRP ETF Tracker Today: Flows, Holdings and AUM, ${dayLong(d.asOf)}"`,
    `url: ${url}`,
    `updated: ${d.asOf}`,
    "publisher: Harvest Finance",
    "license: CC BY 4.0",
    "---",
    "",
    `# XRP ETF Tracker Today: flows, holdings and AUM, ${dayLong(d.asOf)}`,
    "",
    `This page tracks all ${d.etfs.length} US spot XRP ETFs (${tickers.join(", ")}): how much XRP each holds, its assets and fee, and the money moving in and out, from each issuer's own data. Updated every US trading day.`,
    "",
    "## Key takeaways",
    "",
    ...(rep
      ? [`- **${rep.dailyNetFlowUsd === 0 ? "$0" : money(Math.abs(rep.dailyNetFlowUsd))} (24h)** is the net ${rep.dailyNetFlowUsd < 0 ? "outflow from" : rep.dailyNetFlowUsd > 0 ? "inflow into" : "flow across"} ${flowScope(d)} on ${dayLong(rep.date)}.`]
      : []),
    `- **${xrpAmt(s.totalXrp)} XRP** is held by the ${d.etfs.length} US spot XRP ETFs, worth ${money(s.totalAum)} on ${dayLong(d.asOf)}${s.supplyPct != null ? `: ${s.supplyPct.toFixed(2)}% of all XRP in existence` : ""}.`,
    `- **${((s.top.aumUsd ?? 0) / s.totalAum * 100).toFixed(0)}%** of all XRP ETF assets sit in ${s.top.name} (ticker ${s.top.ticker}), the largest XRP ETF.`,
    ...(rep ? [`- **${signedMoney(rep.cumulativeNetInflowUsd)}** in net inflows since the first fund launched on November 13, 2025.`] : []),
    "",
    "## How much XRP do XRP ETFs hold?",
    "",
    "| ETF | Issuer | Assets | XRP held | Share | NAV | Fee |",
    "|---|---|---:|---:|---:|---:|---:|",
    ...s.byAum.map(
      (e) =>
        `| ${e.ticker} | ${e.issuer} | ${e.aumUsd != null ? money(e.aumUsd) : "n/a"} | ${e.xrpHeld != null ? xrpAmt(e.xrpHeld) : "n/a"} | ${(((e.aumUsd ?? 0) / s.totalAum) * 100).toFixed(1)}% | ${e.nav != null ? `$${e.nav.toFixed(2)}` : "n/a"} | ${e.feePct.toFixed(2)}% |`,
    ),
    `| **Total** | | **${money(s.totalAum)}** | **${xrpAmt(s.totalXrp)}** | 100% | | |`,
    "",
    "## What are the latest XRP ETF flows?",
    "",
    ...(rep ? [`${flowSentence(d, money, dayLong)} Daily net flow per fund (USD):`, ""] : []),
    `| Date | ${tickers.join(" | ")} | Total |`,
    `|---|${tickers.map(() => "---:").join("|")}|---:|`,
    ...dates.map((date) => {
      const vals = tickers.map((t) => flowOn(t, date));
      return `| ${date} | ${vals.map((v) => (v === 0 ? "$0" : signedMoney(v))).join(" | ")} | ${signedMoney(vals.reduce((a, v) => a + v, 0))} |`;
    }),
    "",
    "## What XRP ETFs are there?",
    "",
    ...[...d.etfs]
      .sort((a, b) => a.launch.localeCompare(b.launch))
      .flatMap((e, i) => [
        `### ${e.name} (${e.ticker})`,
        "",
        `- #${i + 1} to launch, on ${dayLong(e.launch)}, ${e.exchange}; issued by ${e.issuer}.`,
        `- Assets ${e.aumUsd != null ? money(e.aumUsd) : "n/a"}, ${e.xrpHeld != null ? `${xrpAmt(e.xrpHeld)} XRP` : "XRP held n/a"} (as of ${dayLong(e.asOf)}).`,
        `- Fee ${e.feePct.toFixed(2)}% a year. Custody: ${e.custodian}.`,
        "",
      ]),
    "## Which XRP funds are not spot ETFs?",
    "",
    ...d.other.map((o) => `- **${o.ticker}** (${o.name}, ${o.venue})${o.aumUsd != null ? `: ${money(o.aumUsd)} in assets` : ""}.`),
    "",
    "## Method and sources",
    "",
    "Each issuer publishes its fund's holdings every trading day; XRP held, shares outstanding and NAV are read from each issuer. A day's net flow is the change in shares outstanding times NAV. Total daily and cumulative flows as reported by SoSoValue. Share of supply uses the total XRP supply on the ledger.",
    "",
    ...s.byAum.map((e) => `- ${e.ticker}: ${e.source}`),
    "",
    `Data: ${url}.json · Page: ${url}`,
    "",
  ];
  return lines.join("\n");
}
