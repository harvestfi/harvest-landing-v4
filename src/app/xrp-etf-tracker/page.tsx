// XRP ETF Tracker (preview). Holdings, AUM, fees and flows of the US spot XRP
// ETFs, from each issuer's own data. Layout: full-width hero, then a content
// column (key takeaways first, then the tables) with a sticky side rail.
import type { Metadata } from "next";
import Link from "next/link";
import fs from "node:fs";
import path from "node:path";
import { SITE_NAME, SITE_URL } from "@/lib/constants";
import { AssetIcon } from "@/components/token-icons";
import { EtfFlowChart } from "@/components/etf-flow-chart";
import { SortableTables } from "@/components/sortable-tables";
import { AssetsChartTools } from "@/components/assets-chart-tools";
import { loadXrpEtf, usdShort, flowStr, flowSentence, xrpShort, behindFunds, asOfPhrase, cumulativeSource, flowWindows, windowCoverage, type XrpEtf } from "@/lib/xrp-etf";
import "../_styles/asset-ld.css";
import "../_styles/xrp-etf.css";

const URL = `${SITE_URL}/xrp-etf-tracker`;
// No date in the title or description: "Today" carries freshness, the data's
// own dates are on the page.
const TITLE = "XRP ETF Tracker Today: Flows, Holdings & AUM";
const DESCRIPTION =
  "XRP ETF flows, holdings and AUM for every US spot XRP ETF (XRP, XRPZ, XRPC, TOXR, GXRP): daily net flows, XRP held, assets and fees, from issuer data.";

export function generateMetadata(): Metadata {
  const asOf = loadXrpEtf().asOf;
  return {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: {
    canonical: URL,
    // The same tracker for machines: Markdown text and the full dataset.
    types: { "text/markdown": `${URL}.md`, "application/json": `${URL}.json` },
  },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL, siteName: SITE_NAME, type: "website" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  other: { "article:modified_time": asOf },
  };
}

const dayLong = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const dayShort = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
// Issuer badges: initials in a circle, drawn here (no downloaded artwork).
// Swap in official logo files from each issuer's press kit when available.
// Column colours in each issuer's brand (approximate), used by the hero columns.
const BRAND: Record<string, { bg: string; fg: string }> = {
  // Bitwise's light variant: its black would merge with the dark hero.
  Bitwise: { bg: "#ffffff", fg: "#0e0e10" },
  "Franklin Templeton": { bg: "#0b2d5c", fg: "#ffffff" },
  "Canary Capital": { bg: "#f4c430", fg: "#1a1917" },
  "21Shares": { bg: "#ED6C67", fg: "#1a1917" },
  Grayscale: { bg: "#5b5e67", fg: "#ffffff" },
};
const ISSUER: Record<string, { mark: string; bg: string; fg: string }> = {
  Bitwise: { mark: "B", bg: "#111114", fg: "#ffffff" },
  "Franklin Templeton": { mark: "FT", bg: "#0b2d5c", fg: "#ffffff" },
  "Canary Capital": { mark: "C", bg: "#f6c445", fg: "#1a1917" },
  "21Shares": { mark: "21", bg: "#ED6C67", fg: "#ffffff" },
  Grayscale: { mark: "G", bg: "#6b6e76", fg: "#ffffff" },
};
// Official logo files, if someone has added them: src/assets/issuers/<slug>.png.
// Read at build time and inlined, so nothing is fetched from outside.
const LOGO_SLUG: Record<string, string> = {
  Bitwise: "bitwise",
  "Franklin Templeton": "franklin",
  "Canary Capital": "canary",
  "21Shares": "21shares",
  Grayscale: "grayscale",
};
function logoData(issuer: string): string | null {
  const slug = LOGO_SLUG[issuer];
  if (!slug) return null;
  for (const ext of ["png", "jpg", "webp"]) {
    const f = path.join(process.cwd(), "src", "assets", "issuers", `${slug}.${ext}`);
    if (fs.existsSync(f)) return `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${fs.readFileSync(f).toString("base64")}`;
  }
  return null;
}
function IssuerBadge({ issuer, size = 26 }: { issuer: string; size?: number }) {
  const logo = logoData(issuer);
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <span className="xe-badge xe-badge-frame" style={{ width: size, height: size }} aria-hidden="true">
        <img className="xe-badge-img" data-issuer={LOGO_SLUG[issuer]} src={logo} alt="" width={size} height={size} />
      </span>;
  }
  const b = ISSUER[issuer] ?? { mark: issuer.slice(0, 1), bg: "#6b6b66", fg: "#fff" };
  return (
    <span
      className="xe-badge"
      aria-hidden="true"
      style={{ width: size, height: size, background: b.bg, color: b.fg, fontSize: size * (b.mark.length > 1 ? 0.38 : 0.46) }}
    >
      {b.mark}
    </span>
  );
}

