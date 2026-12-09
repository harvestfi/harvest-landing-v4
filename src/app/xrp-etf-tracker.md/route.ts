// /xrp-etf-tracker as Markdown, next to its HTML page (same data file, same figures).
import { SITE_URL } from "@/lib/constants";
import { xrpEtfMarkdown } from "@/lib/xrp-etf";

export const dynamic = "force-static";

export function GET() {
  return new Response(xrpEtfMarkdown(SITE_URL), { headers: { "content-type": "text/markdown; charset=utf-8" } });
}
