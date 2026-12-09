"use client";
// Makes server-rendered tables sortable without re-rendering them: any
// <table data-sortable> whose header cells carry data-sort gets click (and
// Enter/Space) sorting on that column, using each cell's data-v number.
// Rows marked data-pin (totals) stay at the bottom. First click sorts high to
// low, the next low to high; aria-sort reports the state.
import { useEffect } from "react";

export function SortableTables({ scope = "body" }: { scope?: string }) {
  useEffect(() => {
    const root = document.querySelector(scope);
    if (!root) return;
    const cleanups: (() => void)[] = [];

    root.querySelectorAll<HTMLTableElement>("table[data-sortable]").forEach((table) => {
      const heads = Array.from(table.querySelectorAll<HTMLTableCellElement>("thead th"));
      const tbody = table.tBodies[0];
      if (!tbody) return;

      heads.forEach((th, col) => {
        if (!th.hasAttribute("data-sort")) return;
        th.tabIndex = 0;
        th.classList.add("is-sortable");
        th.setAttribute("aria-sort", "none");

        const sort = () => {
          const next = th.getAttribute("aria-sort") === "descending" ? "ascending" : "descending";
          heads.forEach((h) => h.hasAttribute("data-sort") && h.setAttribute("aria-sort", "none"));
          th.setAttribute("aria-sort", next);
          const rows = Array.from(tbody.rows);
          const pinned = rows.filter((r) => r.hasAttribute("data-pin"));
          const movable = rows.filter((r) => !r.hasAttribute("data-pin"));
          const val = (r: HTMLTableRowElement) => Number(r.cells[col]?.getAttribute("data-v") ?? NaN);
          movable.sort((a, b) => {
            const x = val(a), y = val(b);
            if (Number.isNaN(x)) return 1;
            if (Number.isNaN(y)) return -1;
            return next === "descending" ? y - x : x - y;
          });
          [...movable, ...pinned].forEach((r) => tbody.appendChild(r));
        };
        const onKey = (e: KeyboardEvent) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            sort();
          }
        };
        th.addEventListener("click", sort);
        th.addEventListener("keydown", onKey);
        cleanups.push(() => {
          th.removeEventListener("click", sort);
          th.removeEventListener("keydown", onKey);
        });
      });
    });
    return () => cleanups.forEach((f) => f());
  }, [scope]);
  return null;
}
