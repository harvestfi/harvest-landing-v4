import { ogImageResponse, loadOgFonts, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-template";
import { REPORTS, reportOg } from "@/lib/yield-report";

export const dynamic = "force-static";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "USDC Yield Report by Harvest Finance";

export default async function Og() {
  const fonts = await loadOgFonts();
  return ogImageResponse(reportOg(REPORTS.usdcDec), fonts);
}
