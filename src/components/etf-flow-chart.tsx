"use client";
// Daily net flows of one ETF as bars around a zero line, with a fund switch, a
// timeframe switch, labelled axes and a hover/tap tooltip. One series, one axis.
import { useEffect, useMemo, useRef, useState } from "react";

export type FlowSeries = {
  ticker: string;
  name: string;
  rows: { date: string; flowUsd: number; sharesOut?: number; nav?: number; aumUsd?: number; parts?: Record<string, number>; missing?: string[] }[];
  /** Brand colour, used for this fund's segment in the "All" stack. */
  color?: string;
  /** Issuer logo as a data URI, or null to fall back to the initials mark. */
  logo?: string | null;
  mark?: string;
  markBg?: string;
  markFg?: string;
};

// Small round fund chip, drawn inside the SVG so it scales with the chart.
function Chip({ s, cx, cy, r }: { s: FlowSeries; cx: number; cy: number; r: number }) {
  const id = `chip-${s.ticker}-${Math.round(cx)}-${Math.round(cy)}`;
  return (
    <g className="efc-chip">
      <circle cx={cx} cy={cy} r={r + 2} className="efc-chip-ring" />
      {s.logo ? (
        <>
          <clipPath id={id}>
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
          <image href={s.logo} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clipPath={`url(#${id})`} preserveAspectRatio="xMidYMid slice" />
        </>
      ) : (
        <>
          <circle cx={cx} cy={cy} r={r} fill={s.markBg ?? "#333"} />
          <text x={cx} y={cy} dy="0.35em" textAnchor="middle" className="efc-chip-t" fill={s.markFg ?? "#fff"} fontSize={r * 0.85}>
            {s.mark ?? s.ticker[0]}
          </text>
        </>
      )}
    </g>
  );
}

const RANGES: [string, number | null][] = [
  ["1M", 31],
  ["3M", 92],
  ["6M", 183],
  ["1Y", 366],
  ["All", null],
];

const usd = (x: number) => {
  const a = Math.abs(x);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : a >= 1e3 ? `$${Math.round(a / 1e3)}K` : `$${Math.round(a)}`;
  return x < 0 ? `-${s}` : s;
};
const signed = (x: number) => (x > 0 ? `+${usd(x)}` : usd(x));
const fmtDay = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });

