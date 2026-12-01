// ETH Yield Report, November 2026 edition.
//
// Same format as the USDC report (the shared pieces are in
// components/yield-report-ui), with ETH's own sections and conclusions. Every
// figure renders from data/eth-yield-report.json, merged from the per-platform
// research files (seoairesearch/eth-yield-report/data) plus a curation layer
// that gives each vault a tier:
//   core         deposits at or above the floor: the main ranking
//   smaller      under the floor
//   utilization  rate driven by utilization near 100% or a niche borrower market
//   loop         leveraged staking strategy (borrows WETH against staked ETH),
//                reported in its own section and kept out of the averages
// Rates are in ETH: what a deposit earned in ETH, not in dollars.
import type { Metadata } from "next";
import Link from "next/link";
import { SharePriceChart } from "@/components/share-price-chart";
import { LeaveGuard } from "@/components/leave-guard";
import { VaultContracts } from "@/components/vault-contracts";
import { AssetIcon } from "@/components/token-icons";
import { HomeCrumb } from "@/components/home-crumb";
import { DocsRails } from "@/components/editorial-hub";
import {
  type Apy,
  type Vault,
  Block,
  Conclusion,
  Prod,
  RkCard,
  VaultRanking,
  by30,
  dayLabel,
  explorer,
  list,
  loadReport as loadFile,
  median,
  monthLabel,
  pct,
  product as productFor,
  real,
  usd,
} from "@/components/yield-report-ui";
import { REPORTS } from "@/lib/yield-report";
import { articleSchema, breadcrumbSchema, reportDatasetSchema } from "@/lib/jsonld";
import { SITE_NAME, SITE_URL } from "@/lib/constants";
import "../../_styles/asset-hub.css";
import "../../_styles/usdc-hub.css";
import "../../_styles/asset-editorial.css";
import "../../_styles/asset-ld.css";
import "../../_styles/usdc-yield-report.css";

const ASSET = "ETH";
const CFG = REPORTS.eth;
const REPORT_PATH = CFG.path;
const URL = `${SITE_URL}${REPORT_PATH}`;
const APP_URL = "https://app.harvest.finance/?search=eth&asset=singlestakes";
const loadReport = () => loadFile(CFG.dataFile);
const product = (v: Vault) => productFor(v, ASSET);

const TOC: [string, string][] = [
  ["summary", "Summary"],
  ["ranking", "Ranking, $10M+ vaults"],
  ["smaller-vaults", "Smaller vaults"],
  ["utilization-risk", "Utilization risk"],
  ["staking-loops", "Staking loops"],
  ["rewards", "Rewards on top"],
  ["by-platform", "By platform"],
  ["share-price", "Share price history"],
  ["faq", "Questions"],
  ["methodology", "Methodology"],
  ["definitions", "Definitions"],
  ["limitations", "Disclosure"],
  ["addresses", "Contract addresses"],
];

export async function generateMetadata(): Promise<Metadata> {
  const r = loadReport();
  // Headline leads with the month: the report is a dated edition, and the
  // month is what people search for ("eth yield november 2026").
  const title = `ETH Yield Report - ${monthLabel(r.asOfIso)} Ranking | Harvest Finance`;
  const description =
    `Realized ETH yield on ${r.vaults.length} WETH vaults across ${r.venues.map((x) => x.replace(/ v\d$/, "")).join(", ")}, measured from ` +
    `on-chain share prices over the last 30 days, in ETH, with reward campaigns listed separately.`;
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, url: URL, siteName: SITE_NAME, type: "article" },
    alternates: {
      canonical: URL,
      // The same report for machines: Markdown text and the full dataset.
      types: { "text/markdown": `${URL}.md`, "application/json": `${URL}.json` },
    },
  };
}

