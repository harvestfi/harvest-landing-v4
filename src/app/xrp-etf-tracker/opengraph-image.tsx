import { ogImageResponse, loadOgFonts, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-template";
import { loadXrpEtf, xrpEtfSummary, usdShort, flowStr, xrpShort } from "@/lib/xrp-etf";

export const dynamic = "force-static";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "XRP ETF Tracker by Harvest Finance";

export default async function Og() {
  const fonts = await loadOgFonts();
  const d = loadXrpEtf();
  const s = xrpEtfSummary(d);
  const date = new Date(`${d.asOf}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  return ogImageResponse(
    {
      brand: "Harvest",
      eyebrow: `XRP ETF Tracker · ${date}`,
      headline: "XRP ETF flows, holdings and AUM",
      sub: `All ${d.etfs.length} US spot XRP ETFs (${s.byAum.map((e) => e.ticker).join(", ")}), from each issuer's own data.`,
      stats: [
        { label: "Total assets", value: usdShort(s.totalAum) },
        { label: "XRP held", value: xrpShort(s.totalXrp) },
        ...(d.reported ? [{ label: "Net flow (24h)", value: flowStr(d.reported.dailyNetFlowUsd), accent: true }] : []),
      ],
      footer: "harvest.finance/xrp-etf-tracker",
    },
    fonts,
  );
}
