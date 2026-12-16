// The report as Markdown, served at /research/usdc-yield-report-december-2026.md
// next to its HTML page (same data file, same ranking).
import { REPORTS, reportMarkdown } from "@/lib/yield-report";

export const dynamic = "force-static";

export function GET() {
  return new Response(reportMarkdown(REPORTS.usdcDec), { headers: { "content-type": "text/markdown; charset=utf-8" } });
}