// What each fund is and how it came about. Facts from the issuers' pages and
// filings (seoairesearch/xrp-etf-tracker/research.md); figures come from data.
const PROFILE: Record<string, { story: string; structure: string; benchmark: string; custody: string; fee: string; extra?: string }> = {
  XRPC: {
    story: "The first spot XRP ETF in the US. Canary Capital seeded it with $5.25M (210,000 shares at $25) on November 12, 2025, and it began trading on Nasdaq the next day.",
    structure: "1933 Act grantor trust that holds XRP directly; creations and redemptions in kind or in cash.",
    benchmark: "CoinDesk XRP 60-minute New York rate.",
    custody: "BitGo Bank & Trust and Gemini Trust hold the XRP; U.S. Bank holds the cash.",
    fee: "0.50% a year, with no launch waiver.",
  },
  XRP: {
    story: "Bitwise's fund launched on NYSE Arca on November 20, 2025 (inception November 19) under the ticker XRP, the same letters as the token, so searches for the fund and the coin often overlap.",
    structure: "1933 Act grantor trust holding XRP directly; in-kind and cash creations under the generic listing standards.",
    benchmark: "CME CF XRP-Dollar Reference Rate, New York Variant.",
    custody: "Coinbase Custody Trust holds the XRP; BNY Mellon is administrator and cash custodian.",
    fee: "0.34% a year. A launch waiver (0% for the first month on the first $500M) has expired.",
  },
  GXRP: {
    story: "Grayscale ran XRP as a private trust from September 2024 and converted it into an exchange-traded fund, which began trading on NYSE Arca on November 24, 2025.",
    structure: "Converted grantor trust holding XRP directly; in-kind and cash creations.",
    benchmark: "CoinDesk XRP 60-minute New York rate.",
    custody: "Coinbase Custody Trust holds the XRP; BNY Mellon is administrator.",
    fee: "0.35% a year. A launch waiver (0% for three months or until $1B in assets) has expired.",
    extra: "Grayscale's site does not allow automated reads, so its figures here are estimates from third-party data.",
  },
  XRPZ: {
    story: "Franklin Templeton's fund launched on NYSE Arca on November 24, 2025, the same day as Grayscale's, and is the cheapest XRP ETF.",
    structure: "1933 Act grantor trust holding XRP directly; in-kind and cash creations. CSC Delaware Trust is trustee.",
    benchmark: "CME CF XRP-Dollar Reference Rate, New York Variant.",
    custody: "Coinbase Custody Trust holds the XRP; BNY Mellon is administrator and cash custodian.",
    fee: "0.19% a year, the lowest of the five. A waiver on the first $5B ran until May 31, 2026.",
  },
  TOXR: {
    story: "21Shares, which has run a European XRP product (AXRP) since 2019, launched its US fund on Cboe BZX on December 11, 2025, the last of the five.",
    structure: "1933 Act grantor trust holding XRP directly; in-kind and cash creations.",
    benchmark: "FTSE XRP Index since August 27, 2026.",
    custody: "Anchorage Digital Bank, BitGo Bank & Trust and Coinbase Custody share custody of the XRP.",
    fee: "0.30% a year.",
  },
};

// Smallest bar height (px): enough for the value, XRP held and share inside it.
const BAR_FLOOR = 112;

const cls = (x: number) => (x > 0 ? "xe-pos" : x < 0 ? "xe-neg" : "xe-zero-v");

