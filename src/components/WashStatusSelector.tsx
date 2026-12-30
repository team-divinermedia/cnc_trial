"use client";

import React, { useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { WashStatus } from "@/types/laundry";
import { useApp } from "@/context/AppContext";
import { canCloseChalan } from "@/lib/calc";

interface WashStatusSelectorProps {
  chalanId: string;
  chalanNo: string;
  hotelShortName?: string;
  currentStatus: WashStatus;
  disabled?: boolean;
  size?: "sm" | "md";
  fullWidthOnMobile?: boolean;
}

const STATUS_META: Record<WashStatus, { label: string; color: string; bg: string }> = {
  pending: { label: "Pending", color: "var(--status-amber)", bg: "rgba(217, 119, 6, 0.12)" },
  washing: { label: "Washing", color: "var(--blue-text)", bg: "var(--blue-tint)" },
  done: { label: "Done", color: "var(--status-green)", bg: "rgba(22, 163, 74, 0.12)" },
};

function StatusIcon({ status, size = 14 }: { status: WashStatus; size?: number }) {
  if (status === "done") return <CheckCircle2 size={size} />;
  if (status === "washing") return <Loader2 size={size} />;
  return <Clock size={size} />;
}

export function WashStatusSelector({
  chalanId,
  chalanNo,
  hotelShortName,
  currentStatus,
  disabled = false,
  size = "sm",
  fullWidthOnMobile = false,
}: WashStatusSelectorProps) {
  const { chalans, updateWashStatus } = useApp();
  const [confirmTarget, setConfirmTarget] = useState<WashStatus | null>(null);
  const targetChalan = chalans.find((c) => c.id === chalanId);
  const closeCheck = targetChalan ? canCloseChalan(targetChalan) : { allowed: true };
  const isBlockedDone = confirmTarget === "done" && !closeCheck.allowed;

  const handleSelect = (st: WashStatus) => {
    if (disabled || st === currentStatus) return;
    setConfirmTarget(st);
  };

  const handleConfirm = () => {
    if (!confirmTarget || isBlockedDone) return;
    updateWashStatus(chalanId, confirmTarget);
    setConfirmTarget(null);
  };

  return (
    <>
      <div
        className={`${
          fullWidthOnMobile ? "grid grid-cols-3 sm:inline-flex w-full sm:w-auto" : "inline-flex"
        } items-center gap-1 p-1 rounded-full`}
        style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
      >
        {(["pending", "washing", "done"] as WashStatus[]).map((st) => {
          const active = currentStatus === st;
          return (
            <button
              key={st}
              type="button"
              disabled={disabled}
              onClick={() => handleSelect(st)}
              className={`${
                size === "sm" ? "h-7 px-2.5 text-[11px]" : "h-8 px-3 text-xs"
              } rounded-full font-semibold capitalize cursor-pointer disabled:cursor-default transition-colors`}
              style={{
                background: active ? "var(--blue-primary)" : "transparent",
                color: active ? "#FFFFFF" : "var(--ink-secondary)",
              }}
            >
              {STATUS_META[st].label}
            </button>
          );
        })}
      </div>

      {/* Status Change Confirmation Modal */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6 no-print"
          onClick={() => setConfirmTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-[24px] p-5 animate-sheet max-h-[82dvh] sm:max-h-[86dvh] overflow-y-auto"
            style={{
              background: "var(--modal-bg)",
              color: "var(--ink-primary)",
              border: "1px solid var(--border-strong)",
              boxShadow: "var(--dock-shadow)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 mb-4">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
              >
                <AlertTriangle size={18} strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold m-0">Confirm wash status change</h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                  {hotelShortName ? `${hotelShortName} · ` : ""}Chalan{" "}
                  <span className="font-bold tnum" style={{ color: "var(--blue-text)" }}>
                    #{chalanNo}
                  </span>
                </p>
              </div>
            </div>

            <div
              className="p-3 rounded-2xl flex items-center justify-between gap-2 mb-5"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <span
                className="px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5"
                style={{
                  background: STATUS_META[currentStatus].bg,
                  color: STATUS_META[currentStatus].color,
                }}
              >
                <StatusIcon status={currentStatus} size={13} />
                {STATUS_META[currentStatus].label}
              </span>

              <ArrowRight size={16} style={{ color: "var(--ink-muted)" }} />

              <span
                className="px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5"
                style={{
                  background: STATUS_META[confirmTarget].bg,
                  color: STATUS_META[confirmTarget].color,
                }}
              >
                <StatusIcon status={confirmTarget} size={13} />
                {STATUS_META[confirmTarget].label}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="h-11 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  background: "var(--bg-subtle)",
                  color: "var(--ink-primary)",
                  border: "1px solid var(--border-hairline)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBlockedDone}
                onClick={handleConfirm}
                className="h-11 rounded-full text-xs font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98]"
                style={{ background: isBlockedDone ? "var(--edit-red)" : "var(--blue-primary)" }}
              >
                {isBlockedDone ? "Blocked by re-wash" : `Mark as ${STATUS_META[confirmTarget].label}`}
              </button>
            </div>
            {isBlockedDone && closeCheck.reason && (
              <p className="text-xs font-semibold mt-3 m-0" style={{ color: "var(--edit-red)" }}>
                {closeCheck.reason}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
