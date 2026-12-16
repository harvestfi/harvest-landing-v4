// USDC Yield Report, November 2026 edition (30 days to November 23).
// The page itself is shared by every edition (components/usdc-yield-report.tsx);
// this file holds only what was specific to this month.
import { REPORTS } from "@/lib/yield-report";
import { UsdcYieldReport, usdcReportMetadata, type UsdcEdition } from "@/components/usdc-yield-report";

const CFG = REPORTS.usdc;

const ED: UsdcEdition = {
  rankingNote:
    "The four largest Morpho vaults on Base lend into many of the same markets, so they move together: read them as " +
    "one signal about Base, not four.",
  smallerLead:
    "Aave's smaller markets (Lido Prime and Horizon RWA), curated Euler vaults lending against real-world-asset " +
    "collateral, and Harvest and IPOR Fusion vaults that move deposits between lending markets.",
  btcdNote: (since) => (
    <>
      this Harvest vault autocompounds the IPOR Fusion vault Bitcoin Dollar USDC, curated by BTCD Labs. That vault does
      not lend USDC. About 92% of it is a position on Morpho that holds staked Bitcoin Dollar (wsBTCD) and owes WBTC, so
      its share price moves both ways. It launched on September 11, so it has no 90-day figure yet; since launch it has
      paid {since} a year.
    </>
  ),
  rewardPoints: [
    <>On <strong>Aave v3 Base USDC</strong>, three USDC campaigns were open only to Jumper bridge users or to new deposits.</>,
    <>On <strong>Steakhouse High Yield USDC Edition</strong>, MORPHO and USDC rewards went to Coinbase app depositors only.</>,
  ],
  excluded:
    "Five Euler vaults were left out on that rule: four that Euler has marked deprecated, three of them carrying bad " +
    "debt from the Stream Finance collapse that is not yet written off, and one frozen with withdrawals switched off.",
  crossCheck:
    "The 30-day results for Morpho, Aave, Euler and Harvest vaults were checked against each platform’s API or " +
    "DefiLlama and agreed within 0.3 percentage points. IPOR Fusion and Accountable share prices were re-read on a " +
    "second RPC node and matched each platform’s API for the days it covers.",
  steps: "one vault",
  overlap: "Two of the Harvest vaults hold mostly liquidity placed by the Harvest Autopilot, so their deposits overlap with it.",
  limits: [
    "Arbitrum has few entries because few USDC vaults there are large: outside Aave, none of the platforms had one above about $1.3M.",
  ],
};

export const generateMetadata = () => usdcReportMetadata(CFG);

export default function Page() {
  return <UsdcYieldReport cfg={CFG} ed={ED} />;
}
