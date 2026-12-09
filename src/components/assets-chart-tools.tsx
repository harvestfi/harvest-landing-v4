"use client";
// Controls for the "XRP ETF assets by fund" card: a Bar | Pie switch (it flips
// data-view on the card, both views are server-rendered) and a small menu that
// exports the current view as a PNG, drawn fresh on a canvas from the data.
import { useEffect, useRef, useState } from "react";

export type AssetSlice = {
  ticker: string;
  issuer: string;
  aum: number;
  share: number; // 0..1
  bg: string;
  fg: string;
  logo: string | null;
  mark: string;
};

const usd = (x: number) =>
  x >= 1e9 ? `$${(x / 1e9).toFixed(2)}B` : x >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : `$${Math.round(x / 1e3)}K`;

function loadImg(src: string) {
  return new Promise<HTMLImageElement | null>((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

async function exportPng(view: "bar" | "pie", data: AssetSlice[], title: string, date: string | null) {
  const W = 1200, H = 760, S = 2; // drawn at 2x for a crisp image
  const c = document.createElement("canvas");
  c.width = W * S;
  c.height = H * S;
  const g = c.getContext("2d")!;
  g.scale(S, S);
  const font = (w: number, px: number) => `${w} ${px}px Inter, system-ui, sans-serif`;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#121114";
  g.font = font(800, 34);
  g.fillText(title, 56, 78);
  g.fillStyle = "#6b6b66";
  g.font = font(500, 18);
  g.fillText(`${date ? `${date} · ` : ""}total ${usd(data.reduce((a, d) => a + d.aum, 0))}`, 56, 110);

  const logos = await Promise.all(data.map((d) => (d.logo ? loadImg(d.logo) : Promise.resolve(null))));
  const chip = (i: number, cx: number, cy: number, r: number) => {
    g.save();
    g.beginPath();
    g.arc(cx, cy, r + 2, 0, Math.PI * 2);
    g.fillStyle = "#ffffff";
    g.shadowColor = "rgba(15,20,40,0.2)";
    g.shadowBlur = 6;
    g.fill();
    g.restore();
    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.clip();
    const im = logos[i];
    if (im) g.drawImage(im, cx - r, cy - r, r * 2, r * 2);
    else {
      g.fillStyle = data[i].bg;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
      g.fillStyle = data[i].fg;
      g.font = font(800, r * 0.8);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(data[i].mark, cx, cy);
    }
    g.restore();
  };

  if (view === "bar") {
    const left = 56, right = W - 56, base = H - 150, topY = 170;
    const n = data.length, gap = 28, bw = (right - left - gap * (n - 1)) / n;
    const max = Math.max(...data.map((d) => d.aum));
    data.forEach((d, i) => {
      const x = left + i * (bw + gap);
      const h = Math.max(120, (d.aum / max) * (base - topY));
      const y = base - h;
      g.fillStyle = d.bg;
      g.strokeStyle = "rgba(18,17,20,0.22)";
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(x, y, bw, h, [14, 14, 0, 0]);
      g.fill();
      g.stroke();
      chip(i, x + 30, y + 30, 18);
      g.fillStyle = d.fg;
      g.textAlign = "left";
      g.textBaseline = "alphabetic";
      g.font = font(800, 24);
      g.fillText(usd(d.aum), x + 14, base - 40);
      g.font = font(700, 16);
      g.fillText(`${(d.share * 100).toFixed(0)}% of all`, x + 14, base - 16);
      g.fillStyle = "#121114";
      g.font = font(800, 22);
      g.fillText(d.ticker, x, base + 36);
      g.fillStyle = "#6b6b66";
      g.font = font(500, 15);
      g.fillText(d.issuer, x, base + 58);
    });
  } else {
    const cx = 360, cy = 430, R = 230, r = 128;
    let a = -Math.PI / 2;
    data.forEach((d) => {
      const b = a + d.share * Math.PI * 2;
      g.beginPath();
      g.arc(cx, cy, R, a, b);
      g.arc(cx, cy, r, b, a, true);
      g.closePath();
      g.fillStyle = d.bg;
      g.fill();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 3;
      g.stroke();
      a = b;
    });
    g.textAlign = "center";
    g.fillStyle = "#121114";
    g.font = font(800, 34);
    g.fillText(usd(data.reduce((s, d) => s + d.aum, 0)), cx, cy + 4);
    g.fillStyle = "#6b6b66";
    g.font = font(600, 16);
    g.fillText("in US spot XRP ETFs", cx, cy + 30);
    g.textAlign = "left";
    data.forEach((d, i) => {
      const y = 250 + i * 78;
      chip(i, 700, y, 20);
      g.fillStyle = "#121114";
      g.font = font(800, 22);
      g.fillText(d.ticker, 734, y - 2);
      g.fillStyle = "#6b6b66";
      g.font = font(500, 15);
      g.fillText(d.issuer, 734, y + 20);
      g.fillStyle = "#121114";
      g.font = font(800, 22);
      g.textAlign = "right";
      g.fillText(usd(d.aum), 1080, y - 2);
      g.fillStyle = "#6b6b66";
      g.font = font(600, 15);
      g.fillText(`${(d.share * 100).toFixed(1)}%`, 1080, y + 20);
      g.textAlign = "left";
    });
  }
  // Footer: the page address, so a shared image always points back to the source.
  g.strokeStyle = "#e8e8ea";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(56, H - 58);
  g.lineTo(W - 56, H - 58);
  g.stroke();
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.fillStyle = "#121114";
  g.font = font(800, 17);
  g.fillText("harvest.finance/xrp-etf-tracker", 56, H - 26);
  g.textAlign = "right";
  g.fillStyle = "#6b6b66";
  g.font = font(500, 14);
  g.fillText("Source: issuer data", W - 56, H - 26);
  g.textAlign = "left";

  const a = document.createElement("a");
  a.download = `xrp-etf-assets-${view}${date ? `-${date.replace(/[^0-9a-z]+/gi, "-").toLowerCase()}` : ""}.png`;
  a.href = c.toDataURL("image/png");
  a.click();
}

export function AssetsChartTools({ data, title, date }: { data: AssetSlice[]; title: string; date: string }) {
  const [view, setView] = useState<"bar" | "pie">("bar");
  const [open, setOpen] = useState(false);
  const [withDate, setWithDate] = useState(true);
  const ref = useRef<HTMLDivElement>(null);

  // A ?view=pie link opens the card in Pie (shareable).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("view");
    // Pie by default on phones (the bars get cramped); ?view= overrides.
    if (q === "pie" || q === "bar") setView(q);
    else if (window.matchMedia("(max-width: 640px)").matches) setView("pie");
  }, []);
  useEffect(() => {
    const card = ref.current?.closest("figure");
    if (card) card.setAttribute("data-view", view);
  }, [view]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);

  return (
    <div className="act" ref={ref}>
      <div className="efc-seg act-seg" role="tablist" aria-label="Chart type">
        {(["bar", "pie"] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? "on" : ""} onClick={() => setView(v)}>
            {v === "bar" ? "Bar" : "Pie"}
          </button>
        ))}
      </div>
      <div className="act-menu">
        <button className="act-more" aria-haspopup="dialog" aria-expanded={open} aria-label="Download chart" onClick={() => setOpen((o) => !o)}>
          ⋯
        </button>
        {open ? (
          <div className="act-pop" role="dialog" aria-label="Download chart">
            <p className="act-pop-h">Download this chart</p>
            <p className="act-pop-s">{view === "bar" ? "Bar" : "Pie"} view as a PNG image, with logos and figures.</p>
            <label className="act-check">
              <input type="checkbox" checked={withDate} onChange={(e) => setWithDate(e.target.checked)} />
              <span>
                Include the date in the image
                <span className="act-check-s">{date}</span>
              </span>
            </label>
            <button
              className="act-go"
              onClick={() => {
                setOpen(false);
                void exportPng(view, data, title, withDate ? date : null);
              }}
            >
              Download PNG
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
