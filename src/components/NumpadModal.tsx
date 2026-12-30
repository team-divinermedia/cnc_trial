"use client";

import React, { useState } from "react";
import { Delete, X } from "lucide-react";
import { ChalanLine } from "@/types/laundry";
import { unitLabel } from "@/lib/calc";

interface NumpadModalProps {
  line: ChalanLine;
  field: "soiled" | "fresh";
  requireEditRequest: boolean;
  onClose: () => void;
  onSaveDirect: (
    qty: number,
    extra: { widthFt?: number; heightFt?: number; weightKg?: number; remarks?: string }
  ) => void;
  onSaveAndNext?: (
    qty: number,
    extra: { widthFt?: number; heightFt?: number; weightKg?: number; remarks?: string }
  ) => void;
  onSubmitEditRequest: (requestedQty: number, reason: string) => void;
}

export function NumpadModal({
  line,
  field,
  requireEditRequest,
  onClose,
  onSaveDirect,
  onSaveAndNext,
  onSubmitEditRequest,
}: NumpadModalProps) {
  const initial = field === "soiled" ? line.soiledIssuedQty : line.freshReceivedQty;
  const [valStr, setValStr] = useState(String(initial));
  const [widthFt, setWidthFt] = useState(line.widthFt ? String(line.widthFt) : "");
  const [heightFt, setHeightFt] = useState(line.heightFt ? String(line.heightFt) : "");
  const [weightKg, setWeightKg] = useState(line.weightKg ? String(line.weightKg) : "");
  const [remarks, setRemarks] = useState(line.remarks ?? "");
  const [reason, setReason] = useState("");

  const numericVal = Math.max(0, parseInt(valStr || "0", 10) || 0);

  const pressDigit = (d: string) => {
    setValStr((prev) => (prev === "0" ? d : (prev + d).slice(0, 5)));
  };

  const addQuick = (delta: number) => {
    setValStr(String(numericVal + delta));
  };

  const extra = {
    widthFt: widthFt ? parseFloat(widthFt) : undefined,
    heightFt: heightFt ? parseFloat(heightFt) : undefined,
    weightKg: weightKg ? parseFloat(weightKg) : undefined,
    remarks,
  };

  return (
    <div
      className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[24px] p-5 animate-sheet max-h-[82dvh] sm:max-h-[86dvh] overflow-y-auto"
        style={{
          background: "var(--modal-bg)",
          border: "1px solid var(--border-strong)",
          boxShadow: "var(--dock-shadow)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <div className="text-base font-bold">{line.itemName}</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              {field === "soiled" ? "Soiled issued" : "Fresh received"} · Opening B/F: {line.bfQty} · {unitLabel(line.unit)}
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
            style={{ background: "var(--bg-subtle)" }}
          >
            <X size={16} />
          </button>
        </div>

        {requireEditRequest && (
          <div
            className="p-3 rounded-xl text-xs font-medium mb-3"
            style={{
              background: "var(--blue-tint)",
              color: "var(--blue-text)",
              border: "1px solid var(--blue-text)",
            }}
          >
            Pickup is signed and locked for hotel staff. Saving here sends an edit request to Laundry for approval.
          </div>
        )}

        {/* Numeric Display */}
        <div
          className="h-14 px-4 rounded-xl flex items-center justify-between mb-3"
          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
        >
          <span className="text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
            Pieces
          </span>
          <span className="text-3xl font-bold tnum">{numericVal}</span>
        </div>

        {/* Quick add chips */}
        <div className="grid grid-cols-6 gap-1.5 mb-3">
          {[1, 5, 10, 25, 50].map((step) => (
            <button
              key={step}
              onClick={() => addQuick(step)}
              className="h-9 rounded-lg text-xs font-bold tnum cursor-pointer active:scale-[0.97]"
              style={{
                background: "var(--bg-subtle)",
                border: "1px solid var(--border-hairline)",
              }}
            >
              +{step}
            </button>
          ))}
          <button
            onClick={() => setValStr("0")}
            className="h-9 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              background: "var(--bg-subtle)",
              color: "var(--ink-secondary)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            Clear
          </button>
        </div>

        {/* Conditional Sq Ft or Kg fields */}
        {line.unit === "sqft" && (
          <div className="grid grid-cols-2 gap-2 mb-3">
            <input
              type="number"
              placeholder="Width (ft)"
              value={widthFt}
              onChange={(e) => setWidthFt(e.target.value)}
              className="h-10 px-3 rounded-xl text-xs font-medium outline-none"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            />
            <input
              type="number"
              placeholder="Height (ft)"
              value={heightFt}
              onChange={(e) => setHeightFt(e.target.value)}
              className="h-10 px-3 rounded-xl text-xs font-medium outline-none"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            />
          </div>
        )}
        {line.unit === "kg" && (
          <div className="mb-3">
            <input
              type="number"
              step="0.1"
              placeholder="Weight (kg) for billing"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full h-10 px-3 rounded-xl text-xs font-medium outline-none"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            />
          </div>
        )}

        {/* Reason or Remarks */}
        {requireEditRequest ? (
          <input
            type="text"
            placeholder="Reason for edit request (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full h-10 px-3 rounded-xl text-xs mb-3 outline-none"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          />
        ) : (
          <input
            type="text"
            placeholder="Remarks (optional)"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            className="w-full h-10 px-3 rounded-xl text-xs mb-3 outline-none"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          />
        )}

        {/* Big Numpad */}
        <div className="grid grid-cols-3 gap-2 mb-3 tnum">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              onClick={() => pressDigit(d)}
              className="h-[50px] rounded-lg text-lg font-semibold cursor-pointer active:scale-[0.97]"
              style={{
                background: "var(--bg-subtle)",
                border: "1px solid var(--border-hairline)",
              }}
            >
              {d}
            </button>
          ))}
          <button
            onClick={() => setValStr((p) => (p.length > 1 ? p.slice(0, -1) : "0"))}
            className="h-[50px] rounded-lg flex items-center justify-center cursor-pointer"
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            <Delete size={18} strokeWidth={1.75} />
          </button>
          <button
            onClick={() => pressDigit("0")}
            className="h-[50px] rounded-lg text-lg font-semibold cursor-pointer"
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            0
          </button>
          {requireEditRequest ? (
            <button
              disabled={!reason.trim()}
              onClick={() => onSubmitEditRequest(numericVal, reason.trim())}
              className="h-[50px] rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-40"
              style={{ background: "var(--blue-primary)" }}
            >
              Send request
            </button>
          ) : (
            <button
              onClick={() => onSaveDirect(numericVal, extra)}
              className="h-[50px] rounded-lg text-sm font-bold text-white cursor-pointer"
              style={{ background: "var(--blue-primary)" }}
            >
              Save
            </button>
          )}
        </div>

        {!requireEditRequest && onSaveAndNext && (
          <button
            onClick={() => onSaveAndNext(numericVal, extra)}
            className="w-full h-11 rounded-full text-sm font-bold cursor-pointer"
            style={{
              background: "var(--mono-cta-bg)",
              color: "var(--mono-cta-ink)",
            }}
          >
            Save &amp; next item
          </button>
        )}
      </div>
    </div>
  );
}