export default function EthYieldReportPage() {
  const r = loadReport();
  const all = [...r.vaults].sort(by30);
  const core = all.filter((v) => v.tier === "core");
  const smaller = all.filter((v) => v.tier === "smaller");
  const util = all.filter((v) => v.tier === "utilization");
  const loops = all.filter((v) => v.tier === "loop");
  // Lending vaults: everything except the leveraged loops, which have their own section.
  const lending = all.filter((v) => v.tier !== "loop" && v.tier !== "credit");
  const platforms = list(r.venues.map((x) => x.replace(/ v\d$/, "")));
  const floor = "$" + `${Math.round(r.tvlFloorUsd / 1e6)}M`;
  const period = `${dayLabel(r.period.start)} to ${dayLabel(r.period.end)}, 2026`;
  const month30 = dayLabel(new Date(Date.parse(`${r.period.end}T00:00:00Z`) - 30 * 864e5).toISOString().slice(0, 10));
  const month = monthLabel(r.asOfIso);
  const has = all.length > 0;

  const coreLo = core[core.length - 1], coreHi = core[0];
  const coreTvl = core.reduce((s, v) => s + (v.tvl_usd_now ?? 0), 0);
  // Deposit-weighted average of the large vaults: what one ETH earned on average.
  const wAvg = (k: keyof Apy) =>
    core.reduce((s, v) => s + (v.tvl_usd_now ?? 0) * (real(v, k) ?? 0), 0) / (coreTvl || 1);
  const avg30 = wAvg("d30"), avg90 = wAvg("d90");
  const small30 = smaller.map((v) => real(v, "d30")).filter((x): x is number => x != null);
  const smallMed = median(small30);
  const smallAbove = small30.filter((x) => x > avg30).length;
  const smallTvl = smaller.reduce((s, v) => s + (v.tvl_usd_now ?? 0), 0);
  const until = `${dayLabel(r.period.end)}, 2026`;
  const at = (v: Vault) => `${v.chain}, ${v.venue}`;
  const coreTies = core.filter((v) => v !== coreHi && pct(real(v, "d30")) === pct(real(coreHi, "d30")));
  const coreByTvl = [...core].sort((a, b) => (b.tvl_usd_now ?? 0) - (a.tvl_usd_now ?? 0));
  const coreBig = coreByTvl[0], coreSmall = coreByTvl[coreByTvl.length - 1];
  const smallHi = smaller[0];
  const hv30 = smaller.filter((v) => v.venue === "Harvest").map((v) => real(v, "d30")).filter((x): x is number => x != null);
  const coreMorpho = core.filter((v) => v.venue === "Morpho");
  const aave = core.filter((v) => v.venue.startsWith("Aave"));
  const aaveBig = aave.find((v) => v === coreBig);

  // The Euler vault at 100% utilization, and the Harvest vaults whose WETH sits in it.
  const byAddr = (a: string) => all.find((v) => v.address.toLowerCase() === a);
  const clearstar = byAddr("0xdc4efb20ce286b421f6361734a2a006a1f24af8d");
  const onClearstar = [
    byAddr("0x12083339320393b6639558d5428c21675413f510"),
    byAddr("0xa912d926e7c7ac44be2280ba4247df1fb4ef02ae"),
    byAddr("0x7872893e528fe2c0829e405960db5b742112aa97"),
  ].filter((v): v is Vault => !!v);

  // Points-only programs and campaigns too small to rate are not reward campaigns here.
  const rewarded = all.filter((v) => v.merkl?.had_rewards_in_period && v.merkl_peak && v.merkl_peak.apr > 0);
  const rewardTop = lending
    .filter((v) => v.merkl_peak && v.merkl_peak.apr > 0 && !v.merkl_in_share_price)
    .sort((a, b) => (b.merkl_peak!.apr ?? 0) - (a.merkl_peak!.apr ?? 0))[0];
  const rewardDays = (v: Vault) =>
    v.merkl_peak ? Math.round((Date.parse(v.merkl_peak.end) - Date.parse(v.merkl_peak.start)) / 864e5) : 0;
  const harvestRewarded = rewarded.filter((v) => v.merkl_in_share_price).length;
  const loopNeg = loops.filter((v) => (real(v, "d7") ?? 0) < 0);

  // ---- Summary findings: one product per bullet ----
  // Shape: <Label>: <rate>, <Product> (network, platform, context). Label renders blue, rate bold.
  type Finding = { label: string; name: string; rate: string; tail: string };
  const where = (v: Vault) =>
    [v.chain, v.venue].filter((x) => !v.name.toLowerCase().includes(x.toLowerCase())).join(", ");
  const tail = (...parts: (string | undefined | null | false)[]) => parts.filter(Boolean).join(", ");
  const findings: Finding[] = [];
  if (coreHi) {
    findings.push({
      label: "Most efficient",
      name: coreHi.name,
      rate: `${pct(real(coreHi, "d30"))} avg APY`,
      tail: tail(where(coreHi), `${usd(coreHi.tvl_usd_now)} TVL`),
    });
    findings.push({
      label: "Largest market",
      name: coreBig.name,
      rate: `${pct(real(coreBig, "d30"))} avg APY`,
      tail: tail(where(coreBig), `${usd(coreBig.tvl_usd_now)} TVL`),
    });
  }
  const top = lending[0];
  if (top) {
    findings.push({
      label: "Highest on-chain rate",
      name: top.name,
      rate: `${pct(real(top, "d30"))} avg APY`,
      tail: tail(where(top), top.tier === "utilization" && "high due to prevailing high utilization"),
    });
  }
  const loopTop = loops[0];
  if (loopTop) {
    findings.push({
      label: "Staking loops",
      name: loopTop.name,
      rate: `${pct(real(loopTop, "d30"))} avg APY`,
      tail: tail(where(loopTop), "leveraged, not plain lending"),
    });
  }
  if (rewardTop?.merkl_peak) {
    const p = rewardTop.merkl_peak;
    findings.push({
      label: "Highest rate + Merkl",
      name: rewardTop.name,
      // Realized APY and the campaign's peak APR are different measures, so they
      // sit side by side and are never added together.
      rate: `${pct(real(rewardTop, "d30"))} realized APY + up to ${+p.apr.toFixed(2)}% ${p.token} peak APR (${Math.round((Date.parse(p.end) - Date.parse(p.start)) / 864e5)}-day Merkl campaign)`,
      tail: tail(where(rewardTop), rewardTop.rewardEligibility),
    });
  }

  // Platforms compared on their lending vaults; loops are in their own section.
  const venueRows = r.venues.map((venue) => {
    const vs = lending.filter((v) => v.venue === venue);
    const d30 = vs.map((v) => real(v, "d30")).filter((x): x is number => x != null);
    return {
      venue,
      count: vs.length,
      loops: loops.filter((v) => v.venue === venue).length,
      tvl: vs.reduce((s, v) => s + (v.tvl_usd_now ?? 0), 0),
      med: median(d30),
      lo: Math.min(...d30),
      hi: Math.max(...d30),
      flagged: vs.filter((v) => v.tier === "utilization").length,
    };
  }).filter((v) => v.count > 0);
  const venueByMed = [...venueRows].sort((a, b) => a.med - b.med);
  const venueLo = venueByMed[0], venueHi = venueByMed[venueByMed.length - 1];
  const venueWide = [...venueRows].sort((a, b) => b.hi - b.lo - (a.hi - a.lo))[0];

  // Questions people search (Ahrefs, US), answered from this edition's figures.
  // Each answer opens with the direct answer, then the context.
  const base = lending.filter((v) => v.chain === "Base" && v.tier !== "utilization");
  const faq: { q: string; a: string }[] = [
    {
      q: `Which DeFi vaults paid the best yield on WETH in ${month}?`,
      a:
        `The best WETH yield in ${month} recorded in this report was ${pct(real(coreHi, "d30"))} a year, on ${coreHi.name} ` +
        `(${at(coreHi)})${coreTies.length ? `, level with ${coreTies.map((v) => v.name).join(" and ")}` : ""}, among vaults holding more than ${floor}. ` +
        `Higher rates existed, up to ${pct(real(top, "d30"))} on ${top.name}, but they came from small vaults running at high ` +
        `utilization or from leveraged staking loops.`,
    },
    {
      q: "What is the ETH lending rate lately?",
      a:
        `The ETH lending rate lately is about ${pct(avg30)} a year, paid in ETH. That is the deposit-weighted average across the ${core.length} ` +
        `largest WETH lending vaults in this report over the 30 days to ${until}, against ${pct(avg90)} over 90 days. ` +
        `Individual large vaults ranged from ${pct(real(coreLo, "d30"))} to ${pct(real(coreHi, "d30"))}.`,
    },
    ...(aave.length
      ? [{
          q: "What has the Aave ETH supply APY been recently?",
          a:
            `The Aave WETH supply APY has recently been ` +
            list(aave.map((v) => `${pct(real(v, "d30"))} on ${v.name.replace(/^Aave v3 /, "").replace(/ WETH.*$/, "")}`)) +
            `, measured over the 30 days to ${until}. These are realized rates read from the pool on-chain, so they differ from the live rate the Aave app shows on a given day.`,
        }]
      : []),
    {
      q: "What is WETH?",
      a:
        `WETH is wrapped ETH: ETH held in a token contract that issues one WETH for each ETH, so it can be used like any other token ` +
        `in lending markets and vaults. It can be unwrapped back to ETH at any time, one for one. Every vault in this report takes WETH.`,
    },
    {
      q: "Is lending ETH the same as staking ETH?",
      a:
        `No. Staking ETH helps secure Ethereum and earns the network's staking reward. Lending WETH earns interest from borrowers, and most of ` +
        `those borrowers are staking loops that borrow WETH against staked ETH. This report measures lending, plus a few loops in their own section; it does not measure staking.`,
    },
    {
      q: "Where does ETH lending yield come from?",
      a:
        `Mostly from staking loops. Borrowers post staked ETH (wstETH, weETH, cbETH) as collateral, borrow WETH, stake it again and repeat. ` +
        `They pay interest as long as the staking reward is higher than the borrow rate, which is why WETH lending rates in ${month} stayed close to ` +
        `${pct(avg30)} on the largest vaults.`,
    },
    ...(base.length
      ? [{
          q: "Where can I earn yield on ETH on Base?",
          a:
            `On Base, the highest WETH lending rate in ${month} outside the high-utilization vaults was ${pct(real(base[0], "d30"))} a year, on ` +
            `${base[0].name} (${base[0].venue}). ${base.length > 1 ? `${base[1].name} paid ${pct(real(base[1], "d30"))}. ` : ""}` +
            `Rates are realized over the 30 days to ${until} and paid in ETH.` +
            (clearstar && base.slice(0, 2).some((v) => onClearstar.includes(v))
              ? ` Note that ${list(base.slice(0, 2).filter((v) => onClearstar.includes(v)).map((v) => v.name))} ${base.slice(0, 2).filter((v) => onClearstar.includes(v)).length > 1 ? "allocate" : "allocates"} to ${clearstar.name}, which was at 100% utilization in late November, affecting immediate withdrawals.`
              : ""),
        }]
      : []),
    {
      q: "Are reward tokens included in these ETH rates?",
      a:
        `No, with one exception. Rates here are what the vault itself paid, in ETH. Reward tokens from programs such as Merkl arrive separately ` +
        `and are listed in their own section. Harvest vaults are the exception: they convert rewards back into ETH inside the vault, so their ` +
        `rates already include them.`,
    },
    {
      q: "How often is the ETH Yield Report updated?",
      a: `Monthly. This is the ${month} edition, covering ${month30} to ${until}, with 90-day figures from ${dayLabel(r.period.start)} for context.`,
    },
  ];
  const ld = [
    breadcrumbSchema([
      { name: "Home", url: SITE_URL },
      { name: "ETH", url: `${SITE_URL}/eth` },
      { name: `ETH Yield Report - ${month}`, url: URL },
    ]),
    articleSchema({
      title: `ETH Yield Report - ${month} Ranking`,
      description: `Realized ETH yield on ${all.length} WETH vaults across ${r.venues.join(", ")}, measured from on-chain share prices over the 30 days to ${until}.`,
      url: URL,
      datePublished: "2026-12-01",
      dateModified: "2026-12-01",
      image: `${URL}/opengraph-image`,
    }),
    reportDatasetSchema({
      name: `WETH vault realized yield, ${month}`,
      description: `Daily on-chain share prices and realized 7, 30 and 90-day APY, in ETH, for ${all.length} WETH vaults on ${r.venues.join(", ")}.`,
      url: URL,
      dateModified: "2026-12-01",
      temporalCoverage: `${r.period.start}/${r.period.end}`,
      keywords: ["ETH", "WETH", "ETH yield", "ETH lending", "WETH APY", "DeFi", "Morpho", "Aave", "Euler", "Harvest", "IPOR Fusion"],
      sources: ["https://app.morpho.org", "https://app.aave.com", "https://app.euler.finance", "https://app.harvest.finance", "https://app.ipor.io", "https://app.merkl.xyz", "https://defillama.com/yields"],
      distribution: [
        { format: "application/json", url: `${URL}.json` },
        { format: "text/markdown", url: `${URL}.md` },
      ],
    }),
  ];
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
  };
  const harvestCount = all.filter((v) => v.venue === "Harvest").length;

  return (
    <div className="uni-hub-test uh-page ae ld usdc-ld uyr">
      <DocsRails toc={TOC} token="ETH" assetName="ETH" appUrl={APP_URL} />

      <nav className="uni-hub-crumbs" aria-label="Breadcrumb">
        <HomeCrumb />
        <span className="uni-hub-crumbs-sep" aria-hidden="true">›</span>
        <Link href="/eth">ETH</Link>
        <span className="uni-hub-crumbs-sep" aria-hidden="true">›</span>
        <span className="uni-hub-crumbs-current">ETH Yield Report</span>
      </nav>

      <div className="uni-hub-hero uh-hero">
        <div className="uh-titlerow">
          <span className="uni-hub-hero-icon" aria-hidden="true">
            <AssetIcon asset="ETH" size={44} priority />
          </span>
          <h1 className="uni-hub-h1">ETH Yield Report - {month} Ranking</h1>
        </div>
        <p className="uh-answer">
          {has ? (
            <>
              <span className="uyr-intro-p">
                Lending ETH is the simplest way to earn on it without selling it. Every vault quotes a rate, and what
                depositors actually earned is often a different number.
              </span>
              <span className="uyr-intro-p">
                {`For this report we went through the ${all.length} most popular and best-performing WETH vaults on ${platforms}, ` +
                  `and followed each vault's on-chain share price day by day, to show where ETH really earned the most in ${month}.`}
              </span>
            </>
          ) : (
            `We measured the realized ETH yield of WETH vaults on ${platforms} from their on-chain share prices.`
          )}
        </p>
        <div className="ae-hero-ctas">
          <a className="ae-btn" href={APP_URL} target="_blank" rel="noopener noreferrer">
            Open ETH vaults on Harvest
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="ae-btn-ext"><path d="M5 11 11 5M6 5h5v5" /></svg>
          </a>
          <a className="ae-btn-ghost" href="#ranking">
            See the ranking <span aria-hidden="true"> ↓</span>
          </a>
        </div>
      </div>

      <section className="uh-summary" aria-labelledby="summary">
        <h2 className="uh-summary-h" id="summary">
          Summary
        </h2>
        {/* Grab-and-go findings: each bullet names one product with its network,
            platform and figure, so it still makes sense when lifted alone. */}
        <ul className="uh-findings">
          {findings.map((f) => (
            <li key={f.label}>
              <span className="uyr-k">{f.label}:</span>{" "}
              {f.rate.split(/(\d[\d.]*%)/).map((t, i) => (i === 1 ? <strong key={i}>{t}</strong> : t))}, {f.name}{" "}
              {f.tail ? <span className="uyr-tail">({f.tail})</span> : null}
            </li>
          ))}
        </ul>
      </section>
      {/* The one date reference for the whole report, outside the summary box. */}
      <p className="uh-updated uyr-dateline" data-dateline="">
        All rates are in ETH and cover the 30 days to {until}. Published by Harvest Finance and updated monthly.{" "}
        <a href="#methodology">How we measured them</a> and <a href="#definitions">what the terms mean</a> are further down.
      </p>

      <Block
        id="ranking"
        eyebrow="Ranking"
        title={`ETH vaults above ${floor}, ranked by realized 30-day yield`}
        asOf={r.asOf}
        lead={[
          `These are the ${core.length} WETH vaults holding more than ${floor} each, from ${coreBig.name} with ` +
            `${usd(coreBig.tvl_usd_now)} in deposits down to ${coreSmall.name} with ${usd(coreSmall.tvl_usd_now)}.`,
          `This is where most lent ETH actually sits, so their rates are the closest thing to a market rate. The table ` +
            `ranks them by what a deposit earned in ETH over the last 30 days, with the 90-day figure beside it.`,
        ]}
      >
        {has ? <VaultRanking asset={ASSET} rows={core} title={`ETH vaults above ${floor}`} /> : null}
        {has ? (
          <Conclusion
            big={<>The average ETH lending rate across the largest vaults was <strong>{pct(avg30)}</strong> over the 30 days to {until}.</>}
            points={[
              <>The best-paying large ETH vault was <strong>{coreHi.name}</strong> ({at(coreHi)}) at {pct(real(coreHi, "d30"))}{coreTies.length ? <>, level with <strong>{coreTies.map((v) => v.name).join(", ")}</strong></> : null}.</>,
              <>The largest ETH market, <strong>{coreBig.name}</strong> with {usd(coreBig.tvl_usd_now)} in deposits, paid {pct(real(coreBig, "d30"))}.</>,
              <>The lowest rate among large ETH vaults was {pct(real(coreLo, "d30"))}, on <strong>{coreLo.name}</strong> ({at(coreLo)}).</>,
              ...(coreMorpho.length && aaveBig
                ? [<>The {coreMorpho.length} large Morpho vaults paid {list(coreMorpho.map((v) => pct(real(v, "d30"))))}, about {((Math.min(...coreMorpho.map((v) => real(v, "d30") ?? 0)) - (real(aaveBig, "d30") ?? 0))).toFixed(1)} to {((Math.max(...coreMorpho.map((v) => real(v, "d30") ?? 0)) - (real(aaveBig, "d30") ?? 0))).toFixed(1)} points more than Aave&rsquo;s main ETH market.</>]
                : []),
              <>ETH lending rates {Math.abs(avg30 - avg90) < 0.1 ? "held steady" : avg30 > avg90 ? "rose" : "fell"} during the period: the deposit-weighted average was {pct(avg30)} over 30 days against {pct(avg90)} over 90 days.</>,
              <>A realistic ETH yield on a vault holding more than {floor} was {pct(real(coreLo, "d30"))} to {pct(real(coreHi, "d30"))} a year, in ETH. Rates well above that came from high utilization or leverage.</>,
            ]}
          />
        ) : null}
        <p className="uh-note">
          A realized rate is what the vault&rsquo;s share price actually did, annualized: see{" "}
          <a href="#definitions">Definitions</a> and <a href="#methodology">the method</a>.
        </p>
        <p className="uh-note">
          Most of the Morpho ETH vaults here lend into the same wstETH market on Morpho, so they move together: read
          them as one signal, not several.
        </p>
      </Block>

      <Block
        id="smaller-vaults"
        eyebrow="Smaller vaults"
        title={`Smaller ETH vaults, under ${floor}`}
        lead={[
          `Below ${floor} sit curated Morpho and Euler vaults, and the Harvest and IPOR Fusion vaults that move WETH ` +
            `between lending markets.`,
          `Their rates are real but have been tested by less liquidity, and a single large deposit or withdrawal can move them.`,
        ]}
      >
        {has && <VaultRanking asset={ASSET} rows={smaller} title={`ETH vaults under ${floor}`} />}
        {has && small30.length ? (
          <Conclusion
            big={<>Smaller ETH vaults paid a median of <strong>{pct(smallMed)}</strong> over the 30 days to {until}, {Math.abs(smallMed - avg30).toFixed(1)} points {smallMed >= avg30 ? "above" : "below"} the large-vault average.</>}
            points={[
              <>The best-paying ETH vault under {floor} was <strong>{smallHi.name}</strong> ({at(smallHi)}) at {pct(real(smallHi, "d30"))}.</>,
              ...(hv30.length > 1
                ? [<>The {hv30.length} Harvest ETH vaults in this group paid {Math.min(...hv30).toFixed(2)}% to {Math.max(...hv30).toFixed(2)}%{Math.min(...hv30) > avg30 ? <>, each above the large-vault average of {pct(avg30)}</> : null}.</>]
                : []),
              <>{smallAbove === smaller.length ? `All ${smaller.length}` : `${smallAbove} of the ${smaller.length}`} smaller ETH vaults beat the large-vault average of {pct(avg30)}.</>,
              <>The extra yield comes with less depth: together these vaults hold {usd(smallTvl)}, against {usd(coreTvl)} in the large ones, so one big deposit or withdrawal can move the rate.</>,
            ]}
          />
        ) : null}
      </Block>

      <Block
        id="utilization-risk"
        eyebrow="Higher risk"
        title="ETH vaults with utilization risk"
        lead={[
          `${util.length} Euler vaults paid more than the market at some point in the period. In each case the reason is visible ` +
            `on-chain: borrowers had taken almost all the WETH, or the vault lends into a niche market.`,
          `A lending vault's rate rises with utilization, the share of its deposits currently lent out. Near 100% there is ` +
            `little or no WETH left for anyone who wants to withdraw.`,
        ]}
      >
        <RkCard
          asset={ASSET}
          title="Utilization-risk vaults"
          cols={[{ label: "Vault" }, { label: "30d realized", main: true }, { label: "Utilization", text: true }]}
          rows={util.map((v) => ({
            key: v.address,
            cells: [<Prod asset={ASSET} key="p" v={v} />, pct(real(v, "d30")), v.utilRange ?? "–"],
          }))}
        />
        <Conclusion
          big={<><strong>{util.length} ETH vaults</strong> ran at high utilization over the 30 days to {until}, where withdrawals can be delayed.</>}
          points={[
            ...util.map((v) => (
              <><strong>{v.name}</strong> ({at(v)}) paid {pct(real(v, "d30"))}{v.rateSource ? `: it ${v.rateSource}` : "."}</>
            )),
            <>An ETH rate far above the large-vault average of {pct(avg30)} is usually a sign of high utilization, not of a better strategy.</>,
          ]}
        />
        {clearstar && onClearstar.length ? (
          <p className="uh-note">
            {`${onClearstar.length} Harvest vaults hold their WETH in ${clearstar.name}: ${list(onClearstar.map((v) => v.name))}. ` +
              `While that vault stays at 100% utilization, the same withdrawal limit reaches them.`}
          </p>
        ) : null}
        <p className="uh-note">
          Utilization is explained in <a href="#definitions">Definitions</a>; vaults left out of the report are listed
          in <a href="#methodology">the method</a>.
        </p>
      </Block>

      {loops.length ? (
        <Block
          id="staking-loops"
          eyebrow="Different product"
          title="Leveraged ETH staking loops"
          lead={[
            `${loops.length} vaults earn ETH a different way: they borrow WETH against staked ETH and repeat the trade, so they earn ` +
              `the gap between the staking reward and the borrowing cost, several times over.`,
            `That gap can close or turn negative, and the staked token can slip against ETH, so these vaults are listed here ` +
              `and kept out of the rankings and averages above.`,
          ]}
        >
          <RkCard
            asset={ASSET}
            title="Staking loops"
            cols={[{ label: "Vault" }, { label: "30d realized", main: true }, { label: "90d realized" }]}
            rows={loops.map((v) => ({
              key: v.address,
              cells: [<Prod asset={ASSET} key="p" v={v} />, pct(real(v, "d30")), pct(real(v, "d90"))],
            }))}
          />
          <Conclusion
            big={<>Leveraged ETH staking loops paid <strong>{pct(Math.min(...loops.map((v) => real(v, "d30") ?? 0)))} to {pct(Math.max(...loops.map((v) => real(v, "d30") ?? 0)))}</strong> over the 30 days to {until}, with more ways to lose than plain lending.</>}
            points={[
              ...loops.map((v) => (
                <><strong>{v.name}</strong> ({at(v)}) paid {pct(real(v, "d30"))}{v.structure ? `: it ${v.structure}` : ""}.</>
              )),
              ...(loopNeg.length
                ? [<>{list(loopNeg.map((v) => v.name))} lost ETH over the last 7 days ({list(loopNeg.map((v) => pct(real(v, "d7"))))}), which a plain lending vault cannot do.</>]
                : []),
            ]}
          />
        </Block>
      ) : null}

      <Block
        id="rewards"
        eyebrow="Incentives"
        title="Rewards on top: Merkl campaigns and incentives"
        lead={[
          `Some vaults pay a bonus on top of their lending rate: extra tokens handed out through reward programs such as ` +
            `Merkl, usually for a few weeks at a time, to attract deposits.`,
          `These rewards arrive separately from the vault, often in a token other than ETH, so they are not part of the rates above, ` +
            `unless the vault converts them back into ETH, as Harvest vaults do. ${rewarded.length} of the ${all.length} vaults here had a campaign.`,
        ]}
      >
        <RkCard
          asset={ASSET}
          title="Vaults with reward campaigns"
          cols={[{ label: "Vault" }, { label: "Peak APR", main: true }, { label: "Reward", text: true }]}
          rows={rewarded.map((v) => ({
            key: v.address,
            cells: [
              <Prod asset={ASSET} key="p" v={v} />,
              v.merkl_peak ? `${+v.merkl_peak.apr.toFixed(2)}%` : "–",
              v.merkl_tokens.filter((x) => !/points/i.test(x)).join(", ") || "–",
            ],
          }))}
        />
        <Conclusion
          big={<>Reward campaigns ran on <strong>{rewarded.length} of the {all.length}</strong> ETH vaults during the period, and none of them changed the large-vault ranking.</>}
          points={[
            ...(rewardTop?.merkl_peak
              ? [<>The highest reward rate on a lending vault was {+rewardTop.merkl_peak.apr.toFixed(2)}% in {rewardTop.merkl_peak.token} on <strong>{rewardTop.name}</strong>, for {rewardDays(rewardTop)} days{rewardTop.rewardEligibility ? ` and ${rewardTop.rewardEligibility}` : ""}.</>]
              : []),
            ...(clearstar?.merkl_peak
              ? [<>On <strong>{clearstar.name}</strong>, USDC campaigns open to every depositor ran until October 31, so the reward part was paid in USDC, not ETH.</>]
              : []),
            <>The {harvestRewarded} Harvest vaults with rewards convert them back into ETH inside the vault, so their rates above already include them.</>,
            <>Most WETH vaults had no campaign at all, so for most depositors the lending rate was the whole yield.</>,
          ]}
        />
        <p className="uh-note">
          Source: campaign data from{" "}
          <a href="https://app.merkl.xyz/" target="_blank" rel="noopener noreferrer">
            Merkl
          </a>
          , read for each vault over the period.
        </p>
      </Block>

      <Block
        id="by-platform"
        eyebrow="By platform"
        title="ETH rates by platform, compared"
        lead={[
          `The platforms work differently. Aave runs one large shared pool per market. On Morpho and Euler, independent ` +
            `curators run their own vaults on top of shared lending markets.`,
          `Harvest and IPOR Fusion sit a layer above, placing WETH into markets like these. Here is how their lending vaults ` +
            `compare over 30 days; the staking loops are left out.`,
        ]}
      >
        <RkCard
          asset={ASSET}
          title="By platform"
          cols={[{ label: "Platform" }, { label: "Median 30d", main: true }, { label: "Range 30d" }]}
          rows={venueRows.map((v) => ({
            key: v.venue,
            cells: [
              <span key="p" className="rk-prod">
                <span className="rk-tile" aria-hidden="true">
                  <AssetIcon asset="ETH" size={20} decorative />
                </span>
                <span className="rk-prod-txt">
                  <span className="rk-name">{v.venue}</span>
                  <span className="rk-sub">{`${v.count} ${v.count === 1 ? "vault" : "vaults"} · ${usd(v.tvl)} TVL`}</span>
                </span>
              </span>,
              pct(v.med),
              v.count > 1 ? `${v.lo.toFixed(1)}–${v.hi.toFixed(1)}%` : "–",
            ],
          }))}
        />
        {venueRows.length > 1 ? (
          <Conclusion
            big={<>Median ETH lending rates by platform ran from <strong>{pct(venueLo.med)}</strong> on {venueLo.venue} to <strong>{pct(venueHi.med)}</strong> on {venueHi.venue} over the 30 days to {until}.</>}
            points={[
              ...venueRows.map((v) => (
                <>{v.count === 1 ? <>The one <strong>{v.venue}</strong> ETH lending vault paid {pct(v.med)}</> : <>The {v.count} <strong>{v.venue}</strong> ETH vaults paid a median of {pct(v.med)}, from {pct(v.lo)} to {pct(v.hi)}</>}{v.flagged ? `, with ${v.flagged} of them in the utilization-risk group` : ""}{v.loops ? `; ${v.loops} more ${v.loops === 1 ? "is a staking loop" : "are staking loops"}, reported separately` : ""}.</>
              )),
              ...(venueWide && venueWide.hi - venueWide.lo > venueHi.med - venueLo.med
                ? [<>The vault mattered more than the platform: rates on {venueWide.venue} alone spanned {(venueWide.hi - venueWide.lo).toFixed(1)} points, against {(venueHi.med - venueLo.med).toFixed(1)} points between the platform medians.</>]
                : []),
            ]}
          />
        ) : null}
      </Block>

      <Block
        id="share-price"
        eyebrow="History"
        title="ETH vault share price history, indexed to 100"
        lead={`Daily share price of the ${core.length} vaults above ${floor}, in ETH, indexed to 100 on ${dayLabel(r.period.start)}. A steeper line earned more.`}
      >
        {has && (
          <SharePriceChart
            rows={core.map((v) => ({ id: v.address, name: v.name, chain: v.chain, series: v.series }))}
          />
        )}
      </Block>

      <Block id="faq" eyebrow="Questions" title={`ETH yield questions, answered for ${month}`}>
        <div className="uh-faq">
          {faq.map((x, i) => (
            <details className="uh-faq-item" key={x.q} open={i === 0}>
              <summary className="uh-faq-q">
                <span>{x.q}</span>
                <svg className="uh-faq-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <p className="uh-faq-a">{x.a}</p>
            </details>
          ))}
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
        {ld.map((x, i) => (
          <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(x) }} />
        ))}
      </Block>

      <Block
        id="methodology"
        eyebrow="Method"
        title="How we measured ETH yield"
        lead="Every rate in this report comes from reading each vault's share price on-chain once a day, not from the APY a platform publishes."
      >
        <p>
          For each day in the period we took the last block at or before 00:00 UTC and read the vault&rsquo;s share
          price at that block.
        </p>
        <p>
          The call is <code>convertToAssets</code> on ERC-4626 vaults (Morpho, Euler, IPOR Fusion),{" "}
          <code>getPricePerFullShare</code>{" "}on Harvest vaults, and the reserve&rsquo;s normalized income on Aave v3,
          which plays the same role there.
        </p>
        <p>
          Realized APY over a window is the growth of that value, annualized over 365 days:{" "}
          <code>APY = (price_end / price_start) ^ (365 / days) - 1</code>. It is after vault fees and before any reward
          paid outside the vault.
        </p>
        <p>
          Every vault here takes WETH, so every rate is in ETH. ETH itself fell from about $2,467 to about $1,655 over
          the period, so in dollars every deposit here lost value; the rates measure only what the vault added in ETH.
        </p>
        <p>
          The 30-day window runs from {month30} to {until}, and the 90-day window from {period}. Readings were taken on{" "}
          {list(r.chains)}.
        </p>
        <p>
          We chose up to five of the largest open WETH vaults by deposits on each platform, on {list(r.chains)}, on{" "}
          {r.asOf}. Vaults whose deposit token is a staked ETH token (stETH, wstETH, weETH) are not WETH vaults and
          are left out, as are deprecated, frozen and test vaults.
        </p>
        <p>
          On that rule, three Euler vaults hit by the Stream Finance collapse were left out, as was an Euler vault that
          lent nothing during the period. Accountable has no ETH vaults. One IPOR Fusion vault is listed through the
          Harvest vault that holds most of it, and a Harvest vault that is also listed on IPOR Fusion appears once.
        </p>
        <p>
          The 30-day results were checked against a second source: DefiLlama for Aave (within 0.02 points), the
          Morpho API, the Harvest subgraph (within 0.01 points) and IPOR&rsquo;s own history (within 0.02 points for
          the days it covers).
        </p>
        <p>
          For the Euler vaults, DefiLlama differed by up to 0.9 points, because it samples the rate once a day and
          misses short utilization spikes that the share price includes.
        </p>
        <p>
          These figures will not match the APY shown in an app on a given day, and they are not meant to. An app
          usually shows the rate a vault is paying right now; this report shows what a deposit earned.
        </p>
        <p>
          Where a vault&rsquo;s share price moved in a single one-off step that is not recurring yield, that step is
          left out of its rate. This applied to one vault in this edition, and only to its 90-day figure.
        </p>
        <p>
          Staking loops are read the same way, but their share price also moves with the price of the staked token
          against ETH and with the cost of borrowing, so they are kept out of the rankings and averages.
        </p>
        <h3 id="sources">Sources</h3>
        <ul className="uh-venues">
          <li>Share prices: read directly from each vault contract through public RPC nodes, at the addresses in <a href="#addresses">Contract addresses</a>.</li>
          <li>Deposits and vault lists: each platform&rsquo;s own API ({platforms}).</li>
          <li>Cross-check of 30-day rates: each platform&rsquo;s API, the Harvest subgraph or <a href="https://defillama.com/yields" target="_blank" rel="noopener noreferrer">DefiLlama</a>.</li>
          <li>Reward campaigns: <a href="https://app.merkl.xyz/" target="_blank" rel="noopener noreferrer">Merkl</a>.</li>
        </ul>
        <h3 id="about">About this report</h3>
        <p>
          Published by <Link href="/about">Harvest Finance</Link>, which has run on-chain yield vaults since 2020 and
          indexes vault contracts with its own indexer. Site-wide rules for how rates are collected are in the{" "}
          <Link href="/methodology">methodology</Link> and the <Link href="/risk-framework">risk framework</Link>.
        </p>
        <p>
          Data read to {until}. The report is updated monthly, and each edition keeps its own address; all editions
          are listed on <Link href="/research">Research</Link>. To report an error, use the{" "}
          <Link href="/contact">contact page</Link>.
        </p>
        <p>
          Cite as: Harvest Finance, &ldquo;ETH Yield Report - {month} Ranking&rdquo;, {URL}. The data is free to reuse
          under CC BY 4.0.
        </p>
      </Block>

      <Block
        id="definitions"
        eyebrow="Glossary"
        title="Definitions used in this report"
        lead="The terms the tables and conclusions rely on, each in one or two sentences."
      >
        <dl className="uyr-defs">
          <dt id="def-realized">Realized rate (realized APY)</dt>
          <dd>What a deposit actually earned over a window, measured from the change in the vault&rsquo;s share price and expressed as a yearly rate. It looks backward, unlike the live APY an app shows.</dd>
          <dt id="def-weth">WETH</dt>
          <dd>Wrapped ETH: one token per ETH, exchangeable back to ETH one for one, so it works in lending markets and vaults.</dd>
          <dt id="def-share-price">Share price</dt>
          <dd>How much WETH one share of a vault is worth. It rises as the vault earns, so its growth is the vault&rsquo;s yield in ETH after fees.</dd>
          <dt id="def-tvl">TVL (deposits)</dt>
          <dd>Total value locked: the WETH currently deposited in the vault, in dollars, read on {r.asOf}.</dd>
          <dt id="def-avg">Large-vault average</dt>
          <dd>The average 30-day rate of the vaults holding more than {floor}, weighted by deposits, so a vault with ten times the ETH counts ten times as much.</dd>
          <dt id="def-utilization">Utilization</dt>
          <dd>The share of a lending vault&rsquo;s deposits currently lent out. High utilization raises the rate and leaves less WETH available to withdraw.</dd>
          <dt id="def-loop">Staking loop</dt>
          <dd>A strategy that posts staked ETH as collateral, borrows WETH, stakes it and repeats, earning the staking reward minus the borrow rate several times over.</dd>
          <dt id="def-lst">Staked ETH token</dt>
          <dd>A token for ETH that is staked and earning the network reward, such as stETH, wstETH, weETH, cbETH or rETH.</dd>
          <dt id="def-curator">Curator</dt>
          <dd>The independent team that decides where a Morpho or Euler vault lends.</dd>
          <dt id="def-rewards">Reward campaign</dt>
          <dd>Extra tokens paid to depositors for a limited time, usually through Merkl, on top of the vault&rsquo;s own rate.</dd>
        </dl>
      </Block>

      <Block
        id="limitations"
        eyebrow="Disclosure"
        title="Disclosure: what to keep in mind"
        lead={`Harvest Finance publishes this report and also operates ${harvestCount} of the vaults in it, so here is how we kept the comparison even, and where its edges are.`}
      >
        <p>
          Harvest vaults are measured exactly like every other vault here, from the same daily on-chain share-price
          readings, and every table is sorted on that figure alone.
        </p>
        <p>
          Anyone can repeat the measurement from the contract addresses listed at the end of this page. The Harvest
          WETH Autopilot holds most of two other Harvest vaults, so their deposits overlap with it.
        </p>
        <ul className="uh-venues">
          <li>Vaults were chosen by their size today, so vaults that shrank or closed during the period are less likely to appear.</li>
          <li>Reward rates are listed as the campaigns published them and are not added to any vault&rsquo;s rate; Aave Merit rewards for the period could not be checked.</li>
          <li>Every large Morpho ETH vault is on Ethereum: the largest Morpho WETH vault on Base held about $3M, and neither Morpho nor Euler had a WETH vault of any size on Arbitrum.</li>
        </ul>
      </Block>

      <Block
        id="addresses"
        eyebrow="Reference"
        title="Contract addresses of every vault"
        lead="The on-chain address of each vault measured in this report, on the network it runs on. Every rate here can be reproduced by reading the share price at that address."
      >
        <p className="uyr-files">
          The same report for machines: <a href={`${REPORT_PATH}.json`}>JSON dataset</a> (every vault with its daily
          share price) and <a href={`${REPORT_PATH}.md`}>Markdown version</a>.
        </p>
        <VaultContracts
          asset={ASSET}
          title="Vault contracts"
          rows={[...all]
            .sort((a, b) => a.venue.localeCompare(b.venue) || a.name.localeCompare(b.name))
            .map((v) => ({ address: v.address, name: v.name, chain: v.chain, venue: v.venue, href: product(v), explorer: explorer(v) }))}
        />
      </Block>
      <aside className="uyr-disclaimer" aria-label="Disclaimer">
        <p>
          <strong>Not financial advice.</strong> This report is for information only. It describes what ETH vaults paid
          in the past, which says nothing certain about what they will pay next, and it is not a recommendation to
          deposit anywhere.
        </p>
        <p>
          Every figure comes from open, on-chain data: the daily share price of each vault, read from the contract
          addresses listed above. Anyone can read the same contracts and check the numbers for themselves.
        </p>
      </aside>
      <LeaveGuard scope=".uyr" />
    </div>
  );
}
