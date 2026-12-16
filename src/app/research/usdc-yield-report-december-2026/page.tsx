// USDC Yield Report, December 2026 edition (30 days to December 15; 90-day
// context from September 16). Published mid-month. The page is shared by every
// edition (components/usdc-yield-report.tsx); this file holds only what was
// specific to this period, from the venue research files in
// seoairesearch/usdc-yield-report-2026-12/data.
import { REPORTS } from "@/lib/yield-report";
import { UsdcYieldReport, usdcReportMetadata, type UsdcEdition } from "@/components/usdc-yield-report";

const CFG = REPORTS.usdcDec;

const ED: UsdcEdition = {
  topTen: true,
  topTenNote: () => (
    <>
      Realized over the past 30 days. Before participating:{" "}
      <a href="#utilization-risk">utilization risk</a> and <a href="#credit-vaults">withdrawal queues</a>.
    </>
  ),
  description:
    "Where did USDC earn the most in December 2026? 29 vaults on Morpho, Aave, Euler and Harvest, ranked by the " +
    "yield they really paid, not the APY they advertise.",
  intro: (f) => [
    <>
      We analysed {f.vaults} USDC yield sources across popular onchain credit venues and aggregators.{" "}
      <strong>Among the large vaults, Aave&rsquo;s Arbitrum market paid the top rate in December 2026: {f.apy("Aave v3 Arbitrum USDC (native)")}.</strong>{" "}
      Smaller vaults went as high as {f.apy("USDC 40 Acres")}, though getting your money out can take longer.
    </>,
  ],
  summary: (f) => [
    [
      "Top large vault",
      <>
        Aave v3 on Arbitrum paid <strong>{f.apy("Aave v3 Arbitrum USDC (native)")}</strong>, the most of the {f.large}{" "}
        USDC vaults above $10M.
      </>,
    ],
    [
      "Biggest market",
      <>
        Aave v3 on Ethereum holds {f.tvl("Aave v3 Ethereum Core USDC")} in USDC and paid{" "}
        <strong>{f.apy("Aave v3 Ethereum Core USDC")}</strong>.
      </>,
    ],
    [
      "Leading smaller vault",
      <>
        Harvest&rsquo;s Bitcoin Dollar USDC vault on Ethereum paid{" "}
        <strong>{f.apy("USDC Bitcoin Dollar USDC (IPOR)")}</strong>. It is small (
        {f.tvl("USDC Bitcoin Dollar USDC (IPOR)")}) and can lose money in some weeks.
      </>,
    ],
    [
      "Highest rate",
      <>
        USDC 40 Acres on Base paid <strong>{f.apy("USDC 40 Acres")}</strong>, but withdrawals can be delayed.
      </>,
    ],
    [
      "Credit vaults",
      <>
        Morini FXArbUSDTRY on Ethereum paid <strong>{f.apy("Morini FXArbUSDTRY")}</strong>. Withdrawals go through a queue.
      </>,
    ],
  ],
  rankingNote: [
    "The four Morpho vaults on Base lend into many of the same markets, so they move together: read them as one signal about Base, not four.",
    "They also lost large deposits in late November and early December: Grove x Steakhouse fell from about $520M to $128M. That pushed Base rates up for single days; the 30-day figures smooth those spikes out.",
  ],
  smallerLead:
    "Aave's smaller markets (Lido Prime and Horizon RWA), curated Euler vaults lending against real-world-asset " +
    "collateral, and Harvest and IPOR Fusion vaults that move deposits between lending markets.",
  btcdPoints: [
    ["What it does", <>this Harvest vault autocompounds Bitcoin Dollar USDC, an IPOR Fusion vault curated by BTCD Labs.</>],
    ["Where the yield comes from", <>not lending. In November, about 92% of the IPOR vault was a Morpho position that holds staked Bitcoin Dollar (wsBTCD) and owes WBTC.</>],
    ["Risk", <>the share price moves both ways. Over the 90 days, its 7-day rate ranged from -6.97% to 38.83% a year.</>],
    ["Size", <>about $17K in the Harvest vault on December 15, and about $908K in the IPOR vault under it on December 16.</>],
  ],
  rewardPoints: [
    <>On <strong>Aave v3 Base USDC</strong>, three USDC campaigns (October 14 to November 11) were open only to Jumper bridge users or to new deposits.</>,
    <>On <strong>Steakhouse High Yield USDC Edition</strong>, MORPHO and USDC rewards went to Coinbase app depositors only; a new MORPHO campaign runs to December 20.</>,
  ],
  excluded:
    "Euler vaults that Euler has marked deprecated were left out on that rule, including TelosC Stream (eUSDC-64), " +
    "which holds about $14.4M but has been stuck at 100% utilization since the Stream Finance collapse. Vaults no longer earning interest on December 15 were left out too.",
  crossCheck: [
    "The December 9 reading of the 30-day results was checked against each platform’s API or DefiLlama. Morpho matched exactly. Aave and Harvest agreed within 0.3 percentage points (Aave’s small Horizon market within 0.43), and the two largest Euler vaults within 0.3.",
    "Euler vaults whose rate swings with utilization differ more, because DefiLlama averages daily spot rates while this report compounds the share price.",
    "IPOR Fusion and Accountable share prices were re-read on a second RPC node and matched each platform’s API.",
    "The days from December 10 to 15 were added with the same on-chain method.",
  ],
  steps: "one vault",
  overlap: "Two of the Harvest vaults hold mostly liquidity placed by the Harvest Autopilot, so their deposits overlap with it.",
  limits: [
    "This edition is published mid-month: its 30-day window ends on December 15, not at the end of the month.",
    "Deposits and utilization are as of December 15. USDC Base USDC Lending Optimizer (IPOR) is the exception, shown as of December 9: almost all of its deposits left on December 10, and a share-price step that day would distort its rate.",
    "Base Morpho vaults showed a displayed APY of about 12.5% on December 9 after large withdrawals; over the 30 days to December 15 they paid 3.4% to 4.5%.",
    "Arbitrum has few entries because few USDC vaults there are large: outside Aave, no platform had one above $10M.",
  ],
};

export const generateMetadata = () => usdcReportMetadata(CFG, ED);

export default function Page() {
  return <UsdcYieldReport cfg={CFG} ed={ED} />;
}
