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
  /** The issuer's figures could not be read on the latest run: these are its last published ones. */
  stale?: boolean;
  note?: string;
  source: string;
};
export type HistRow = { date: string; aumUsd: number; sharesOut: number; nav: number; flowUsd: number | null };
export type FlowRow = { date: string; flowUsd: number; source: string; method: string };
export type XrpEtfData = {
  /** Per-fund daily net flows (USD) for every fund, each with its source. */
  flows?: Record<string, FlowRow[]>;
  asOf: string;
  xrpPrice: number;
  priceSource: string;
  totalSupplyXrp: number | null;
  etfs: XrpEtf[];
  other: { ticker: string; name: string; issuer: string; venue: string; aumUsd: number | null; feePct: number | null; note: string; source: string; asOf?: string }[];
  reported: {
    source: string;
    date: string;
    dailyNetFlowUsd: number;
    totalNetAssetsUsd: number;
    cumulativeNetInflowUsd: number;
    /** The cumulative figure is a third-party seed moved by the flows added since. */
    cumulativeBasis?: { seedUsd: number; seedDate: string; seedSource: string; since: string } | null;
    /** Funds with a figure for `date`; the others had not published. */
    fundsCovered?: string[];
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
/** Funds whose latest figures are older than the page's date (source down or not yet published). */
export const behindFunds = (d: XrpEtfData): XrpEtf[] => d.etfs.filter((e) => e.stale || e.asOf < d.asOf);

/** "as of December 14, 2026 (latest published: TOXR December 8, 2026, ...)": every fund's date, said once. */
export const asOfPhrase = (d: XrpEtfData, day: (iso: string) => string): string => {
  const late = behindFunds(d);
  return `as of ${day(d.asOf)}${late.length ? ` (latest published: ${late.map((e) => `${e.ticker} ${day(e.asOf)}`).join(", ")})` : ""}`;
};

/** How the cumulative net inflow was built, in one clause. */
export const cumulativeSource = (d: XrpEtfData, day: (iso: string) => string): string => {
  const b = d.reported?.cumulativeBasis;
  return b ? `${b.seedSource.replace(/\s*\(.*\)$/, "")} total through ${day(b.seedDate)}, plus issuer-reported flows since` : d.reported?.source ?? "";
};

export type FlowWindow = {
  days: 1 | 7 | 30;
  start: string;
  end: string;
  /** Sum of every fund's published daily flows inside the window. */
  totalUsd: number;
  perFund: Record<string, number>;
  /** Funds whose flow data stops before the window's end. */
  endsEarly: { ticker: string; through: string }[];
  /** Funds whose flow data starts after the window's start. */
  startsLate: { ticker: string; from: string }[];
};

/**
 * Net flows over the last 1, 7 and 30 days to the latest flow date: one bad or
 * empty day never stands alone. Each fund contributes the days it has published
 * (issuer history, then the per-fund daily series, which wins where both exist);
 * where a fund's data ends early or starts late inside a window, the window says so.
 */
export function flowWindows(d: XrpEtfData): FlowWindow[] {
  const end = d.reported?.date ?? d.asOf;
  const sub = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
  const series = Object.fromEntries(
    d.etfs.map((e) => {
      const m = new Map<string, number>();
      for (const r of d.history[e.ticker] ?? []) if (r.flowUsd != null) m.set(r.date, r.flowUsd);
      for (const r of d.flows?.[e.ticker] ?? []) m.set(r.date, r.flowUsd);
      return [e.ticker, [...m].filter(([date]) => date <= end).sort((a, b) => a[0].localeCompare(b[0]))];
    }),
  ) as Record<string, [string, number][]>;
  return ([1, 7, 30] as const).map((days) => {
    const start = sub(end, days - 1);
    const perFund: Record<string, number> = {};
    const endsEarly: FlowWindow["endsEarly"] = [];
    const startsLate: FlowWindow["startsLate"] = [];
    for (const e of d.etfs) {
      const rows = series[e.ticker];
      const inside = rows.filter(([date]) => date >= start);
      if (inside.length) perFund[e.ticker] = inside.reduce((s, [, v]) => s + v, 0);
      const last = rows.at(-1)?.[0];
      const first = rows[0]?.[0];
      if (last && last < end) endsEarly.push({ ticker: e.ticker, through: last });
      // A gap of more than 3 days at the start (a weekend is fine) counts as starting late.
      if (first && first > start && Date.parse(first) - Date.parse(start) > 3 * 864e5) startsLate.push({ ticker: e.ticker, from: first });
    }
    return { days, start, end, totalUsd: Object.values(perFund).reduce((a, v) => a + v, 0), perFund, endsEarly, startsLate };
  });
}

/** One clause on what a window covers, or "" when every fund covers all of it. */
export const windowCoverage = (w: FlowWindow, day: (iso: string) => string): string => {
  const parts: string[] = [];
  const group = <T,>(xs: T[], key: (x: T) => string, tick: (x: T) => string) => {
    const by = new Map<string, string[]>();
    for (const x of xs) by.set(key(x), [...(by.get(key(x)) ?? []), tick(x)]);
    return [...by].map(([k, ts]) => [ts.join(", "), k] as const);
  };
  for (const [ts, k] of group(w.endsEarly, (x) => x.through, (x) => x.ticker)) parts.push(`${ts} through ${day(k)}`);
  for (const [ts, k] of group(w.startsLate, (x) => x.from, (x) => x.ticker)) parts.push(`${ts} from ${day(k)}`);
  return parts.length ? `flow data for ${parts.join("; ")}` : "";
};

/** Which funds the latest daily flow covers: a fund that has not published for that day is left out, never counted as $0. */
export const flowScope = (d: XrpEtfData): string => {
  const n = Object.keys(d.reported?.perEtf ?? {}).length;
  const all = d.etfs.length;
  return n >= all ? `the ${all} US spot XRP ETFs` : `the ${n} of ${all} US spot XRP ETFs that have published for that day`;
};

/** One sentence on the latest daily net flow, worded for inflow, outflow or none. */
export const flowSentence = (d: XrpEtfData, money: (x: number) => string, day: (iso: string) => string): string | null => {
  const r = d.reported;
  if (!r) return null;
  const v = r.dailyNetFlowUsd;
  if (v === 0) return `On ${day(r.date)}, ${flowScope(d)} had no net flow: no shares were created or redeemed.`;
  return `On ${day(r.date)}, ${flowScope(d)} had net ${v < 0 ? "outflows" : "inflows"} of ${money(Math.abs(v))}.`;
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
      "Holdings, shares outstanding and NAV are each issuer's own published figures, read every US trading day.",
      "A day's net flow is the change in shares outstanding times NAV; positive = shares created, negative = redeemed.",
      "Flow methods (per row): issuer_delta = issuer's share count; issuer_delta_xrp = change in XRP held times price (Franklin); sosovalue_report, third_party_report, sosovalue_weekly_residual = per-fund figures from press reports, used before issuer data was read daily.",
      "A fund marked stale could not be read on the latest run; its figures are the last ones it published (see its asOf). Totals add each fund's latest figure.",
      "The cumulative net inflow is SoSoValue's total on the seed date plus the issuer-reported flows added since (see cumulativeBasis).",
      "Share of supply uses the total XRP supply on the ledger.",
    ],
    totals: {
      funds: d.etfs.length,
      aumUsd: s.totalAum,
      xrpHeld: s.totalXrp,
      shareOfXrpSupplyPct: s.supplyPct,
      latestDailyNetFlowUsd: d.reported?.dailyNetFlowUsd ?? null,
      latestDailyNetFlowDate: d.reported?.date ?? null,
      latestDailyNetFlowFunds: d.reported?.fundsCovered ?? null,
      cumulativeNetInflowUsd: d.reported?.cumulativeNetInflowUsd ?? null,
      cumulativeBasis: d.reported?.cumulativeBasis ?? null,
      fundsBehind: behindFunds(d).map((e) => ({ ticker: e.ticker, asOf: e.asOf })),
      netFlowWindows: flowWindows(d),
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
      stale: !!e.stale,
      estimated: !e.verified,
      note: e.note ?? null,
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
  // A fund with no figure for a day is "n/a", never $0.
  const flowOn = (t: string, date: string) => d.flows?.[t]?.find((r) => r.date === date)?.flowUsd ?? null;
  const first = [...d.etfs].sort((a, b) => a.launch.localeCompare(b.launch))[0];
  const lines: string[] = [
    "---",
    `title: "XRP ETF Tracker Today: Flows, Holdings & AUM"`,
    `url: ${url}`,
    `updated: ${d.asOf}`,
    "publisher: Harvest Finance",
    "license: CC BY 4.0",
    "---",
    "",
    `# XRP ETF Tracker Today: flows, holdings & AUM`,
    "",
    `US spot XRP ETFs hold ${xrpAmt(s.totalXrp)} XRP worth ${money(s.totalAum)}${s.supplyPct != null ? ` (${s.supplyPct.toFixed(2)}% of all XRP)` : ""}, ${asOfPhrase(d, dayLong)}. ${s.top.name} (${s.top.ticker}) is the largest. This page tracks all ${d.etfs.length} (${tickers.join(", ")}) from each issuer's own holdings data, updated every US trading day.`,
    "",
    "## Key takeaways",
    "",
    ...(rep
      ? (() => {
          const [w1, w7, w30] = flowWindows(d);
          const cov = windowCoverage(w30, dayLong);
          return [
            `- **${signedMoney(w7.totalUsd)}** net ${w7.totalUsd < 0 ? "outflow" : "inflow"} over the 7 days to ${dayLong(w7.end)}; ${signedMoney(w30.totalUsd)} over 30 days and ${w1.totalUsd === 0 ? "$0" : signedMoney(w1.totalUsd)} on ${dayLong(w1.end)}${(rep.fundsCovered?.length ?? d.etfs.length) < d.etfs.length ? ` (${rep.fundsCovered?.length} of ${d.etfs.length} funds reported that day)` : ""}.${cov ? ` Sums of each fund's published daily flows (${cov}).` : ""}`,
          ];
        })()
      : []),
    `- **${xrpAmt(s.totalXrp)} XRP** is held by the ${d.etfs.length} US spot XRP ETFs, worth ${money(s.totalAum)} ${asOfPhrase(d, dayLong)}${s.supplyPct != null ? `: ${s.supplyPct.toFixed(2)}% of all XRP in existence` : ""}.`,
    `- **${((s.top.aumUsd ?? 0) / s.totalAum * 100).toFixed(0)}%** of all XRP ETF assets sit in ${s.top.name} (ticker ${s.top.ticker}), the largest XRP ETF.`,
    ...(rep ? [`- **About ${money(Math.round(rep.cumulativeNetInflowUsd / 1e7) * 1e7)}** in net inflows since the first fund launched on ${dayLong(first.launch)} (${cumulativeSource(d, dayLong)}).`] : []),
    "",
    "## How much XRP do XRP ETFs hold?",
    "",
    "| ETF | Issuer | Assets | XRP held | Share | NAV | Fee | As of |",
    "|---|---|---:|---:|---:|---:|---:|---|",
    ...s.byAum.map(
      (e) =>
        `| ${e.ticker} | ${e.issuer} | ${e.aumUsd != null ? money(e.aumUsd) : "n/a"} | ${e.xrpHeld != null ? `${xrpAmt(e.xrpHeld)}${e.verified ? "" : " (est.)"}` : "n/a"} | ${(((e.aumUsd ?? 0) / s.totalAum) * 100).toFixed(1)}% | ${e.nav != null ? `$${e.nav.toFixed(2)}` : "n/a"} | ${e.feePct.toFixed(2)}% | ${e.asOf}${e.stale ? " (latest published)" : ""} |`,
    ),
    `| **Total** | | **${money(s.totalAum)}** | **${xrpAmt(s.totalXrp)}** | 100% | | | |`,
    "",
    "## What are the latest XRP ETF flows?",
    "",
    ...(rep ? [`${flowSentence(d, money, dayLong)} Daily net flow per fund (USD):`, ""] : []),
    `| Date | ${tickers.join(" | ")} | Total |`,
    `|---|${tickers.map(() => "---:").join("|")}|---:|`,
    ...dates.map((date) => {
      const vals = tickers.map((t) => flowOn(t, date));
      const known = vals.filter((v): v is number => v != null);
      const total = known.reduce((a, v) => a + v, 0);
      return `| ${date} | ${vals.map((v) => (v == null ? "n/a" : v === 0 ? "$0" : signedMoney(v))).join(" | ")} | ${total === 0 ? "$0" : signedMoney(total)}${known.length < vals.length ? ` (${known.length} of ${vals.length} funds)` : ""} |`;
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
    ...d.other.map((o) => `- **${o.ticker}** (${o.name}, ${o.venue})${o.aumUsd != null ? `: ${money(o.aumUsd)} in assets${o.asOf ? ` as of ${dayLong(o.asOf)}` : ""}` : ""}. ${o.note}`),
    "",
    "## Method and sources",
    "",
    `Each issuer publishes its fund's holdings every trading day; XRP held, shares outstanding and NAV are read from each issuer. A day's net flow is the change in shares outstanding times NAV (Franklin: change in XRP held times price). Flows before daily issuer reads began come from per-fund figures in press reports (sources per row in the JSON). The daily total adds the funds that published that day. The cumulative net inflow is the ${cumulativeSource(d, dayLong)}.${behindFunds(d).length ? ` ${behindFunds(d).map((e) => e.ticker).join(" and ")}: the issuer's site refuses automated reads, so these are its latest published figures.` : ""} Share of supply uses the total XRP supply on the ledger.`,
    "",
    ...s.byAum.map((e) => `- ${e.ticker}: ${e.source}`),
    "",
    `Data: ${url}.json · Page: ${url}`,
    "",
  ];
  return lines.join("\n");
}
