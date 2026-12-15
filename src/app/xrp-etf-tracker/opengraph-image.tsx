import { ogImageResponse, loadOgFonts, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-template";
import { loadXrpEtf, xrpEtfSummary, usdShort, flowStr, xrpShort } from "@/lib/xrp-etf";

export const dynamic = "force-static";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "XRP ETF Tracker: total assets, XRP held and the latest net flow of the US spot XRP ETFs";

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
        // The day's flow only when every fund has reported it.
        ...(d.reported && (d.reported.fundsCovered?.length ?? d.etfs.length) >= d.etfs.length
          ? [{
              // Say how many funds the day covers when some have not published.
              label: (d.reported.fundsCovered?.length ?? d.etfs.length) < d.etfs.length ? `Net flow (${d.reported.fundsCovered?.length} of ${d.etfs.length} funds)` : "Net flow (24h)",
              value: flowStr(d.reported.dailyNetFlowUsd),
              accent: true,
            }]
          : []),
      ],
      footer: "harvest.finance/xrp-etf-tracker",
    },
    fonts,
  );
}
