// The dataset behind the report, served at /research/usdc-yield-report-december-2026.json:
// every vault, its rates and its daily share price.
import { REPORTS, reportJson } from "@/lib/yield-report";

export const dynamic = "force-static";

export function GET() {
  return Response.json(reportJson(REPORTS.usdcDec));
}
