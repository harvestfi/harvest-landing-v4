// The dataset behind /xrp-etf-tracker: per-fund holdings, daily flows with sources, totals.
import { SITE_URL } from "@/lib/constants";
import { xrpEtfJson } from "@/lib/xrp-etf";

export const dynamic = "force-static";

export function GET() {
  return Response.json(xrpEtfJson(SITE_URL));
}
