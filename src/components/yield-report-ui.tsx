// Shared building blocks of the monthly yield reports (/research/<asset>-yield-report-<month>):
// the data types, formatters, links out to each platform, and the hub-styled
// cards every report section is made of. Each report page keeps its own copy
// and conclusions; only the structure lives here. Styles: usdc-yield-report.css
// (class prefix uyr-, shared by every asset's report).
import fs from "node:fs";
import path from "node:path";
import { AssetIcon, ChainIcon } from "@/components/token-icons";
import { RankTable } from "@/components/rank-table";
import type { EdRow } from "@/lib/editorial-hub";

export type Apy = { d7?: number; d30?: number; d90?: number };
export type Vault = {
  name: string;
  venue: string;
  chain: string;
  curator?: string;
  address: string;
  tvl_usd_now?: number;
  realized_apy: Apy;
  /** Same, with a one-off share-price jump removed (not recurring yield). */
  realized_apy_ex_step?: Apy;
  rolling7d?: { min?: number; median?: number; max?: number };
  merkl?: { had_rewards_in_period?: boolean };
  merkl_tokens: string[];
  merkl_in_share_price: boolean;
  /** Highest-APR reward campaign that overlapped the period. */
  merkl_peak?: { apr: number; start: string; end: string; token?: string };
  rewardEligibility?: string;
  tier: "core" | "smaller" | "utilization" | "credit" | "loop";
  /** Credit vaults: what the vault is, and how withdrawals work. */
  structure?: string;
  exit?: string;
  exitShort?: string;
  utilRange?: string;
  rateSource?: string;
  withdrawal?: string;
  note?: string;
  series: [string, number][];
};
export type Report = {
  period: { start: string; end: string; days: number };
  asOf: string;
  asOfIso: string;
  venues: string[];
  chains: string[];
  tvlFloorUsd: number;
  vaults: Vault[];
};

// Accountable names its pages by strategy contract, not by the share token the
// report reads. Each pair was read from the vault's on-chain strategy().
const ACCOUNTABLE_PAGES: Record<string, string> = {
  "0x99351baed3d8ab544ccb08af96a105910fda71e7": "vaults/1/0xCBbbd21C793218bB5F18d4159C5709619EcaFca6", // Morini
  "0x2b5895b716311a1eac8f93fb88c56af9ec8c1a69": "vaults/1/0x4c376DF2f5182F5373502ccAB12700c479d8A128", // Drakewell
  "0x7cd231120a60f500887444a9baf5e1bd753a5e59": "vaults/143/0xD0943c76ee287793559c1dF82E5B2B858Dd01Ef3", // Hyperithm
  "0x58ba69b289de313e66a13b7d1f822fc98b970554": "vaults/143/0xd43F8443Bd91829b36153e33d3e631Bdd3b93844", // sUSN
  "0x23b148d8f389c5821739381f1ff87bb7e1162566": "vaults/143/0xE19b272b2fe4a54103A41F9B1c65dB3D2F6d886D", // aHYPER
};

/** Reads a report's data file from data/ (e.g. "usdc-yield-report.json"). */
export function loadReport(file: string): Report {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", file), "utf8"));
}

/** "2026-11-23" -> "November 2026". UTC so the month never shifts by timezone. */
export const monthLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
export const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** Realized APY the report uses: excludes one-off jumps where the research flagged them. */
export const real = (x: Vault, k: keyof Apy) => x.realized_apy_ex_step?.[k] ?? x.realized_apy[k];
export const pct = (x?: number) => (x == null ? "–" : `${x.toFixed(2)}%`);
export const usd = (x?: number) =>
  x == null ? "–" : x >= 1e9 ? `$${(x / 1e9).toFixed(2)}B` : x >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : `$${Math.round(x / 1e3)}K`;
export const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN;
};
/** A monthly report ranks by the month: realized 30d first, 90d as context. */
export const by30 = (a: Vault, b: Vault) => (real(b, "d30") ?? -1) - (real(a, "d30") ?? -1);
/** "a, b and c". */
export const list = (xs: string[]) => xs.join(", ").replace(/, ([^,]*)$/, " and $1");

const EXPLORER: Record<string, string> = {
  Ethereum: "https://etherscan.io/address/",
  Base: "https://basescan.org/address/",
  Arbitrum: "https://arbiscan.io/address/",
  Monad: "https://monadscan.com/address/",
  HyperEVM: "https://hyperevmscan.io/address/",
};
export const explorer = (v: Vault) => (EXPLORER[v.chain] ?? EXPLORER.Ethereum) + v.address;

/** Underlying token per network, for Aave's reserve page. */
const UNDERLYING: Record<string, Record<string, string>> = {
  USDC: {
    Ethereum: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
    Base: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
    Arbitrum: "0xaf88d065e77c8cc2239327c5edb3a432268e5831",
  },
  ETH: {
    Ethereum: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",
    Base: "0x4200000000000000000000000000000000000006",
    Arbitrum: "0x82af49447d8a07e3bd95bd0d56f35241523fbab1",
  },
};
const aaveMarket = (v: Vault) =>
  /horizon/i.test(v.name) ? "proto_horizon_v3"
  : /prime|lido/i.test(v.name) ? "proto_lido_v3"
  : /etherfi|ether\.fi/i.test(v.name) ? "proto_etherfi_v3"
  : v.chain === "Base" ? "proto_base_v3"
  : v.chain === "Arbitrum" ? "proto_arbitrum_v3"
  : "proto_mainnet_v3";

