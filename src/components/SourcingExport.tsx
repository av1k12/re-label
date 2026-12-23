"use client";

import { useState } from "react";
import { secondaryButton } from "@/lib/styles";

type Row = {
  initials: string;
  title: string;
  status: string;
  priceCents: number;
  originalPriceCents: number | null;
  url: string;
};

function dollars(cents: number | null) {
  return cents == null ? "" : (cents / 100).toFixed(2);
}

function csvCell(value: string) {
  // Neutralize spreadsheet formula injection: a cell starting with =, +,
  // -, @, tab, or carriage return would run as a formula when the CSV is
  // opened in Excel. A leading single quote forces it to plain text.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function SourcingExport({ rows }: { rows: Row[] }) {
  const [copied, setCopied] = useState(false);

  function downloadCsv() {
    const lines = [
      ["Letters", "Title", "Status", "Our price", "Original price", "Link"].map(csvCell).join(","),
      ...rows.map((row) =>
        [row.initials, row.title, row.status, dollars(row.priceCents), dollars(row.originalPriceCents), row.url]
          .map(csvCell)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = "relabel-sourcing.csv";
    anchor.click();
    URL.revokeObjectURL(href);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={secondaryButton}
        onClick={() => {
          void navigator.clipboard.writeText(rows.map((row) => row.url).join("\n")).then(() => setCopied(true));
        }}
      >
        {copied ? "Links copied" : "Copy all links"}
      </button>
      <button type="button" className={secondaryButton} onClick={downloadCsv}>
        Download CSV
      </button>
    </div>
  );
}