export default function XrpEtfTrackerPage() {
  const d = loadXrpEtf();
  const aum = (e: XrpEtf) => e.aumUsd ?? 0;
  const byAum = [...d.etfs].sort((a, b) => aum(b) - aum(a));
  const totalAum = d.etfs.reduce((s, e) => s + aum(e), 0);
  const totalXrp = d.etfs.reduce((s, e) => s + (e.xrpHeld ?? 0), 0);
  const supplyPct = d.totalSupplyXrp ? (totalXrp / d.totalSupplyXrp) * 100 : null;
  const top = byAum[0];
  const cheapest = [...d.etfs].sort((a, b) => a.feePct - b.feePct)[0];
  const priciest = [...d.etfs].sort((a, b) => b.feePct - a.feePct)[0];
  const first = [...d.etfs].sort((a, b) => a.launch.localeCompare(b.launch))[0];
  const rep = d.reported;
  const late = behindFunds(d);
  const est = d.etfs.filter((e) => !e.verified);
  const flagged = (e: XrpEtf) => !e.verified || late.includes(e);
  const covered = rep?.fundsCovered ?? Object.keys(rep?.perEtf ?? {});
  const partialDay = covered.length < d.etfs.length;
  // Net flow over 1, 7 and 30 days: one empty or partial day never stands alone.
  const [w1, w7, w30] = flowWindows(d);
  const w30Coverage = windowCoverage(w30, dayLong);

  // Per-fund daily flows where the issuer publishes a full history.
  const flowSrc: Record<string, { date: string; flowUsd: number | null }[]> = d.flows && Object.keys(d.flows).length ? d.flows : d.history;
  const histTickers = byAum.map((e) => e.ticker).filter((t) => flowSrc[t]);
  const dates = [...new Set(histTickers.flatMap((t) => flowSrc[t].map((r) => r.date)))].sort().reverse().slice(0, 10);
  const flowOn = (t: string, date: string) => flowSrc[t].find((r) => r.date === date)?.flowUsd ?? null;
  const dayCount = (date: string) => histTickers.filter((t) => flowOn(t, date) != null).length;
  const dayTotal = (date: string) => histTickers.reduce((sum, t) => sum + (flowOn(t, date) ?? 0), 0);
  const sumShown = (t: string) => dates.reduce((sum, date) => sum + (flowOn(t, date) ?? 0), 0);
  const allShown = dates.reduce((sum, date) => sum + dayTotal(date), 0);

  // Concentration: the two largest funds' share of all XRP ETF assets.
  const top2Share = ((aum(byAum[0]) + aum(byAum[1])) / totalAum) * 100;
  // XRPC since launch: biggest single day and the seed.
  const xrpcLaunch = d.etfs.find((e) => e.ticker === "XRPC")?.launch ?? first.launch;
  const xrpcAll = (d.history.XRPC ?? []).map((r) => ({ ...r, flowUsd: r.flowUsd ?? 0 }));
  const xrpcTrading = xrpcAll.filter((r) => r.date >= xrpcLaunch);
  const xrpcBest = xrpcTrading.reduce((m, r) => (r.flowUsd > (m?.flowUsd ?? -Infinity) ? r : m), xrpcTrading[0]);
  const xrpcWorst = xrpcTrading.reduce((m, r) => (r.flowUsd < (m?.flowUsd ?? Infinity) ? r : m), xrpcTrading[0]);
  const xrpcCum = xrpcAll.reduce((sum, r) => sum + r.flowUsd, 0);
  const xrpcInDays = xrpcTrading.filter((r) => r.flowUsd > 0).length;
  const xrpcOutDays = xrpcTrading.filter((r) => r.flowUsd < 0).length;
  const xrpcBestEarly = xrpcBest ? (Date.parse(xrpcBest.date) - Date.parse(xrpcLaunch)) / 864e5 < 7 : false;
  const repTopRaw = rep ? Object.entries(rep.perEtf).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0] : null;
  const repTop =
    rep && repTopRaw && Math.sign(repTopRaw[1]) === Math.sign(rep.dailyNetFlowUsd) && Math.abs(repTopRaw[1]) > Math.abs(rep.dailyNetFlowUsd) / 2 ? repTopRaw : null;
  const repTopEtf = repTop ? d.etfs.find((e) => e.ticker === repTop[0]) : null;

  // Per-fund flows for the hero columns. 1 day: the tracker's per-fund figure for
  // the latest day, else the issuer's own history for that day. 7 days: issuer
  // history only (Canary and 21Shares publish it); null where nobody publishes.
  const flow1d = (t: string): number | null =>
    d.flows?.[t]?.find((r) => r.date === d.asOf)?.flowUsd ?? rep?.perEtf[t] ?? d.history[t]?.find((r) => r.date === d.asOf)?.flowUsd ?? null;


  // Each takeaway leads with its figure (bold), then says what it means.
  // Optional third item: a signed figure, coloured green (in) or red (out).
  const flowTakeaway: [string, string, number?][] = rep
      ? ([
          [
            usdShort(Math.abs(w7.totalUsd)),
            `is the net ${w7.totalUsd < 0 ? "outflow from" : "inflow into"} US spot XRP ETFs over the 7 days to ${dayLong(w7.end)}: ${flowStr(w30.totalUsd)} over 30 days and ${flowStr(w1.totalUsd)} on ${dayLong(w1.end)}${partialDay ? ` (${covered.length} of ${d.etfs.length} funds reported that day)` : repTopEtf && repTop![1] !== 0 ? `, most of it ${rep.dailyNetFlowUsd < 0 ? "from" : "into"} ${repTopEtf.name} (${flowStr(repTop![1])})` : ""}.${w30Coverage ? ` Sums of each fund's published daily flows (${w30Coverage}).` : ""}`,
            w7.totalUsd,
          ],
        ] as [string, string, number?][])
      : [];
  const holdingsTakeaway: [string, string, number?] = [
    `${xrpShort(totalXrp)} XRP`,
    `is held by the ${d.etfs.length} US spot XRP ETFs, worth ${usdShort(totalAum)} ${asOfPhrase(d, dayLong)}${supplyPct != null ? `: ${supplyPct.toFixed(2)}% of all XRP in existence sits in an ETF` : ""}.`,
  ];
  const takeaways: [string, string, number?][] = [
    // Lead with the latest net flow when every fund has reported it; otherwise with holdings.
    ...flowTakeaway,
    holdingsTakeaway,
    [
      `${((aum(top) / totalAum) * 100).toFixed(0)}%`,
      `of all XRP ETF assets sit in ${top.name} (ticker ${top.ticker}), the largest XRP ETF with ${usdShort(aum(top))} on ${dayLong(d.asOf)}.`,
    ],
    [
      `${cheapest.feePct.toFixed(2)}% to ${priciest.feePct.toFixed(2)}%`,
      `is what the funds charge a year, from ${cheapest.ticker} (cheapest) to ${priciest.ticker}. Every launch fee waiver has expired, so this is the real cost of holding XRP through an ETF.`,
    ],
  ];

  const faq = [
    {
      q: "How much XRP do XRP ETFs hold?",
      a: `The ${d.etfs.length} US spot XRP ETFs hold ${xrpShort(totalXrp)} XRP, worth ${usdShort(totalAum)}, ${asOfPhrase(d, dayLong)}${supplyPct != null ? `. That is ${supplyPct.toFixed(2)}% of all XRP in existence` : ""}. Source: each issuer's daily holdings file.`,
    },
    {
      q: "Which is the largest XRP ETF?",
      a: `${top.name} (${top.ticker}) with ${usdShort(aum(top))}, ${((aum(top) / totalAum) * 100).toFixed(0)}% of all XRP ETF assets. The two largest funds hold ${top2Share.toFixed(0)}% between them.`,
    },
    ...(rep
      ? [
          {
            q: "How much money has gone into XRP ETFs?",
            a: `About ${usdShort(Math.round(rep.cumulativeNetInflowUsd / 1e7) * 1e7)} in net inflows since the first fund launched on ${dayLong(first.launch)} (${cumulativeSource(d, dayLong)}). Assets are lower than that because they also move with the XRP price.`,
          },
        ]
      : []),
    {
      q: "Which XRP ETF has the lowest fee?",
      a: `${cheapest.name} (${cheapest.ticker}) has the lowest fee, ${cheapest.feePct.toFixed(2)}% a year. ${priciest.name} (${priciest.ticker}) is the most expensive at ${priciest.feePct.toFixed(2)}%.`,
    },
    {
      q: "What is XRPC?",
      a: `XRPC is the ticker of the Canary XRP ETF on Nasdaq, the first US spot XRP ETF, launched on ${dayLong(d.etfs.find((e) => e.ticker === "XRPC")?.launch ?? first.launch)}. It charges ${(d.etfs.find((e) => e.ticker === "XRPC")?.feePct ?? 0.5).toFixed(2)}% a year and holds ${usdShort(aum(d.etfs.find((e) => e.ticker === "XRPC") ?? top))}.`,
    },
    {
      q: "Is the Bitwise XRP ETF ticker XRP?",
      a: "Yes. The Bitwise XRP ETF trades on NYSE Arca under the ticker XRP, the same letters as the token itself, so searches for the ETF and the coin often overlap.",
    },
    {
      q: "How are XRP ETF flows calculated?",
      a: "A day's net flow is the change in a fund's shares outstanding multiplied by its net asset value (NAV). Positive means new shares were created (money in); negative means shares were redeemed.",
    },
    {
      q: "Can I earn yield on XRP instead of holding an ETF?",
      a: "An XRP ETF only tracks the price and charges a yearly fee. Holding XRP yourself lets you put it to work on-chain, for example by lending or providing liquidity.",
    },
  ];

  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
    },
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: "US spot XRP ETF holdings and flows",
      description: DESCRIPTION,
      url: URL,
      dateModified: d.asOf,
      temporalCoverage: `${Object.values(d.history).flat().map((r) => r.date).sort()[0] ?? d.asOf}/${d.asOf}`,
      isAccessibleForFree: true,
      license: "https://creativecommons.org/licenses/by/4.0/",
      keywords: ["XRP ETF", "XRP ETF tracker", "XRP ETF flows", "XRP ETF inflows", "XRPC", "Bitwise XRP ETF", "Grayscale XRP ETF", "XRPZ", "TOXR", "GXRP"],
      creator: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: SITE_NAME, url: SITE_URL },
      publisher: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: SITE_NAME, url: SITE_URL },
      variableMeasured: ["XRP held", "Assets under management", "Shares outstanding", "NAV", "Net flows"],
      distribution: [
        { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${URL}.json` },
        { "@type": "DataDownload", encodingFormat: "text/markdown", contentUrl: `${URL}.md` },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "XRP", item: `${SITE_URL}/xrp-rich-list` },
        { "@type": "ListItem", position: 3, name: "XRP ETF Tracker", item: URL },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: TITLE,
      url: URL,
      description: DESCRIPTION,
      dateModified: d.asOf,
      inLanguage: "en",
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
      publisher: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: SITE_NAME, url: SITE_URL },
      primaryImageOfPage: `${URL}/opengraph-image`,
      about: d.etfs.map((e) => ({ "@type": "FinancialProduct", name: e.name, alternateName: e.ticker, provider: { "@type": "Organization", name: e.issuer } })),
    },
  ];

  return (
    <div className="xe">
      {/* ---------- Hero ---------- */}
      <header className="xe-hero">
        <div className="xe-hero-in">
          <div className="xe-hero-copy">
            <nav className="xe-crumbs" aria-label="Breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <Link href="/xrp-rich-list">XRP</Link>
              <span aria-hidden="true">/</span>
              <span>ETF Tracker</span>
            </nav>
            <h1 className="xe-h1">
              {/* Inline, so it sits on the first line of the title only. */}
              <span className="xe-h1-ico" aria-hidden="true">
                <AssetIcon asset="XRP" size={44} priority decorative />
              </span>
              XRP ETF Tracker Today: <span className="xe-u">flows, holdings</span> and AUM
            </h1>
            <p className="xe-sub">
              {`US spot XRP ETFs hold ${xrpShort(totalXrp)} XRP worth ${usdShort(totalAum)}${supplyPct != null ? `, ${supplyPct.toFixed(2)}% of all XRP` : ""}. This page tracks all ${d.etfs.length} (${byAum.map((e) => e.ticker).join(", ")}): how much XRP each holds, its assets and fee, and the money moving in and out, from each issuer's own data.`}
            </p>
            <div className="xe-meta">
              <span>
                By <Link href="/about">Harvest Finance</Link>
                <br />
                <span className="xe-meta-s">Data from the {d.etfs.length} issuers</span>
              </span>
              {rep ? (
                <>
                  <span className="xe-meta-sep" aria-hidden="true" />
                  <span className="xe-meta-flow">
                    {usdShort(totalAum)} in XRP ETFs
                    <br />
                    {/* Net flow over three windows, so one empty or partial day never stands alone. */}
                    <span className="xe-meta-s xe-meta-windows" title={w30Coverage ? `Sums of each fund's published daily flows (${w30Coverage})` : undefined}>
                      {[w1, w7, w30].map((w, i) => (
                        <span key={w.days}>
                          {i ? " · " : ""}
                          {w.days}d <span className={cls(w.totalUsd)}>{flowStr(w.totalUsd)}</span>
                        </span>
                      ))}
                    </span>
                  </span>
                </>
              ) : null}
            </div>
          </div>

        </div>
      </header>

      {/* ---------- Body ---------- */}
      <div className="xe-body">
        <main className="xe-main">
          {/* Takeaways and the assets chart side by side on laptop widths. */}
          <div className="xe-top">
          <section className="xe-takeaways" id="takeaways" aria-labelledby="takeaways-h">
            <h2 id="takeaways-h">Key takeaways</h2>
            <ul>
              {takeaways.map(([n, t, signed]) => (
                <li key={n}>
                  <span className="xe-check" aria-hidden="true">
                    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>
                  </span>
                  <span>
                    {signed != null ? (
                      <>
                        <strong className={`xe-signed ${cls(signed)}`}>
                          {signed !== 0 ? (
                            <svg className="xe-signed-chev" viewBox="0 0 12 12" width="14" height="14" aria-hidden="true">
                              <path d={signed > 0 ? "M2.5 7.5 6 4l3.5 3.5" : "M2.5 4.5 6 8l3.5-3.5"} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          ) : null}
                          {n}
                        </strong>{" "}
                        <span className="xe-signed-tag">(7d)</span> {t}
                      </>
                    ) : (
                      <>
                        <strong>{n}</strong> {t}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Assets by fund: one bar per ETF, height to scale, in the issuer's brand colour. */}
          <figure className="xe-bars" id="by-fund" aria-labelledby="bars-cap">
            <figcaption id="bars-cap" className="xe-bars-cap">
              <span className="xe-bars-title">
                XRP ETF assets by fund
                {/* How to read the chart: a (?) that opens on hover, focus or tap. */}
                <span className="xe-info" tabIndex={0} role="button" aria-label="How to read this chart" aria-describedby="bars-help">
                  ?
                  <span className="xe-info-tip" role="tooltip" id="bars-help">
                  Bar height follows each fund&rsquo;s assets above a minimum that fits the labels; the percentage is its share of all XRP ETF assets. Net
                  flow (1d) is for {dayLong(d.asOf)}; the 10-day history is under the latest flows below.
                  </span>
                </span>
              </span>
              <AssetsChartTools
                title="XRP ETF assets by fund"
                date={dayLong(d.asOf)}
                data={byAum.map((e) => {
                  const b = BRAND[e.issuer] ?? { bg: "#5b5e67", fg: "#ffffff" };
                  return {
                    ticker: e.ticker,
                    issuer: e.issuer,
                    aum: aum(e),
                    share: aum(e) / totalAum,
                    bg: b.bg,
                    fg: b.fg,
                    logo: logoData(e.issuer),
                    mark: (ISSUER[e.issuer] ?? { mark: e.issuer.slice(0, 1) }).mark,
                  };
                })}
              />
            </figcaption>
            <div className="xe-bars-row">
              {byAum.map((e) => {
                const b = BRAND[e.issuer] ?? { bg: "#5b5e67", fg: "#ffffff" };
                return (
                  <div className="xe-bar" key={e.ticker} tabIndex={0}>
                    <div className="xe-bar-head">
                      <span className="xe-bar-tick">{e.ticker}</span>
                      <span className="xe-bar-iss-m">{e.issuer}</span>
                      {([["1d", flow1d(e.ticker)]] as [string, number | null][]).map(([k, v]) => (
                        <span className="xe-col-flow" key={k}>
                          <span className="xe-col-fk">{k}</span>
                          {v == null ? (
                            <span className="xe-col-fv xe-col-na" title="Not published by the issuer yet">–</span>
                          ) : (
                            <span className={`xe-col-fv ${v > 0 ? "up" : v < 0 ? "down" : "flat"}`}>
                              {v !== 0 ? (
                                <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
                                  <path d={v > 0 ? "M2.5 7.5 6 4l3.5 3.5" : "M2.5 4.5 6 8l3.5-3.5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              ) : null}
                              {usdShort(Math.abs(v))}
                              <span className="sr-only">{v > 0 ? " inflow" : v < 0 ? " outflow" : ""}</span>
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="xe-bar-track">
                      <div
                        className="xe-bar-fill"
                        // A floor that fits the labels, then to scale above it.
                        style={{
                          height: `calc(${BAR_FLOOR}px + (85% - ${BAR_FLOOR}px) * ${(aum(e) / aum(top)).toFixed(4)})`,
                          background: b.bg,
                          color: b.fg,
                          ["--w" as string]: (aum(e) / aum(top)).toFixed(4),
                        }}
                        title={`${e.name}: ${usdShort(aum(e))}`}
                      >
                        {/* Issuer logo, top left; figures pinned to the bottom of the bar. */}
                        <span className="xe-bar-logo">
                          <IssuerBadge issuer={e.issuer} size={32} />
                        </span>
                        <span className="xe-bar-nums">
                        <span className="xe-bar-v">
                          {usdShort(aum(e))}
                          {flagged(e) ? "*" : ""}
                        </span>
                        <span className="xe-bar-s">{e.xrpHeld != null ? `${xrpShort(e.xrpHeld)} XRP` : ""}</span>
                        <span className="xe-bar-pct" data-pct={`${((aum(e) / totalAum) * 100).toFixed(0)}%`}>{((aum(e) / totalAum) * 100).toFixed(0)}% of all</span>
                        </span>
                      </div>
                    </div>
                    <span className="xe-bar-iss">{e.issuer}</span>
                  </div>
                );
              })}
            </div>
            {/* Pie view: a donut of assets by fund, shown when the switch is on Pie. */}
            <div className="xe-pie">
              <svg viewBox="0 0 220 220" role="img" aria-label="Share of XRP ETF assets by fund">
                {(() => {
                  let a0 = -Math.PI / 2;
                  const cx = 110, cy = 110, R = 100, r = 58;
                  return byAum.map((e) => {
                    const frac = aum(e) / totalAum;
                    const a1 = a0 + frac * Math.PI * 2;
                    const big = a1 - a0 > Math.PI ? 1 : 0;
                    const pt = (ang: number, rad: number) => `${(cx + rad * Math.cos(ang)).toFixed(2)} ${(cy + rad * Math.sin(ang)).toFixed(2)}`;
                    const dPath = `M ${pt(a0, R)} A ${R} ${R} 0 ${big} 1 ${pt(a1, R)} L ${pt(a1, r)} A ${r} ${r} 0 ${big} 0 ${pt(a0, r)} Z`;
                    // Mini logo chip on the middle of the segment's ring.
                    const mid = (a0 + a1) / 2, rc = (R + r) / 2, chipR = 9;
                    const chx = cx + rc * Math.cos(mid), chy = cy + rc * Math.sin(mid);
                    const logo = logoData(e.issuer);
                    const mk = ISSUER[e.issuer] ?? { mark: e.issuer.slice(0, 1), bg: "#666", fg: "#fff" };
                    a0 = a1;
                    return (
                      <g key={e.ticker}>
                        <path d={dPath} fill={(BRAND[e.issuer] ?? { bg: "#888" }).bg} className="xe-pie-seg">
                          <title>{`${e.ticker}: ${usdShort(aum(e))} (${(frac * 100).toFixed(1)}%)`}</title>
                        </path>
                        <g className="xe-pie-chip" aria-hidden="true">
                          <circle cx={chx} cy={chy} r={chipR + 1.5} fill="#fff" />
                          {logo ? (
                            <>
                              <clipPath id={`pie-${e.ticker}`}>
                                <circle cx={chx} cy={chy} r={chipR} />
                              </clipPath>
                              <image href={logo} x={chx - chipR} y={chy - chipR} width={chipR * 2} height={chipR * 2} clipPath={`url(#pie-${e.ticker})`} preserveAspectRatio="xMidYMid slice" />
                            </>
                          ) : (
                            <>
                              <circle cx={chx} cy={chy} r={chipR} fill={mk.bg} />
                              <text x={chx} y={chy} dy="0.35em" textAnchor="middle" fontSize={7.5} fontWeight={800} fill={mk.fg}>{mk.mark}</text>
                            </>
                          )}
                        </g>
                      </g>
                    );
                  });
                })()}
                <text x="110" y="106" textAnchor="middle" className="xe-pie-v">{usdShort(totalAum)}</text>
                <text x="110" y="126" textAnchor="middle" className="xe-pie-s">in XRP ETFs</text>
              </svg>
              <ul className="xe-pie-legend">
                {byAum.map((e) => (
                  <li key={e.ticker}>
                    <IssuerBadge issuer={e.issuer} size={26} />
                    <span className="xe-pie-name">
                      <strong>{e.ticker}</strong>
                      <span>{e.issuer}</span>
                    </span>
                    <span className="xe-pie-num">
                      <strong>{usdShort(aum(e))}</strong>
                      <span>{((aum(e) / totalAum) * 100).toFixed(1)}%</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </figure>
          </div>

          <section className="xe-sec" aria-labelledby="etfs">
            <h2 id="etfs">How much XRP do XRP ETFs hold?</h2>
            <p className="xe-lead">
              <strong>
                The {d.etfs.length} US spot XRP ETFs hold {xrpShort(totalXrp)} XRP between them, led by {top.name} with{" "}
                {usdShort(aum(top))}.
              </strong>{" "}
              Holdings, shares and NAV are each issuer&rsquo;s own figures for {dayLong(d.asOf)}.
            </p>
            <p>
              {`The market is concentrated: the two largest funds, ${byAum[0].name} and ${byAum[1].name}, hold ${top2Share.toFixed(0)}% of all XRP ETF assets between them. `}
              {`The smallest, ${byAum[byAum.length - 1].name}, holds ${((aum(byAum[byAum.length - 1]) / totalAum) * 100).toFixed(1)}%. `}
              {supplyPct != null
                ? `Together the ETFs own ${supplyPct.toFixed(2)}% of the ${xrpShort(d.totalSupplyXrp ?? 0)} XRP in existence, the same supply figure the XRP Rich List uses.`
                : null}
            </p>
            <div className="xe-grid-wrap">
              <table className="xe-grid xe-live" data-sortable="">
                <thead>
                  <tr>
                    <th scope="col">ETF</th>
                    <th scope="col" data-sort="">Assets</th>
                    <th scope="col" data-sort="">XRP held</th>
                    <th scope="col" data-sort="">Share</th>
                    <th scope="col" data-sort="">NAV</th>
                  </tr>
                </thead>
                <tbody>
                  {byAum.map((e) => (
                    <tr key={e.ticker}>
                      <th scope="row">
                        <span className="xe-etf">
                          <IssuerBadge issuer={e.issuer} size={28} />
                          <span>
                            <span className="xe-etf-t">{e.ticker}</span>
                            <span className="xe-etf-s">{e.issuer}</span>
                          </span>
                        </span>
                      </th>
                      <td className="xe-strong" data-label="Assets" data-v={e.aumUsd ?? ""}>
                        {e.aumUsd != null ? usdShort(e.aumUsd) : "n/a"}
                        {flagged(e) ? <sup>*</sup> : null}
                      </td>
                      <td data-label="XRP held" data-v={e.xrpHeld ?? ""}>{e.xrpHeld != null ? xrpShort(e.xrpHeld) : "n/a"}</td>
                      <td data-label="Share" data-v={aum(e) / totalAum}>{((aum(e) / totalAum) * 100).toFixed(1)}%</td>
                      <td data-label="NAV" data-v={e.nav ?? ""}>{e.nav != null ? `$${e.nav.toFixed(2)}` : "n/a"}</td>
                    </tr>
                  ))}
                  <tr className="xe-sum" data-pin="">
                    <th scope="row">Total</th>
                    <td className="xe-strong" data-label="Assets">{usdShort(totalAum)}</td>
                    <td data-label="XRP held">{xrpShort(totalXrp)}</td>
                    <td data-label="Share">100%</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
            {late.length || est.length ? (
              <p className="xe-note">
                *{" "}
                {late.length
                  ? `${late.map((e) => `${e.ticker} as of ${dayLong(e.asOf)}`).join(", ")}: the issuer's site refuses automated reads, so these are its latest published figures; they update when it can be read again. `
                  : ""}
                {est.length ? `${est.map((e) => e.ticker).join(", ")}: XRP held is estimated as assets divided by the XRP price. ` : ""}
                Totals add each fund&rsquo;s latest figure.
              </p>
            ) : null}
          </section>

          <section className="xe-sec" aria-labelledby="flows">
            <h2 id="flows">What are the latest XRP ETF flows?</h2>
            <p className="xe-lead">
              {rep ? (
                <>
                  <strong>{flowSentence(d, usdShort, dayLong)}</strong>{" "}
                </>
              ) : null}
              {rep ? `Since the first fund launched, net inflows total about ${usdShort(Math.round(rep.cumulativeNetInflowUsd / 1e7) * 1e7)}.` : null}
            </p>
            <p>
              The table shows each fund&rsquo;s daily net flow over the last {dates.length} trading days. Figures come
              from each issuer&rsquo;s own share count (Franklin Templeton: its XRP holdings), read every trading day;
              days before those reads began use per-fund figures from press reports (sources in the{" "}
              <a href="/xrp-etf-tracker.json">dataset</a>). A dash means the fund has not published that day, and the
              total then adds only the funds that have (marked *).
            </p>
            {/* Wide on phones: own scroller, no system scrollbar, edge fade and a hint. */}
            <div className="xe-scroller">
              <p className="xe-swipe" aria-hidden="true">Swipe for all funds →</p>
            <div className="xe-grid-wrap xe-scroll">
              <table className="xe-grid" data-sortable="">
                <thead>
                  <tr>
                    <th scope="col" data-sort="">Date</th>
                    {histTickers.map((t) => (
                      <th scope="col" key={t} data-sort="">
                        <span className="xe-th-fund">
                          <IssuerBadge issuer={d.etfs.find((e) => e.ticker === t)?.issuer ?? ""} size={18} />
                          {t}
                        </span>
                      </th>
                    ))}
                    <th scope="col" data-sort="">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {dates.map((date) => (
                    <tr key={date}>
                      <th scope="row" data-v={Date.parse(`${date}T00:00:00Z`)}>{dayShort(date)}</th>
                      {histTickers.map((t) => {
                        const v = flowOn(t, date);
                        return (
                          <td key={t} className={v == null ? "xe-na" : cls(v)} data-v={v ?? ""}>
                            {v == null ? "–" : flowStr(v)}
                          </td>
                        );
                      })}
                      <td className={`xe-strong ${cls(dayTotal(date))}`} data-v={dayTotal(date)}>
                        {flowStr(dayTotal(date))}
                        {dayCount(date) < histTickers.length ? <sup title={`${dayCount(date)} of ${histTickers.length} funds`}>*</sup> : null}
                      </td>
                    </tr>
                  ))}
                  <tr className="xe-sum" data-pin="">
                    <th scope="row">{dates.length} days, published</th>
                    {histTickers.map((t) => (
                      <td key={t} className={cls(sumShown(t))}>{flowStr(sumShown(t))}</td>
                    ))}
                    <td className={cls(allShown)}>{flowStr(allShown)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            </div>
            <p className="xe-note xe-below">
              Single-day figures can differ between trackers by a day: issuers date their files differently (Canary
              by settlement date, for example), and Franklin&rsquo;s XRP holdings can show a redemption before its share
              count does. Over a week the figures line up.
            </p>
          </section>

          <section className="xe-sec" aria-labelledby="xrpc-history">
            <h2 id="xrpc-history">How much money has gone into XRP ETFs?</h2>
            <p className="xe-lead">
              {rep ? (
                <strong>
                  {`US spot XRP ETFs have taken about ${usdShort(Math.round(rep.cumulativeNetInflowUsd / 1e7) * 1e7)} in net inflows since the first fund launched on ${dayLong(first.launch)}.`}
                </strong>
              ) : null}{" "}
              {rep?.cumulativeBasis ? `That is the ${cumulativeSource(d, dayLong)}. ` : null}
              The chart shows each day&rsquo;s net flow: all funds stacked together, or one fund at a time. Bars above the
              line are days with new money in; bars below are redemptions.
            </p>
            <p>
              {`The longest daily record is Canary's XRPC, the first fund: ${flowStr(xrpcCum)} in net inflows since launch, including its ${usdShort(xrpcAll[0]?.flowUsd ?? 0)} seed, over ${xrpcTrading.length} trading days with ${xrpcInDays} days of inflows and ${xrpcOutDays} of outflows. `}
              {xrpcBest ? `Its biggest day was ${dayLong(xrpcBest.date)}, with ${flowStr(xrpcBest.flowUsd)}${xrpcBestEarly ? " in its first week of trading" : ""}` : null}
              {xrpcWorst && xrpcWorst.flowUsd < 0 ? `, and its biggest outflow ${flowStr(xrpcWorst.flowUsd)}, on ${dayLong(xrpcWorst.date)}.` : "."}
            </p>
            <figure className="xe-chart" id="flow-chart">
              <EtfFlowChart
                series={byAum.map((e) => {
                  const m = ISSUER[e.issuer];
                  // Full issuer history where published (XRPC, TOXR), otherwise the per-fund daily flows.
                  const hist = d.history[e.ticker];
                  const rows: { date: string; flowUsd: number; sharesOut?: number; nav?: number; aumUsd?: number }[] = hist
                    ? hist.map((r) => ({ date: r.date, flowUsd: r.flowUsd ?? 0, sharesOut: r.sharesOut, nav: r.nav, aumUsd: r.aumUsd }))
                    : (d.flows?.[e.ticker] ?? []).map((r) => ({ date: r.date, flowUsd: r.flowUsd }));
                  // Where the reconciled per-fund series has a day, it wins (it matches the daily table
                  // and the market totals); the issuer history fills everything before it.
                  const rec = new Map((d.flows?.[e.ticker] ?? []).map((r) => [r.date, r.flowUsd]));
                  for (const r of rows) if (rec.has(r.date)) r.flowUsd = rec.get(r.date)!;
                  const have = new Set(rows.map((r) => r.date));
                  for (const [date, flowUsd] of rec) if (!have.has(date)) rows.push({ date, flowUsd });
                  rows.sort((a, b) => a.date.localeCompare(b.date));
                  return {
                    ticker: e.ticker,
                    name: e.name,
                    rows,
                    logo: logoData(e.issuer),
                    mark: m?.mark,
                    markBg: m?.bg,
                    markFg: m?.fg,
                    color: (BRAND[e.issuer] ?? { bg: "#888" }).bg,
                  };
                })}
              />
              <figcaption className="xe-note">
                Daily net flow from each issuer&rsquo;s own share counts. Only Canary (XRPC) and 21Shares (TOXR) publish a
                full daily history; the other funds are added as our daily collection builds theirs. Hover or tap a bar for
                the day.
              </figcaption>
            </figure>
          </section>

          <section className="xe-sec" aria-labelledby="list">
            <h2 id="list">What XRP ETFs are there?</h2>
            <p className="xe-lead">
              <strong>
                There are {d.etfs.length} spot XRP ETFs in the US, launched between {dayLong(first.launch)} and{" "}
                {dayLong([...d.etfs].sort((a, b) => b.launch.localeCompare(a.launch))[0].launch)}.
              </strong>{" "}
              Each holds XRP directly with a qualified custodian. Here is each one, oldest first: how it started, how it
              is built and what it costs.
            </p>
            <div className="xe-profiles">
              {[...d.etfs]
                .sort((a, b) => a.launch.localeCompare(b.launch))
                .map((e, i) => {
                  const pr = PROFILE[e.ticker];
                  const hist = d.history[e.ticker];
                  const cum = hist ? hist.reduce((s, r) => s + (r.flowUsd ?? 0), 0) : null;
                  return (
                    <article className="xe-profile" key={e.ticker} id={`etf-${e.ticker.toLowerCase()}`}>
                      <div className="xe-profile-head">
                        <span className="xe-profile-logo">
                          <IssuerBadge issuer={e.issuer} size={72} />
                        </span>
                        <div>
                          <h3>
                            {e.name} <span className="xe-tick">{e.ticker}</span>
                          </h3>
                          <p className="xe-profile-meta">
                            #{i + 1} to launch · issued by {e.issuer}
                          </p>
                        </div>
                      </div>
                      {pr ? <p className="xe-profile-story">{pr.story}</p> : null}
                      {/* The fund in figures: one clear two-column table. */}
                      <table className="xe-facts-t">
                        <tbody>
                          <tr><th scope="row">Assets</th><td className="xe-strong">{e.aumUsd != null ? usdShort(e.aumUsd) : "n/a"} <span className="xe-facts-sub">on {dayLong(e.asOf)}</span></td></tr>
                          <tr><th scope="row">XRP held</th><td>{e.xrpHeld != null ? `${xrpShort(e.xrpHeld)} XRP` : "n/a"}</td></tr>
                          <tr><th scope="row">Share of XRP ETF assets</th><td>{((aum(e) / totalAum) * 100).toFixed(1)}%</td></tr>
                          {cum != null ? (
                            <tr><th scope="row">Net flows since launch</th><td className={cls(cum)}>{flowStr(cum)}</td></tr>
                          ) : null}
                          <tr><th scope="row">Launched</th><td>{dayLong(e.launch)}</td></tr>
                          <tr><th scope="row">Exchange</th><td>{e.exchange}</td></tr>
                          {pr ? (
                            <>
                              <tr><th scope="row">Structure</th><td>{pr.structure}</td></tr>
                              <tr><th scope="row">Benchmark</th><td>{pr.benchmark}</td></tr>
                              <tr><th scope="row">Custody</th><td>{pr.custody}</td></tr>
                              <tr><th scope="row">Fee</th><td>{pr.fee}</td></tr>
                            </>
                          ) : null}
                        </tbody>
                      </table>
                    </article>
                  );
                })}
            </div>
          </section>

          <section className="xe-sec" aria-labelledby="other">
            <h2 id="other">Which XRP funds are not spot ETFs?</h2>
            <p className="xe-lead">
              <strong>{d.other.length} other funds give exposure to XRP but are not US spot ETFs, so they are left out of every total above.</strong>{" "}
              One is a US fund under different rules (the 1940 Act); the others are European exchange-traded products.
            </p>
            <div className="xe-grid-wrap">
              <table className="xe-grid xe-other-t" data-sortable="">
                <thead>
                  <tr>
                    <th scope="col">Fund</th>
                    <th scope="col">Type</th>
                    <th scope="col">Where it trades</th>
                    <th scope="col" data-sort="">Assets</th>
                  </tr>
                </thead>
                <tbody>
                  {d.other.map((o) => {
                    return (
                      <tr key={o.ticker}>
                        <th scope="row">
                          <span className="xe-etf-t">{o.ticker}</span>
                          <span className="xe-etf-s">{o.name.includes(o.ticker) ? o.issuer : o.name}</span>
                        </th>
                        <td data-label="Type">{/1940/.test(o.note) ? "US fund (1940 Act)" : "European ETP"}</td>
                        <td data-label="Where">{o.venue}</td>
                        <td data-label="Assets" className="xe-strong" data-v={o.aumUsd ?? ""}>{o.aumUsd != null ? usdShort(o.aumUsd) : "n/a"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="xe-sec" aria-labelledby="faq">
            <h2 id="faq">XRP ETF questions, answered</h2>
            <div className="xe-faq">
              {faq.map((x, i) => (
                <details key={x.q} open={i === 0}>
                  <summary>{x.q}</summary>
                  <p>
                    {x.a}
                    {i === faq.length - 1 ? (
                      <>
                        {" "}See the <Link href="/report/xrp-yield-ranking">XRP yield ranking</Link>.
                      </>
                    ) : null}
                  </p>
                </details>
              ))}
            </div>
          </section>

          <section className="xe-sec" aria-labelledby="method">
            <h2 id="method">Method and sources</h2>
            <p>
              Each issuer publishes its fund&rsquo;s holdings every trading day, and we read XRP held, shares outstanding
              and NAV from the issuer&rsquo;s own page or file, then rebuild this page. A day&rsquo;s net flow is the
              change in shares outstanding times NAV (Franklin Templeton: the change in XRP held times the XRP price).
              {late.length ? ` ${late.map((e) => e.issuer).join(" and ")} refuse automated reads, so ${late.map((e) => e.ticker).join(" and ")} show their latest published figures, with the date.` : ""}
            </p>
            <p>
              The daily total adds the funds that published that day.{" "}
              {rep?.cumulativeBasis ? `The cumulative net inflow is the ${cumulativeSource(d, dayLong)}. ` : null}
              Flows before daily issuer reads began are per-fund figures from press reports, each with its source in
              the dataset. Share of supply uses the
              total XRP supply on the ledger, the same figure as the <Link href="/xrp-rich-list">XRP Rich List</Link>.
              Price reference: {d.priceSource}.
            </p>
            <ul className="xe-sources">
              {d.etfs.map((e) => (
                <li key={e.ticker}>
                  {e.ticker}: <a href={e.source} target="_blank" rel="noopener noreferrer">{e.source.replace(/^https?:\/\//, "").split("/")[0]}</a>
                  {late.includes(e) ? ` (latest published ${dayLong(e.asOf)})` : ""}
                  {e.verified ? "" : "; XRP held estimated"}
                </li>
              ))}
            </ul>
            <p>
              Data: <a href="/xrp-etf-tracker.json">JSON</a> (every fund, daily flows with sources) ·{" "}
              <a href="/xrp-etf-tracker.md">Markdown</a>. Free to reuse under CC BY 4.0 with a link to this page.
            </p>
          </section>
          {/* Next stops: two cards in the same flat, offset-shadow style as the hero. */}
          <nav className="xe-next" aria-label="More on XRP">
            <Link href="/xrp-rich-list" className="xe-next-card">
              <span className="xe-next-k">XRP Rich List</span>
              <span className="xe-next-t">Who holds the most XRP?</span>
              <span className="xe-next-s">
                Every XRP account ranked by balance, with the share of supply held by the top wallets, rebuilt four times a
                day from the ledger.
              </span>
              <span className="xe-next-cta">
                See the rich list <span aria-hidden="true">→</span>
              </span>
            </Link>
            <Link href="/report/xrp-yield-ranking" className="xe-next-card xe-next-gold">
              <span className="xe-next-k">XRP Staking</span>
              <span className="xe-next-t">Where can XRP earn yield?</span>
              <span className="xe-next-s">
                An ETF only tracks the price and charges a fee. Compare where XRP earns on-chain today, with rates and risks
                side by side.
              </span>
              <span className="xe-next-cta">
                Compare XRP yields <span aria-hidden="true">→</span>
              </span>
            </Link>
          </nav>
        </main>

      </div>

      <SortableTables scope=".xe" />
      {ld.map((x, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(x) }} />
      ))}
    </div>
  );
}