/** The vault's own page on its platform's app: where a row click goes. */
export const product = (v: Vault, asset: string) => {
  const net = v.chain.toLowerCase();
  if (v.venue === "Morpho") return `https://app.morpho.org/${net}/vault/${v.address}`;
  if (v.venue.startsWith("Aave")) {
    const u = UNDERLYING[asset] ?? UNDERLYING.USDC;
    return `https://app.aave.com/reserve-overview/?underlyingAsset=${u[v.chain] ?? u.Ethereum}&marketName=${aaveMarket(v)}`;
  }
  if (v.venue.startsWith("Euler")) return `https://app.euler.finance/vault/${v.address}?network=${net}`;
  if (v.venue === "IPOR Fusion") return `https://app.ipor.io/fusion/${net}/${v.address.toLowerCase()}`;
  if (v.venue === "Accountable") return `https://yield.accountable.capital/${ACCOUNTABLE_PAGES[v.address?.toLowerCase() ?? ""] ?? ""}`;
  if (v.venue === "Harvest") return `https://app.harvest.finance/${net}/${v.address}`;
  return explorer(v);
};

export function Block({
  id,
  eyebrow,
  title,
  lead,
  asOf,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  /** One short paragraph, or several: no paragraph should run past three lines. */
  lead?: string | string[];
  asOf?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="uh-block" aria-labelledby={id}>
      <p className="rp-eyebrow" data-dateline={asOf ? "" : undefined}>
        {eyebrow}
        {asOf && (
          <>
            <span className="uh-eyebrow-sep" aria-hidden="true"> · </span>
            <span className="uh-eyebrow-date">{asOf}</span>
          </>
        )}
      </p>
      <h2 id={id}>{title}</h2>
      {(Array.isArray(lead) ? lead : lead ? [lead] : []).map((t) => (
        <p className="uh-lead" key={t}>
          {t}
        </p>
      ))}
      {children}
    </section>
  );
}

/** The takeaway box under a ranking: a headline sentence, then statements that
 *  each name their subject and figure, so any one can be quoted alone. */
export function Conclusion({ big, points }: { big: React.ReactNode; points: React.ReactNode[] }) {
  return (
    // A region, not an <aside>: content extractors often drop <aside> as sidebar
    // material, and these boxes are the most quotable part of the report.
    <div className="uyr-conclusion" role="region" aria-label="Conclusion">
      <p className="uyr-conclusion-k">Conclusion</p>
      <p className="uyr-conclusion-big">{big}</p>
      <ul className="uyr-conclusion-list">
        {points.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
    </div>
  );
}

/** A vault as a hub ranking row: realized 30d in the main column, 90d beside it. */
const toRow = (v: Vault, asset: string): EdRow => ({
  slug: v.address.toLowerCase(),
  name: v.name,
  chain: v.chain,
  venue: `${v.venue} · ${usd(v.tvl_usd_now)} TVL`,
  token: asset,
  apy: real(v, "d30") ?? 0,
  apy30: real(v, "d90") ?? null,
  tvl: v.tvl_usd_now ?? 0,
  thin: false,
  appUrl: product(v, asset),
  href: product(v, asset),
});

/** The hub ranking card, unchanged, with the report's column names. */
export function VaultRanking({ rows, title, asset }: { rows: Vault[]; title: string; asset: string }) {
  return (
    <RankTable
      rows={rows.map((v) => toRow(v, asset))}
      title={title}
      icon={{ asset }}
      floorLabel=""
      appUrl=""
      cta={null}
      note={false}
      tvl={false}
      labels={{ name: "Vault", apy: "30d realized", apy30: "90d realized" }}
    />
  );
}

/** The product cell from the hub ranking (asset tile with chain badge, name, "chain · venue"). */
export function Prod({ v, sub, asset }: { v: Vault; sub?: string; asset: string }) {
  return (
    <span className="rk-prod">
      <span className="rk-tile" aria-hidden="true">
        <AssetIcon asset={asset} size={20} decorative />
        <span className="rk-tile-chain">
          <ChainIcon chain={v.chain} size={11} decorative />
        </span>
      </span>
      <span className="rk-prod-txt">
        <a href={product(v, asset)} className="rk-name" target="_blank" rel="noopener noreferrer">
          {v.name}
        </a>
        <span className="rk-sub">{sub ?? `${v.chain} · ${v.venue} · ${usd(v.tvl_usd_now)} TVL`}</span>
      </span>
    </span>
  );
}

/** Static table in the hub ranking card's frame, for the report's other views. */
export function RkCard({
  title,
  cols,
  rows,
  asset,
}: {
  title: string;
  /** First column is the product cell; the rest are numbers unless `text`. */
  cols: { label: string; text?: boolean; main?: boolean }[];
  rows: { key: string; cells: React.ReactNode[] }[];
  asset: string;
}) {
  return (
    <div className="rk">
      <div className="rk-bar">
        <p className="rk-title">
          <span className="rk-title-ico" aria-hidden="true">
            <AssetIcon asset={asset} size={18} decorative />
          </span>
          <span>{title}</span>
        </p>
      </div>
      <div className="rk-scroll">
        <table className="rk-table">
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th
                  key={c.label}
                  scope="col"
                  className={i === 0 ? "rk-c-name" : c.text ? "uyr-c-text" : c.main ? "rk-num rk-c-apy" : "rk-num rk-c-tvl"}
                >
                  <span className="rk-sort uyr-static">{c.label}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="rk-row" data-rowlink="">
                {r.cells.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="rk-c-name">
                      {cell}
                    </th>
                  ) : (
                    <td
                      key={i}
                      className={cols[i].text ? "uyr-c-text" : cols[i].main ? "rk-num rk-c-apy" : "rk-num rk-c-tvl"}
                    >
                      {cols[i].main ? <strong>{cell}</strong> : cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
