"use client";

import React from "react";
import { AlertTriangle, Download, FileSpreadsheet, Printer, Share2 } from "lucide-react";
import { Hotel, MonthlyMatrixRow } from "@/types/laundry";
import { findMissingRateRows, formatINR, formatRate } from "@/lib/calc";
import { exportMatrixCSV, exportMatrixExcel, shareWhatsAppText } from "@/lib/export";

interface BinoriMatrixProps {
  hotel: Hotel;
  monthLabel: string;
  rows: MonthlyMatrixRow[];
  useFullName?: boolean;
  onFixRatesClick?: () => void;
}

export function BinoriMatrix({ hotel, monthLabel, rows, useFullName = false, onFixRatesClick }: BinoriMatrixProps) {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const sections = Array.from(new Set(rows.map((r) => r.section)));
  const missingRates = findMissingRateRows(rows);

  const grandQty = rows.reduce(
    (sum, r) => sum + r.dailyCounts.reduce((a, b) => a + b, 0),
    0
  );
  const grandAmt = rows.reduce((sum, r) => {
    const qty = r.dailyCounts.reduce((a, b) => a + b, 0);
    return sum + qty * r.rate;
  }, 0);

  return (
    <div>
      {/* Compact Statement Header & 4-Up Export Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2.5 no-print">
        <div className="flex items-baseline justify-between gap-2 min-w-0">
          <h3 className="text-sm font-bold m-0 truncate">
            {useFullName ? hotel.name : hotel.shortName} · {monthLabel} statement
          </h3>
          <span className="text-xs tnum shrink-0" style={{ color: "var(--ink-secondary)" }}>
            <span className="font-semibold">{grandQty.toLocaleString("en-IN")} pcs</span> ·{" "}
            <span className="font-bold" style={{ color: "var(--blue-text)" }}>
              {formatINR(grandAmt)}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-4 sm:flex gap-1.5 shrink-0">
          <button
            onClick={() => window.print()}
            className="h-9 px-2.5 sm:px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
          >
            <Printer size={13} />
            <span>PDF</span>
          </button>
          <button
            onClick={() => exportMatrixExcel(hotel, monthLabel, rows)}
            className="h-9 px-2.5 sm:px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
          >
            <FileSpreadsheet size={13} />
            <span>Excel</span>
          </button>
          <button
            onClick={() => exportMatrixCSV(hotel, monthLabel, rows)}
            className="h-9 px-2.5 sm:px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
          <button
            onClick={() =>
              shareWhatsAppText(
                `${hotel.name} — ${monthLabel} Laundry Summary\nTotal Pieces: ${grandQty.toLocaleString(
                  "en-IN"
                )}\nTotal Amount: ${formatINR(grandAmt)}\nPrepared via CNC Commercial Laundry`
              )
            }
            className="h-9 px-1.5 sm:px-3.5 rounded-xl flex items-center justify-center gap-1 text-[11px] sm:text-xs font-semibold text-white cursor-pointer"
            style={{ background: "var(--blue-primary)" }}
          >
            <Share2 size={13} className="shrink-0" />
            <span>WhatsApp</span>
          </button>
        </div>
      </div>

      {missingRates.length > 0 && (
        <div
          className="mb-3 p-3.5 rounded-[20px] flex flex-col gap-2 text-xs no-print"
          style={{
            background: "rgba(217, 119, 6, 0.12)",
            border: "1px solid rgba(217, 119, 6, 0.35)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                style={{ background: "rgba(217, 119, 6, 0.16)", color: "var(--status-amber)" }}
              >
                <AlertTriangle size={14} strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight" style={{ color: "var(--ink-primary)" }}>
                  {missingRates.length} {missingRates.length === 1 ? "item" : "items"} billed at ₹0
                </div>
                <div className="text-[11px] font-semibold leading-tight" style={{ color: "var(--status-amber)" }}>
                  Missing rate
                </div>
              </div>
            </div>
            {onFixRatesClick && (
              <button
                type="button"
                onClick={onFixRatesClick}
                className="h-8 px-3.5 rounded-full text-xs font-bold shrink-0 cursor-pointer"
                style={{ background: "#15161B", color: "#FFFFFF" }}
              >
                Set rates →
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 pl-9">
            {missingRates.map((m) => (
              <span
                key={m.itemName}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tnum"
                style={{
                  background: "var(--bg-elevated)",
                  color: "var(--ink-primary)",
                  border: "1px solid rgba(217, 119, 6, 0.22)",
                }}
              >
                {m.itemName} · {m.dailyCounts.reduce((a, b) => a + b, 0)} pcs
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Horizontal 31-Day Matrix */}
      <div
        className="rounded-2xl overflow-x-auto"
        style={{ background: "var(--modal-bg)", border: "1px solid var(--border-hairline)" }}
      >
        <table className="w-full border-separate border-spacing-0 text-[11px] tnum min-w-[1180px]">
          <thead>
            <tr style={{ background: "var(--modal-bg)" }}>
              <th
                className="p-2 text-left sticky left-0 z-20 w-[42px] min-w-[42px]"
                style={{
                  background: "var(--modal-bg)",
                  borderRight: "1px solid var(--border-hairline)",
                  borderBottom: "1px solid var(--border-strong)",
                }}
              >
                S.R
              </th>
              <th
                className="p-2 text-left sticky left-[42px] z-20 min-w-[165px]"
                style={{
                  background: "var(--modal-bg)",
                  borderRight: "1.5px solid var(--border-strong)",
                  borderBottom: "1px solid var(--border-strong)",
                  boxShadow: "4px 0 8px rgba(15, 23, 42, 0.05)",
                }}
              >
                Particulars
              </th>
              {days.map((d, idx) => (
                <th
                  key={d}
                  className="p-1.5 text-center font-semibold min-w-[28px]"
                  style={{
                    background: idx % 2 === 1 ? "rgba(128, 138, 160, 0.065)" : "var(--modal-bg)",
                    borderRight: "1px solid var(--border-hairline)",
                    borderBottom: "1px solid var(--border-strong)",
                  }}
                >
                  {d}
                </th>
              ))}
              <th
                className="p-2 text-right font-bold"
                style={{
                  background: "var(--modal-bg)",
                  borderRight: "1px solid var(--border-hairline)",
                  borderBottom: "1px solid var(--border-strong)",
                }}
              >
                TOTAL
              </th>
              <th
                className="p-2 text-right font-bold"
                style={{
                  background: "var(--modal-bg)",
                  borderRight: "1px solid var(--border-hairline)",
                  borderBottom: "1px solid var(--border-strong)",
                }}
              >
                RATE
              </th>
              <th
                className="p-2 text-right font-bold"
                style={{
                  background: "var(--modal-bg)",
                  borderBottom: "1px solid var(--border-strong)",
                }}
              >
                T.AMOUNT
              </th>
            </tr>
          </thead>
          <tbody>
            {sections.map((sec) => {
              const secRows = rows.filter((r) => r.section === sec);
              const secQty = secRows.reduce(
                (acc, r) => acc + r.dailyCounts.reduce((a, b) => a + b, 0),
                0
              );
              const secAmt = secRows.reduce(
                (acc, r) => acc + r.dailyCounts.reduce((a, b) => a + b, 0) * r.rate,
                0
              );
              return (
                <React.Fragment key={sec}>
                  {sec !== "PARTICULARS" && (
                    <tr style={{ background: "var(--blue-tint)" }}>
                      <td
                        className="sticky left-0 z-10 w-[42px] min-w-[42px]"
                        style={{
                          background: "var(--blue-tint)",
                          borderBottom: "1px solid var(--border-hairline)",
                        }}
                      />
                      <td
                        className="px-2 py-1.5 font-bold text-left sticky left-[42px] z-10 whitespace-nowrap"
                        style={{
                          color: "var(--blue-text)",
                          background: "var(--blue-tint)",
                          borderBottom: "1px solid var(--border-hairline)",
                        }}
                      >
                        {sec}
                      </td>
                      <td
                        colSpan={34}
                        style={{
                          background: "var(--blue-tint)",
                          borderBottom: "1px solid var(--border-hairline)",
                        }}
                      />
                    </tr>
                  )}
                  {secRows.map((r) => {
                    const rowQty = r.dailyCounts.reduce((a, b) => a + b, 0);
                    const rowAmt = rowQty * r.rate;
                    return (
                      <tr key={r.srNo}>
                        <td
                          className="p-2 sticky left-0 z-10 w-[42px] min-w-[42px]"
                          style={{
                            background: "var(--modal-bg)",
                            color: "var(--ink-muted)",
                            borderRight: "1px solid var(--border-hairline)",
                            borderBottom: "1px solid var(--border-hairline)",
                          }}
                        >
                          {r.srNo}
                        </td>
                        <td
                          className="p-2 font-medium sticky left-[42px] z-10 min-w-[165px]"
                          style={{
                            background: "var(--modal-bg)",
                            borderRight: "1.5px solid var(--border-strong)",
                            borderBottom: "1px solid var(--border-hairline)",
                            boxShadow: "4px 0 8px rgba(15, 23, 42, 0.05)",
                          }}
                        >
                          {r.itemName}
                        </td>
                        {r.dailyCounts.map((val, idx) => (
                          <td
                            key={idx}
                            className="p-1.5 text-center"
                            style={{
                              background: idx % 2 === 1 ? "rgba(128, 138, 160, 0.065)" : "var(--modal-bg)",
                              color: val > 0 ? "var(--ink-primary)" : "var(--ink-muted)",
                              borderRight: "1px solid var(--border-hairline)",
                              borderBottom: "1px solid var(--border-hairline)",
                            }}
                          >
                            {val > 0 ? val : ""}
                          </td>
                        ))}
                        <td
                          className="p-2 text-right font-bold"
                          style={{
                            background: "var(--modal-bg)",
                            borderRight: "1px solid var(--border-hairline)",
                            borderBottom: "1px solid var(--border-hairline)",
                          }}
                        >
                          {rowQty}
                        </td>
                        <td
                          className="p-2 text-right"
                          style={{
                            background: "var(--modal-bg)",
                            color: "var(--ink-secondary)",
                            borderRight: "1px solid var(--border-hairline)",
                            borderBottom: "1px solid var(--border-hairline)",
                          }}
                        >
                          {formatRate(r.rate)}
                        </td>
                        <td
                          className="p-2 text-right font-semibold"
                          style={{
                            background: "var(--modal-bg)",
                            borderBottom: "1px solid var(--border-hairline)",
                          }}
                        >
                          {rowAmt.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td
                      className="p-2 sticky left-0 z-10 w-[42px] min-w-[42px]"
                      style={{
                        background: "var(--modal-bg)",
                        borderRight: "1px solid var(--border-hairline)",
                        borderBottom: "1px solid var(--border-strong)",
                      }}
                    />
                    <td
                      className="p-2 font-bold sticky left-[42px] z-10 min-w-[165px]"
                      style={{
                        background: "var(--modal-bg)",
                        borderRight: "1.5px solid var(--border-strong)",
                        borderBottom: "1px solid var(--border-strong)",
                        boxShadow: "4px 0 8px rgba(15, 23, 42, 0.05)",
                      }}
                    >
                      TOTAL - {sec}
                    </td>
                    {days.map((_, idx) => (
                      <td
                        key={idx}
                        style={{
                          background: idx % 2 === 1 ? "rgba(128, 138, 160, 0.085)" : "rgba(128, 138, 160, 0.035)",
                          borderRight: "1px solid var(--border-hairline)",
                          borderBottom: "1px solid var(--border-strong)",
                        }}
                      />
                    ))}
                    <td
                      className="p-2 text-right font-bold"
                      style={{
                        background: "rgba(128, 138, 160, 0.035)",
                        borderRight: "1px solid var(--border-hairline)",
                        borderBottom: "1px solid var(--border-strong)",
                      }}
                    >
                      {secQty}
                    </td>
                    <td
                      className="p-2"
                      style={{
                        background: "rgba(128, 138, 160, 0.035)",
                        borderRight: "1px solid var(--border-hairline)",
                        borderBottom: "1px solid var(--border-strong)",
                      }}
                    />
                    <td
                      className="p-2 text-right font-bold"
                      style={{
                        background: "rgba(128, 138, 160, 0.035)",
                        borderBottom: "1px solid var(--border-strong)",
                      }}
                    >
                      {secAmt.toFixed(2)}
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
            <tr style={{ background: "var(--mono-cta-bg)", color: "var(--mono-cta-ink)" }}>
              <td
                className="p-2.5 sticky left-0 z-10 w-[42px] min-w-[42px]"
                style={{ background: "var(--mono-cta-bg)" }}
              />
              <td
                className="p-2.5 font-bold sticky left-[42px] z-10 min-w-[165px]"
                style={{ background: "var(--mono-cta-bg)", borderRight: "1px solid rgba(255,255,255,0.18)" }}
              >
                GRAND TOTAL
              </td>
              <td colSpan={31} style={{ background: "var(--mono-cta-bg)" }} />
              <td className="p-2.5 text-right font-bold" style={{ background: "var(--mono-cta-bg)" }}>
                {grandQty.toLocaleString("en-IN")}
              </td>
              <td className="p-2.5" style={{ background: "var(--mono-cta-bg)" }} />
              <td className="p-2.5 text-right font-bold" style={{ background: "var(--mono-cta-bg)" }}>
                {formatINR(grandAmt)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
