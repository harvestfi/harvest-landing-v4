// /research: every edition of the monthly yield reports, newest first.
// Each edition keeps its own dated address; this page is the archive that ties
// them together, so the series reads as one consistent body of work.
import type { Metadata } from "next";
import Link from "next/link";
import fs from "node:fs";
import path from "node:path";
import { AssetIcon } from "@/components/token-icons";
import { HomeCrumb } from "@/components/home-crumb";
import { REPORTS, reportCard } from "@/lib/yield-report";
import { breadcrumbSchema } from "@/lib/jsonld";
import { SITE_NAME, SITE_URL } from "@/lib/constants";
import "../_styles/asset-hub.css";
import "../_styles/usdc-hub.css";
import "../_styles/asset-editorial.css";
import "../_styles/asset-ld.css";
import "../_styles/usdc-yield-report.css";

const URL = `${SITE_URL}/research`;
const TITLE = "DeFi Yield Reports by Harvest Finance";
const DESCRIPTION =
  "Monthly reports on what DeFi vaults actually paid, measured from on-chain share prices: USDC and ETH yield rankings across Morpho, Aave, Euler, Harvest and IPOR Fusion.";

export const metadata: Metadata = {
  title: { absolute: `${TITLE} | Harvest Finance` },
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL, siteName: SITE_NAME, type: "website" },
  alternates: { canonical: URL },
};

const pct = (x?: number | null) => (x == null ? "–" : `${x.toFixed(2)}%`);

export default function ResearchPage() {
  const editions = Object.values(REPORTS)
    .filter((c) => fs.existsSync(path.join(process.cwd(), "data", c.dataFile)))
    .map(reportCard)
    .sort((a, b) => b.asOfIso.localeCompare(a.asOfIso) || a.asset.localeCompare(b.asset));

  const ld = [
    breadcrumbSchema([
      { name: "Home", url: SITE_URL },
      { name: "Research", url: URL },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: TITLE,
      description: DESCRIPTION,
      url: URL,
      publisher: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: SITE_NAME, url: SITE_URL },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: editions.map((e, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: e.title,
          url: `${SITE_URL}${e.path}`,
        })),
      },
    },
  ];

  return (
    <div className="uni-hub-test uh-page ae ld usdc-ld uyr uyr-index">
      <nav className="uni-hub-crumbs" aria-label="Breadcrumb">
        <HomeCrumb />
        <span className="uni-hub-crumbs-sep" aria-hidden="true">›</span>
        <span className="uni-hub-crumbs-current">Research</span>
      </nav>

      <div className="uni-hub-hero uh-hero">
        <h1 className="uni-hub-h1">DeFi yield reports</h1>
        <p className="uh-answer">
          <span className="uyr-intro-p">
            Every month we measure what DeFi vaults actually paid, from each vault&rsquo;s on-chain share price, and
            publish the result as a dated edition.
          </span>
          <span className="uyr-intro-p">
            Each edition keeps its own address, so every past ranking stays available exactly as it was published.
          </span>
        </p>
      </div>

      <section className="uh-block" aria-labelledby="editions">
        <p className="rp-eyebrow">Editions</p>
        <h2 id="editions">All reports, newest first</h2>
        <ul className="uyr-editions">
          {editions.map((e) => (
            <li key={e.path}>
              <Link href={e.path} className="uyr-edition">
                <span className="uyr-edition-ico" aria-hidden="true">
                  <AssetIcon asset={e.asset} size={32} decorative />
                </span>
                <span className="uyr-edition-txt">
                  <span className="uyr-edition-t">{e.title}</span>
                  <span className="uyr-edition-s">
                    {`${e.period} · ${e.vaults} vaults on ${e.platforms.join(", ")}`}
                  </span>
                  <span className="uyr-edition-s">
                    {`Large-vault average ${pct(e.avg30)}`}
                    {e.best ? ` · best large vault ${e.best.name} at ${pct(e.best.apy)}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {ld.map((x, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(x) }} />
      ))}
    </div>
  );
}