// Round tick step: 1, 2, 2.5 or 5 x 10^n.
function niceStep(max: number, count: number) {
  const raw = max / count;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export function EtfFlowChart({ series }: { series: FlowSeries[] }) {
  // "All": every fund stacked per day, from the first day all funds have data
  // up to the latest day any fund has published. A fund that has not published
  // a day is left out of that day (not counted as $0) and named in the caption.
  const allSeries = useMemo<FlowSeries>(() => {
    const maps = series.map((x) => new Map(x.rows.map((r) => [r.date, r.flowUsd])));
    const from = maps.map((m) => [...m.keys()].sort()[0] ?? "").sort().at(-1) ?? "";
    const dates = [...new Set(maps.flatMap((m) => [...m.keys()]))].filter((dt) => dt >= from).sort();
    return {
      ticker: "All",
      name: "All US spot XRP ETFs",
      rows: dates.map((dt) => {
        const parts = Object.fromEntries(series.flatMap((x, i) => (maps[i].has(dt) ? [[x.ticker, maps[i].get(dt)!]] : [])));
        const missing = series.filter((_, i) => !maps[i].has(dt)).map((x) => x.ticker);
        return { date: dt, flowUsd: Object.values(parts).reduce((a, v) => a + v, 0), parts, missing };
      }),
    };
  }, [series]);
  const list = useMemo(() => [allSeries, ...series], [allSeries, series]);
  const [fund, setFund] = useState("All");
  const [range, setRange] = useState("3M");
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  // Draw at the container's real pixel width, so text keeps its size on phones.
  const plotRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(300, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const s = list.find((x) => x.ticker === fund) ?? list[0];
  const isAll = s?.ticker === "All";
  const byTicker = useMemo(() => Object.fromEntries(series.map((x) => [x.ticker, x])), [series]);
  const rows = useMemo(() => {
    const all = s?.rows ?? [];
    const days = RANGES.find(([k]) => k === range)?.[1];
    if (!days || !all.length) return all;
    const end = Date.parse(`${all[all.length - 1].date}T00:00:00Z`);
    return all.filter((r) => Date.parse(`${r.date}T00:00:00Z`) > end - days * 864e5);
  }, [s, range]);

  // Geometry (viewBox units; the SVG scales to its container).
  const narrow = W < 520;
  const H = narrow ? 300 : 300, L = narrow ? 50 : 58, R = narrow ? 6 : 12, T = 40, B = narrow ? 34 : 50;
  const iw = W - L - R, ih = H - T - B;
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.flowUsd)));
  const step = niceStep(maxAbs, 2);
  const top = Math.ceil(maxAbs / step) * step;
  const ticks: number[] = [];
  for (let v = -top; v <= top + 1e-6; v += step) ticks.push(Math.round(v));
  const y = (v: number) => T + ((top - v) / (2 * top)) * ih;
  const bw = iw / Math.max(1, rows.length);
  const gap = bw > 6 ? 2 : bw > 3 ? 1 : 0;
  // Slim bars like a daily chart, centred in their day, however few days are shown.
  const barW = Math.max(1, Math.min(bw - gap, 22));
  const bx = (i: number) => L + i * bw + (bw - barW) / 2;

  // About five dated x labels, evenly spread.
  const xEvery = Math.max(1, Math.round(rows.length / (W < 520 ? 3 : 5)));
  const net = rows.reduce((a, r) => a + r.flowUsd, 0);
  const inDays = rows.filter((r) => r.flowUsd > 0).length;
  const outDays = rows.filter((r) => r.flowUsd < 0).length;
  const h = hover != null ? rows[hover] : null;
  // Record days in the selected view: largest inflow and largest outflow.
  const iMax = rows.reduce((b, r, i) => (r.flowUsd > (rows[b]?.flowUsd ?? 0) ? i : b), -1);
  const iMin = rows.reduce((b, r, i) => (r.flowUsd < (rows[b]?.flowUsd ?? 0) ? i : b), -1);

  // Where a record label goes: beside its chip for one fund; centred right on
  // the bar (kept inside the plot) in the All view, which has no chip.
  const recX = (i: number) => {
    const cx = L + i * bw + bw / 2;
    if (!isAll) return { x: cx + (i > rows.length * 0.7 ? -16 : 16), anchor: i > rows.length * 0.7 ? "end" : "start" };
    const half = 70;
    return { x: Math.min(W - R - half, Math.max(L + half, cx)), anchor: "middle" };
  };

  const pick = (clientX: number) => {
    const el = svgRef.current;
    if (!el || !rows.length) return;
    const box = el.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * W - L;
    const i = Math.floor(x / bw);
    setHover(i >= 0 && i < rows.length ? i : null);
  };

  return (
    <div className="efc">
      <div className="efc-controls">
        <div className="efc-seg" role="tablist" aria-label="Fund">
          {list.map((x) => (
            <button key={x.ticker} role="tab" aria-selected={x.ticker === fund} className={x.ticker === fund ? "on" : ""} onClick={() => { setFund(x.ticker); setHover(null); }}>
              {x.ticker === "All" ? null : x.logo ? (
                <img className="efc-btn-logo" src={x.logo} alt="" width={16} height={16} />
              ) : (
                <i className="efc-btn-logo" style={{ background: x.markBg, color: x.markFg }}>{x.mark}</i>
              )}
              {x.ticker}
            </button>
          ))}
        </div>
        <div className="efc-seg" role="tablist" aria-label="Timeframe">
          {RANGES.map(([k]) => (
            <button key={k} role="tab" aria-selected={k === range} className={k === range ? "on" : ""} onClick={() => { setRange(k); setHover(null); }}>
              {k}
            </button>
          ))}
        </div>
      </div>

      <div className="efc-sum">
        <span>
          Net flow, {rows.length ? `${fmtDay(rows[0].date)} to ${fmtDay(rows[rows.length - 1].date, true)}` : "–"}
        </span>
        <strong className={net > 0 ? "efc-pos" : net < 0 ? "efc-neg" : ""}>{signed(net)}</strong>
        <span className="efc-days">
          {inDays} inflow days · {outDays} outflow days
        </span>
        {(() => {
          // Funds whose data stops before the range ends, with their last day.
          const end = rows.at(-1)?.date ?? "";
          const lastOf = (t: string) => [...(byTicker[t]?.rows ?? [])].map((r) => r.date).filter((dt) => dt <= end).sort().at(-1);
          const behind = isAll ? series.map((x) => x.ticker).filter((t) => (lastOf(t) ?? "") < end) : [];
          if (!behind.length) return null;
          return (
            <span className="efc-days">
              Published through: {behind.map((t) => `${t} ${lastOf(t) ? fmtDay(lastOf(t)!) : "–"}`).join(", ")}
            </span>
          );
        })()}
      </div>

      <div className="efc-plot" ref={plotRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Daily net flows of ${s?.name ?? fund}, ${range}`}
          onMouseMove={(e) => pick(e.clientX)}
          onMouseLeave={() => setHover(null)}
          onTouchStart={(e) => pick(e.touches[0].clientX)}
          onTouchMove={(e) => pick(e.touches[0].clientX)}
        >
          {/* y grid + labels */}
          {ticks.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={v === 0 ? "efc-zero" : "efc-grid"} />
              <text x={L - 8} y={y(v)} dy="0.32em" textAnchor="end" className="efc-ax">
                {v === 0 ? "$0" : signed(v)}
              </text>
            </g>
          ))}
          {/* "All": one stacked bar per day, a segment per fund in its brand colour. */}
          {isAll
            ? rows.map((r, i) => {
                let up = 0, down = 0;
                return (
                  <g key={r.date} className={hover != null && hover !== i ? "dim" : ""}>
                    {series.map((x) => {
                      const v = r.parts?.[x.ticker] ?? 0;
                      if (!v) return null;
                      const from = v > 0 ? up : down;
                      const to = from + v;
                      if (v > 0) up = to; else down = to;
                      return (
                        <rect
                          key={x.ticker}
                          x={bx(i)}
                          y={Math.min(y(from), y(to))}
                          width={barW}
                          rx={Math.min(3, barW / 2)}
                          height={Math.max(1.5, Math.abs(y(to) - y(from)))}
                          fill={x.color ?? "#888"}
                          className="efc-seg-rect"
                        />
                      );
                    })}
                  </g>
                );
              })
            : null}
          {/* bars, anchored to zero */}
          {!isAll && rows.map((r, i) => {
            const y0 = y(0), y1 = y(r.flowUsd);
            const hgt = Math.abs(y1 - y0);
            if (r.flowUsd === 0) return null;
            return (
              <rect
                key={r.date}
                x={bx(i)}
                y={Math.min(y0, y1)}
                width={barW}
                height={Math.max(1.5, hgt)}
                rx={Math.min(3, barW / 2)}
                className={`${r.flowUsd > 0 ? "efc-in" : "efc-out"}${hover === i ? " hot" : ""}${hover != null && hover !== i ? " dim" : ""}`}
              />
            );
          })}
          {/* x labels */}
          {rows.map((r, i) =>
            i % xEvery === 0 ? (
              <text key={r.date} x={L + i * bw + bw / 2} y={H - 8} textAnchor="middle" className="efc-ax">
                {fmtDay(r.date)}
              </text>
            ) : null,
          )}
          {/* hover guide */}
          {/* A small fund dot on the tip of every day with a flow. */}
          {s && !isAll
            ? rows.map((r, i) =>
                r.flowUsd === 0 || i === iMax || i === iMin ? null : (
                  <g key={`dot-${r.date}`} className={`efc-dot${hover === i ? " hot" : ""}`}>
                    <Chip
                      s={s}
                      cx={L + i * bw + bw / 2}
                      cy={y(r.flowUsd) + (r.flowUsd > 0 ? -9 : 9)}
                      r={hover === i ? 7.5 : 5.5}
                    />
                  </g>
                ),
              )
            : null}
          {/* Record markers: the fund's chip on the largest inflow and outflow days. */}
          {s && iMax >= 0 && rows[iMax].flowUsd > 0 ? (
            <g className="efc-rec">
              {!isAll ? <Chip s={s} cx={L + iMax * bw + bw / 2} cy={y(rows[iMax].flowUsd) - 16} r={11} /> : null}
              <text
                x={recX(iMax).x}
                y={y(rows[iMax].flowUsd) - (isAll ? 10 : 16)}
                dy={isAll ? 0 : "0.32em"}
                textAnchor={recX(iMax).anchor as "start" | "middle" | "end"}
                className="efc-rec-t efc-rec-in"
              >
                {`${narrow ? "Max in" : "Largest inflow"} ${signed(rows[iMax].flowUsd)}`}
              </text>
            </g>
          ) : null}
          {s && iMin >= 0 && rows[iMin].flowUsd < 0 ? (
            <g className="efc-rec">
              {!isAll ? <Chip s={s} cx={L + iMin * bw + bw / 2} cy={y(rows[iMin].flowUsd) + 16} r={11} /> : null}
              <text
                x={recX(iMin).x}
                y={y(rows[iMin].flowUsd) + (isAll ? 20 : 16)}
                dy={isAll ? 0 : "0.32em"}
                textAnchor={recX(iMin).anchor as "start" | "middle" | "end"}
                className="efc-rec-t efc-rec-out"
              >
                {`${narrow ? "Max out" : "Largest outflow"} ${signed(rows[iMin].flowUsd)}`}
              </text>
            </g>
          ) : null}
          {h ? <line x1={L + hover! * bw + bw / 2} x2={L + hover! * bw + bw / 2} y1={T} y2={T + ih} className="efc-guide" /> : null}
        </svg>
        {h ? (
          <div
            className={`efc-tip${hover! > rows.length * 0.75 ? " right" : hover! < rows.length * 0.25 ? " left" : ""}`}
            style={{ left: `${((L + hover! * bw + bw / 2) / W) * 100}%` }}
          >
            <span className="efc-tip-h">
              {isAll ? null : s?.logo ? <img src={s.logo} alt="" width={16} height={16} /> : <i style={{ background: s?.markBg }}>{s?.mark}</i>}
              {isAll ? "All funds" : s?.ticker} · {fmtDay(h.date, true)}
            </span>
            <strong className={h.flowUsd > 0 ? "efc-pos" : h.flowUsd < 0 ? "efc-neg" : ""}>{h.flowUsd === 0 ? "No flow" : signed(h.flowUsd)}</strong>
            {isAll && h.parts ? (
              <dl className="efc-tip-dl">
                {series.map((x) => {
                  const v = h.parts![x.ticker];
                  const b = byTicker[x.ticker];
                  return (
                    <span key={x.ticker} style={{ display: "contents" }}>
                      <dt className="efc-tip-fund">
                        {b?.logo ? <img src={b.logo} alt="" width={14} height={14} /> : <i style={{ background: b?.markBg }}>{b?.mark}</i>}
                        {x.ticker}
                      </dt>
                      <dd className={v == null ? "" : v > 0 ? "efc-pos" : v < 0 ? "efc-neg" : ""}>{v == null ? "–" : v === 0 ? "$0" : signed(v)}</dd>
                    </span>
                  );
                })}
              </dl>
            ) : null}
            {!isAll && (() => {
              const prev = hover! > 0 ? rows[hover! - 1] : null;
              const dShares = h.sharesOut != null && prev?.sharesOut != null ? h.sharesOut - prev.sharesOut : null;
              const pctOfFund = h.aumUsd ? (h.flowUsd / h.aumUsd) * 100 : null;
              return (
                <dl className="efc-tip-dl">
                  {dShares != null && dShares !== 0 ? (
                    <>
                      <dt>Shares</dt>
                      <dd>{`${dShares > 0 ? "+" : "−"}${Math.abs(dShares) >= 1e6 ? (Math.abs(dShares) / 1e6).toFixed(2) + "M" : Math.round(Math.abs(dShares) / 1e3) + "K"} ${dShares > 0 ? "created" : "redeemed"}`}</dd>
                    </>
                  ) : null}
                  {h.nav != null ? (
                    <>
                      <dt>NAV</dt>
                      <dd>${h.nav.toFixed(2)}</dd>
                    </>
                  ) : null}
                  {h.aumUsd != null ? (
                    <>
                      <dt>Assets after</dt>
                      <dd>{usd(h.aumUsd)}</dd>
                    </>
                  ) : null}
                  {pctOfFund != null && h.flowUsd !== 0 ? (
                    <>
                      <dt>Size</dt>
                      <dd>{`${Math.abs(pctOfFund) < 0.1 ? "<0.1" : Math.abs(pctOfFund).toFixed(1)}% of the fund`}</dd>
                    </>
                  ) : null}
                </dl>
              );
            })()}
          </div>
        ) : null}
      </div>
      {isAll ? (
        <ul className="efc-legend" aria-label="Funds in the stack">
          {series.map((x) => (
            <li key={x.ticker}>
              <span className="efc-legend-sw" style={{ background: x.color ?? "#888" }} />
              {x.ticker}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
