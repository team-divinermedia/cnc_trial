"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  List,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  Shield,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { Chalan, ChalanLine, LineIssueAction, RateUnit, SignStage } from "@/types/laundry";
import { canCloseChalan, chalanTotals, lineBc, unitLabel } from "@/lib/calc";
import { exportChalanExcel, exportChalanPdf, shareChalanFile } from "@/lib/export";
import { NumpadModal } from "@/components/NumpadModal";
import { SignatureModal } from "@/components/SignatureModal";
import { WashStatusSelector } from "@/components/WashStatusSelector";

interface ChalanSheetProps {
  chalanId: string;
  onBack: () => void;
  onSelectChalan: (id: string) => void;
}

export function ChalanSheet({ chalanId, onBack, onSelectChalan }: ChalanSheetProps) {
  const {
    role,
    hotels,
    chalans,
    laundryStaff,
    activeStaffId,
    activeHotelStaffId,
    updateChalanLineQty,
    addCustomLineToChalan,
    submitEditRequest,
    signChalanStage,
    recordLineIssue,
    addTicket,
  } = useApp();

  const chalan = chalans.find((c) => c.id === chalanId);
  const hotel = hotels.find((h) => h.id === chalan?.hotelId);

  const [numpadTarget, setNumpadTarget] = useState<{
    line: ChalanLine;
    field: "soiled" | "fresh";
  } | null>(null);
  const [signStage, setSignStage] = useState<SignStage | null>(null);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [issueLine, setIssueLine] = useState<ChalanLine | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add custom item / SqFt form state
  const [newItemName, setNewItemName] = useState("Curtain");
  const [newSection, setNewSection] = useState("PARTICULARS");
  const [newUnit, setNewUnit] = useState<RateUnit>("sqft");
  const [newWidthFt, setNewWidthFt] = useState("4");
  const [newHeightFt, setNewHeightFt] = useState("5");
  const [newWeightKg, setNewWeightKg] = useState("");
  const [newQty, setNewQty] = useState("4");

  // Rewash / Dmg modal state
  const [issueAction, setIssueAction] = useState<LineIssueAction>("rewash_send");
  const [issueQty, setIssueQty] = useState("1");
  const [issueSourceRef, setIssueSourceRef] = useState("");
  const [issueRemarks, setIssueRemarks] = useState("");
  const [alsoOpenTicket, setAlsoOpenTicket] = useState(false);
  const [sectionFilter, setSectionFilter] = useState<string>("ALL");
  const [lineSearch, setLineSearch] = useState("");
  const [rewashOnly, setRewashOnly] = useState(false);
  const [resignConfirmStage, setResignConfirmStage] = useState<SignStage | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [whatsAppMenuOpen, setWhatsAppMenuOpen] = useState(false);
  const [entryView, setEntryView] = useState<"cards" | "quick">(() =>
    role === "hotel" && chalan && !chalan.soiledLockedForHotel ? "quick" : "cards"
  );

  const visibleLines = useMemo(() => {
    if (!chalan) return [];
    const q = lineSearch.trim().toLowerCase();
    return chalan.lines.filter((l) => {
      if (sectionFilter !== "ALL" && l.section !== sectionFilter) return false;
      if (q && !l.itemName.toLowerCase().includes(q) && !l.remarks.toLowerCase().includes(q)) return false;
      if (rewashOnly && l.rewashQty === 0) return false;
      return true;
    });
  }, [chalan, sectionFilter, lineSearch, rewashOnly]);

  if (!chalan || !hotel) {
    return (
      <div className="p-6 text-center">
        <p className="text-sm mb-3">Chalan not found.</p>
        <button onClick={onBack} className="h-10 px-4 rounded-full text-xs font-semibold" style={{ background: "var(--mono-cta-bg)", color: "var(--mono-cta-ink)" }}>
          Back
        </button>
      </div>
    );
  }

  const totals = chalanTotals(chalan);
  const isFieldLocked = (field: "soiled" | "fresh") =>
    role === "hotel" && (field === "soiled" ? chalan.soiledLockedForHotel : chalan.freshLockedForHotel);
  const formattedChalanDate = new Date(chalan.date + "T00:00:00").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const openIssueModal = (line: ChalanLine) => {
    setIssueLine(line);
    setIssueAction(line.rewashQty > 0 ? "rewash_back_fresh" : "rewash_send");
    setIssueQty(String(line.rewashQty > 0 ? line.rewashQty : 1));
    setIssueSourceRef(`#${chalan.chalanNo} · ${formattedChalanDate}`);
    setIssueRemarks("");
    setAlsoOpenTicket(false);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const renderAuditQty = (
    current: number,
    original: number,
    color: "black" | "red" | "blue"
  ) => {
    if (color === "black" || current === original) {
      return <span className="tnum font-bold">{current}</span>;
    }
    const textColor = color === "red" ? "var(--edit-red)" : "var(--edit-blue)";
    return (
      <span className="tnum inline-flex items-baseline gap-1">
        <span className="line-through text-[11px] font-medium" style={{ color: "var(--ink-muted)" }}>
          {original}
        </span>
        <span className="font-bold" style={{ color: textColor }}>
          {current}
        </span>
      </span>
    );
  };

  const handleOpenNumpad = (line: ChalanLine, field: "soiled" | "fresh") => {
    setNumpadTarget({ line, field });
  };

  const handleSaveAndNext = (
    qty: number,
    extra: { widthFt?: number; heightFt?: number; weightKg?: number; remarks?: string }
  ) => {
    if (!numpadTarget) return;
    updateChalanLineQty(chalan.id, numpadTarget.line.id, numpadTarget.field, qty, extra);
    const list = visibleLines.length > 0 ? visibleLines : chalan.lines;
    const idx = list.findIndex((l) => l.id === numpadTarget.line.id);
    if (idx >= 0 && idx + 1 < list.length) {
      setNumpadTarget({ line: list[idx + 1], field: numpadTarget.field });
    } else {
      setNumpadTarget(null);
      showToast("Saved last item in current view");
    }
  };

  const handleWhatsAppFileShare = async (format: "pdf" | "xlsx") => {
    setWhatsAppMenuOpen(false);
    const result = await shareChalanFile(chalan, hotel, format);
    if (result === "shared") {
      showToast(`Shared chalan as ${format.toUpperCase()}`);
    } else if (result === "downloaded") {
      showToast(`Downloaded ${format.toUpperCase()} — attach it in WhatsApp`);
    }
  };

  const suggestedSignersForStage = (stage: SignStage) => {
    if (stage === "soiled_hotel_issuer" || stage === "fresh_hotel_receiver") {
      const picked = hotel.staffList.find((s) => s.id === activeHotelStaffId);
      return picked
        ? [picked, ...hotel.staffList.filter((s) => s.id !== picked.id)]
        : hotel.staffList;
    }
    if (stage === "soiled_laundry_collector" || stage === "fresh_laundry_deliverer") {
      const picked = laundryStaff.find((s) => s.id === activeStaffId);
      return picked
        ? [picked, ...laundryStaff.filter((s) => s.id !== picked.id)]
        : laundryStaff;
    }
    return [{ name: "Gate Security", phone: "", pin: "0000", savedSignature: "Security Gate" }];
  };

  const closeCheck = canCloseChalan(chalan);

  const stageLabels: Record<SignStage, string> = {
    soiled_hotel_issuer: "Issued By (Hotel staff)",
    soiled_laundry_collector: "Collected By (Laundry staff)",
    fresh_laundry_deliverer: "Delivered By (Laundry staff)",
    fresh_hotel_receiver: "Received By (Hotel staff)",
    security_gate: "Security Gate Check",
  };

  const activeStaff = laundryStaff.find((s) => s.id === activeStaffId);
  const activeHotelMember =
    hotel.staffList.find((s) => s.id === activeHotelStaffId) ?? hotel.staffList[0];
  const signedCount = (
    ["soiled_hotel_issuer", "soiled_laundry_collector", "fresh_laundry_deliverer", "fresh_hotel_receiver"] as const
  ).filter((s) => Boolean(chalan.signatures[s])).length;

  const openRewashFilter = () => {
    setSectionFilter("ALL");
    setLineSearch("");
    setRewashOnly(true);
    document.getElementById("chalan-items-toolbar")?.scrollIntoView({ behavior: "smooth" });
  };

  const renderQtyInputButton = (line: ChalanLine, field: "soiled" | "fresh", compact?: boolean) => {
    const locked = isFieldLocked(field);
    const label = field === "soiled" ? "Soiled" : "Fresh";
    return (
      <button
        type="button"
        onClick={() => handleOpenNumpad(line, field)}
        className={`${compact ? "px-2 py-1.5 min-w-[56px]" : "py-2 px-1 flex flex-col items-center justify-center w-full"} rounded-xl cursor-pointer text-center active:scale-[0.98] transition-transform`}
        style={{
          background: locked ? (compact ? "var(--bg-elevated)" : "var(--bg-subtle)") : "var(--blue-tint)",
          border: locked ? "1px solid var(--border-hairline)" : "1.5px solid var(--blue-text)",
        }}
      >
        <div
          className="text-[10px] font-semibold flex items-center justify-center gap-0.5 h-3.5 leading-none"
          style={{ color: locked ? "var(--ink-secondary)" : "var(--blue-text)" }}
        >
          <span>{label}</span>
          {locked ? <Lock size={9} /> : <Pencil size={9} />}
        </div>
        <div className={compact ? "text-xs mt-0.5 leading-tight" : "text-sm mt-0.5 leading-tight"}>
          {field === "soiled"
            ? renderAuditQty(line.soiledIssuedQty, line.soiledOriginalQty, line.soiledEditColor)
            : renderAuditQty(line.freshReceivedQty, line.freshOriginalQty, line.freshEditColor)}
        </div>
      </button>
    );
  };

  return (
    <div className="pb-10">
      {toast && (
        <div
          className="fixed top-16 right-4 z-50 px-4 py-2.5 rounded-full text-xs font-semibold text-white shadow-lg no-print"
          style={{ background: "var(--blue-primary)" }}
        >
          {toast}
        </div>
      )}

      {/* Print-Only Formal Header (keeps street address off cluttering phone UI) */}
      <div className="hidden print:block mb-3">
        <div className="text-lg font-bold">{hotel.name} · Chalan #{chalan.chalanNo}</div>
        <div className="text-xs">{hotel.address}</div>
        <div className="text-xs mt-1">{chalan.department} · Date: {formattedChalanDate}</div>
      </div>

      {/* Top Back & Export Row */}
      <div className="flex items-center justify-between gap-2 mb-2.5 no-print relative">
        <button
          onClick={onBack}
          className="h-9 px-3 rounded-full flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
        >
          <ArrowLeft size={14} strokeWidth={2} />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-1.5">
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              onClick={() => window.print()}
              className="h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
            <button
              onClick={() => exportChalanPdf(chalan, hotel)}
              className="h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <FileText size={14} />
              <span>PDF</span>
            </button>
            <button
              onClick={() => exportChalanExcel(chalan, hotel)}
              className="h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <FileSpreadsheet size={14} />
              <span>Excel</span>
            </button>
          </div>

          <div className="relative sm:hidden">
            <button
              type="button"
              onClick={() => {
                setWhatsAppMenuOpen(false);
                setExportMenuOpen((v) => !v);
              }}
              aria-label="Export options"
              className="h-9 w-9 rounded-full flex items-center justify-center cursor-pointer"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <MoreHorizontal size={15} />
            </button>
            {exportMenuOpen && (
              <div
                className="absolute right-0 top-10 z-40 w-40 rounded-2xl p-1.5 flex flex-col gap-1"
                style={{
                  background: "var(--modal-bg)",
                  border: "1px solid var(--border-strong)",
                  boxShadow: "var(--dock-shadow)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportChalanPdf(chalan, hotel);
                  }}
                  className="h-9 px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-left cursor-pointer"
                >
                  <FileText size={13} />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    exportChalanExcel(chalan, hotel);
                  }}
                  className="h-9 px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-left cursor-pointer"
                >
                  <FileSpreadsheet size={13} />
                  <span>Download Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    window.print();
                  }}
                  className="h-9 px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-left cursor-pointer"
                >
                  <Printer size={13} />
                  <span>Print</span>
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setExportMenuOpen(false);
                setWhatsAppMenuOpen((v) => !v);
              }}
              className="h-9 px-3.5 rounded-full flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
              style={{ background: "var(--blue-primary)" }}
            >
              <Share2 size={13} />
              <span>WhatsApp</span>
            </button>
            {whatsAppMenuOpen && (
              <div
                className="absolute right-0 top-10 z-40 w-44 rounded-2xl p-1.5 flex flex-col gap-1"
                style={{
                  background: "var(--modal-bg)",
                  border: "1px solid var(--border-strong)",
                  boxShadow: "var(--dock-shadow)",
                }}
              >
                <button
                  type="button"
                  onClick={() => handleWhatsAppFileShare("pdf")}
                  className="h-9 px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-left cursor-pointer"
                >
                  <FileText size={13} style={{ color: "var(--blue-text)" }} />
                  <span>Send as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleWhatsAppFileShare("xlsx")}
                  className="h-9 px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-left cursor-pointer"
                >
                  <FileSpreadsheet size={13} style={{ color: "var(--status-green)" }} />
                  <span>Send as Excel</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Filter Pills (single scrollable strip) */}
      {(() => {
        const sectionNames: Record<string, string> = {
          PARTICULARS: "Room Linen",
          "BATH LINEN": "Bath Linen",
          "F&B LINEN": "F&B Linen",
          "STAFF LAUNDRY": "Uniform",
        };
        const sections = Array.from(new Set(chalan.lines.map((l) => l.section)));
        return (
          <div
            className="-mx-5 px-5 lg:mx-0 lg:px-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain pb-0.5 mb-2.5 no-print"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            <button
              onClick={(e) => {
                setSectionFilter("ALL");
                e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
              }}
              className="h-8 px-3 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              style={{
                background: sectionFilter === "ALL" ? "var(--mono-cta-bg)" : "var(--bg-subtle)",
                color: sectionFilter === "ALL" ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                border: "1px solid var(--border-hairline)",
              }}
            >
              All ({chalan.lines.length})
            </button>
            {sections.map((sec) => {
              const count = chalan.lines.filter((l) => l.section === sec).length;
              const active = sectionFilter === sec;
              return (
                <button
                  key={sec}
                  onClick={(e) => {
                    setSectionFilter(sec);
                    e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
                  }}
                  className="h-8 px-3 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    background: active ? "var(--mono-cta-bg)" : "var(--bg-subtle)",
                    color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                    border: "1px solid var(--border-hairline)",
                  }}
                >
                  {sectionNames[sec] ?? sec} ({count})
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* Compact Chalan Header Card */}
      <div
        className="rounded-[22px] p-4 mb-3"
        style={{
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-hairline)",
          boxShadow: "var(--card-float-shadow)",
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold m-0 leading-snug">{hotel.name}</h1>
              <span
                className="text-xs font-bold px-2 py-0.5 rounded-full tnum shrink-0"
                style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
              >
                #{chalan.chalanNo}
              </span>
            </div>
            <div className="text-xs mt-1 tnum" style={{ color: "var(--ink-secondary)" }}>
              {chalan.department} · {formattedChalanDate}
            </div>
          </div>

          {role === "hotel" && (
            <span
              className="text-[11px] font-bold px-2.5 py-1 rounded-full capitalize shrink-0 whitespace-nowrap"
              style={{
                background: chalan.washStatus === "done" ? "rgba(22,163,74,0.12)" : "var(--blue-tint)",
                color:
                  chalan.washStatus === "done"
                    ? "var(--status-green)"
                    : chalan.washStatus === "washing"
                      ? "var(--blue-text)"
                      : "var(--status-amber)",
              }}
            >
              {chalan.washStatus}
            </span>
          )}
        </div>

        {(role === "admin" || role === "laundry") && (
          <div className="mt-2.5">
            <WashStatusSelector
              chalanId={chalan.id}
              chalanNo={chalan.chalanNo}
              hotelShortName={hotel.shortName}
              currentStatus={chalan.washStatus}
              size="sm"
            />
          </div>
        )}

        {(chalan.soiledLockedForHotel || chalan.freshLockedForHotel) && (
          <div className="flex items-center gap-1.5 text-[11px] font-semibold mt-2" style={{ color: "var(--blue-text)" }}>
            <Lock size={11} className="shrink-0" />
            <span className="truncate">
              {role === "hotel"
                ? chalan.freshLockedForHotel
                  ? "Chalan signed & locked"
                  : "Soiled locked · Tap Fresh on delivery"
                : chalan.freshLockedForHotel
                  ? "Pickup & delivery locked"
                  : "Soiled pickup locked"}
            </span>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-3 tnum">
          {[
            { label: "B/F", val: totals.bf, color: "var(--ink-secondary)" },
            { label: "Soiled", val: totals.soiled, color: "var(--ink-primary)" },
            { label: "Total", val: totals.total, color: "var(--ink-primary)" },
            { label: "Fresh", val: totals.fresh, color: "var(--status-green)" },
            {
              label: "Dmg / Lost",
              val: totals.dmgLost,
              color: totals.dmgLost > 0 ? "var(--edit-red)" : "var(--ink-primary)",
            },
            {
              label: "B/C",
              val: totals.bc,
              color: totals.bc > 0 ? "var(--blue-text)" : "var(--status-green)",
            },
          ].map((k) => (
            <div
              key={k.label}
              className="py-1.5 px-2 rounded-xl"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <div className="text-[10px]" style={{ color: "var(--ink-secondary)" }}>
                {k.label}
              </div>
              <div className="text-sm sm:text-base font-bold mt-0.5" style={{ color: k.color }}>
                {k.val.toLocaleString("en-IN")}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fast Entry Toolbar + Conditional Audit Legend */}
      <div id="chalan-items-toolbar" className="flex flex-col gap-2 mb-3 no-print">
        <div className="flex items-center gap-1.5">
          <div
            className="flex-1 h-9 px-2.5 rounded-xl flex items-center gap-1.5 min-w-0"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
          >
            <Search size={13} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
            <input
              type="text"
              placeholder="Search items..."
              value={lineSearch}
              onChange={(e) => setLineSearch(e.target.value)}
              className="w-full bg-transparent text-xs font-medium outline-none"
            />
            {lineSearch && (
              <button
                type="button"
                onClick={() => setLineSearch("")}
                aria-label="Clear item search"
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
              >
                <X size={11} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEntryView((v) => (v === "cards" ? "quick" : "cards"))}
            aria-label={entryView === "quick" ? "Switch to cards" : "Switch to quick list"}
            className="h-9 px-2.5 rounded-xl md:hidden flex items-center gap-1 text-[11px] font-semibold cursor-pointer shrink-0"
            style={{
              background: entryView === "quick" ? "var(--blue-tint)" : "var(--bg-subtle)",
              color: entryView === "quick" ? "var(--blue-text)" : "var(--ink-secondary)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            {entryView === "quick" ? <List size={13} /> : <LayoutGrid size={13} />}
            <span>{entryView === "quick" ? "Quick" : "Cards"}</span>
          </button>
          <button
            onClick={() => setAddItemOpen(true)}
            className="h-9 px-3 rounded-full flex items-center gap-1 text-xs font-bold text-white cursor-pointer shrink-0"
            style={{ background: "var(--blue-primary)" }}
          >
            <Plus size={13} strokeWidth={2.2} />
            <span className="hidden sm:inline">Add item / curtain size</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>

        {rewashOnly && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold" style={{ background: "rgba(217,119,6,0.12)", color: "var(--status-amber)" }}>
            <span>Showing {visibleLines.length} items with pending re-wash</span>
            <button
              type="button"
              onClick={() => setRewashOnly(false)}
              className="underline font-bold cursor-pointer"
            >
              Show all
            </button>
          </div>
        )}
      </div>

      {/* Desktop Gate Pass Table */}
      <div
        className="hidden md:block rounded-2xl overflow-hidden mb-5"
        style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
      >
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr style={{ background: "var(--bg-subtle)", borderBottom: "1px solid var(--border-hairline)" }}>
              <th className="text-left p-3 font-semibold">#</th>
              <th className="text-left p-3 font-semibold">Item</th>
              <th className="text-right p-3 font-semibold">B/F</th>
              <th className="text-right p-3 font-semibold">Soiled issued</th>
              <th className="text-right p-3 font-semibold">Fresh received</th>
              <th className="text-right p-3 font-semibold">Dmg / Lost</th>
              <th className="text-right p-3 font-semibold">B/C</th>
              <th className="text-left p-3 font-semibold">Remarks &amp; issues</th>
            </tr>
          </thead>
          <tbody>
            {visibleLines.map((line, idx) => {
              const bc = lineBc(line);
              return (
                <tr key={line.id} style={{ borderBottom: "1px solid var(--border-hairline)" }}>
                  <td className="p-3 tnum" style={{ color: "var(--ink-muted)" }}>
                    {idx + 1}
                  </td>
                  <td className="p-3">
                    <div className="font-semibold">{line.itemName}</div>
                    {(line.unit !== "piece" || line.rewashQty > 0) && (
                      <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                        {line.unit !== "piece" ? unitLabel(line.unit) : ""}
                        {line.rewashQty > 0
                          ? `${line.unit !== "piece" ? " · " : ""}${line.rewashQty} re-wash (${line.sourceRewashRef ?? "prev"})`
                          : ""}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-right tnum">{line.bfQty}</td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => handleOpenNumpad(line, "soiled")}
                      className="px-2.5 py-1 rounded-lg cursor-pointer hover:opacity-80"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
                    >
                      {renderAuditQty(line.soiledIssuedQty, line.soiledOriginalQty, line.soiledEditColor)}
                    </button>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => handleOpenNumpad(line, "fresh")}
                      className="px-2.5 py-1 rounded-lg cursor-pointer hover:opacity-80"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
                    >
                      {renderAuditQty(line.freshReceivedQty, line.freshOriginalQty, line.freshEditColor)}
                    </button>
                  </td>
                  <td className="p-3 text-right tnum font-semibold" style={{ color: line.damageLostQty > 0 ? "var(--edit-red)" : "var(--ink-muted)" }}>
                    {line.damageLostQty}
                  </td>
                  <td className="p-3 text-right tnum font-bold" style={{ color: bc > 0 ? "var(--blue-text)" : "var(--ink-primary)" }}>
                    {bc}
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                        {line.remarks || "—"}
                      </span>
                      <button
                        onClick={() => openIssueModal(line)}
                        className="h-7 px-2 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer no-print"
                        style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                      >
                        {line.rewashQty > 0 ? `Re-wash (${line.rewashQty})` : "Re-wash / Dmg"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile List: Quick Entry Mode OR Cards Mode */}
      <div className="md:hidden flex flex-col gap-2 mb-5">
        {visibleLines.length === 0 ? (
          <div
            className="p-6 rounded-2xl text-center text-xs"
            style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
          >
            No matching items. Clear search or filter.
          </div>
        ) : entryView === "quick" ? (
          visibleLines.map((line) => {
            const bc = lineBc(line);
            return (
              <div
                key={line.id}
                className="rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-snug">{line.itemName}</div>
                  <div
                    className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] tnum mt-1 leading-tight"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    <span>
                      B/F <strong style={{ color: "var(--ink-primary)" }}>{line.bfQty}</strong>
                    </span>
                    <span aria-hidden>·</span>
                    <span>
                      B/C{" "}
                      <strong style={{ color: bc > 0 ? "var(--blue-text)" : "var(--ink-primary)" }}>
                        {bc}
                      </strong>
                    </span>
                    {line.rewashQty > 0 && (
                      <>
                        <span aria-hidden>·</span>
                        <span style={{ color: "var(--blue-text)" }}>{line.rewashQty} rewash</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {renderQtyInputButton(line, "soiled", true)}
                  {renderQtyInputButton(line, "fresh", true)}
                </div>
              </div>
            );
          })
        ) : (
          visibleLines.map((line) => {
            const bc = lineBc(line);
            const cleanRemark =
              line.remarks && !(line.rewashQty > 0 && /re-?wash/i.test(line.remarks))
                ? line.remarks
                : "";
            const hasFooter = line.damageLostQty > 0 || line.rewashQty > 0 || Boolean(cleanRemark);
            return (
              <div
                key={line.id}
                className="rounded-2xl p-3.5"
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  boxShadow: "var(--card-float-shadow)",
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="text-sm font-bold leading-snug truncate">{line.itemName}</div>
                  <button
                    onClick={() => openIssueModal(line)}
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    {line.rewashQty > 0 ? `Resolve re-wash (${line.rewashQty})` : "+ Issue"}
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center tnum">
                  <div className="rounded-xl py-2 px-1 flex flex-col items-center justify-center" style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}>
                    <div className="text-[10px] flex items-center justify-center h-3.5 leading-none" style={{ color: "var(--ink-secondary)" }}>B/F</div>
                    <div className="text-sm font-bold mt-0.5 leading-tight">{line.bfQty}</div>
                  </div>
                  {renderQtyInputButton(line, "soiled")}
                  {renderQtyInputButton(line, "fresh")}
                  <div className="rounded-xl py-2 px-1 flex flex-col items-center justify-center" style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}>
                    <div className="text-[10px] flex items-center justify-center h-3.5 leading-none" style={{ color: "var(--ink-secondary)" }}>B/C</div>
                    <div className="text-sm font-bold mt-0.5 leading-tight" style={{ color: bc > 0 ? "var(--blue-text)" : "var(--ink-primary)" }}>
                      {bc}
                    </div>
                  </div>
                </div>

                {hasFooter && (
                  <div
                    className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-2 mt-2.5 text-[11px]"
                    style={{ borderTop: "1px solid var(--border-hairline)" }}
                  >
                    {line.damageLostQty > 0 && (
                      <span className="font-semibold" style={{ color: "var(--edit-red)" }}>
                        Dmg/Lost: {line.damageLostQty}
                      </span>
                    )}
                    {line.rewashQty > 0 && (
                      <span className="font-semibold" style={{ color: "var(--blue-text)" }}>
                        Re-wash: {line.rewashQty} ({line.sourceRewashRef ?? "prev"})
                      </span>
                    )}
                    {cleanRemark && (
                      <span style={{ color: "var(--ink-secondary)" }}>{cleanRemark}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Handover & Signatures Block */}
      <div
        id="chalan-handover-block"
        className="rounded-2xl p-4"
        style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold m-0">Handover &amp; Signatures</h2>
          <span
            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tnum"
            style={{
              background: signedCount === 4 ? "rgba(22,163,74,0.12)" : "var(--bg-elevated)",
              color: signedCount === 4 ? "var(--status-green)" : "var(--ink-secondary)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            {signedCount}/4 signed
          </span>
        </div>

        {(() => {
          const pickupReady = Boolean(
            chalan.signatures.soiled_hotel_issuer || chalan.signatures.soiled_laundry_collector
          );
          const deliverySigned = Boolean(chalan.signatures.fresh_laundry_deliverer);
          const methodLabel = (m: string) =>
            m === "pin" ? "Verified PIN" : m === "tap" ? "Quick sign" : m.toUpperCase();

          const groups: {
            heading: string;
            slots: { stage: SignStage; title: string; allow: boolean }[];
          }[] = [
            {
              heading: "Pickup",
              slots: [
                { stage: "soiled_hotel_issuer", title: "1. Soiled issued · Hotel", allow: role === "hotel" || role === "admin" },
                { stage: "soiled_laundry_collector", title: "2. Soiled collected · Laundry", allow: role === "laundry" || role === "admin" },
              ],
            },
            {
              heading: "Delivery",
              slots: [
                { stage: "fresh_laundry_deliverer", title: "3. Fresh delivered · Laundry", allow: role === "laundry" || role === "admin" },
                { stage: "fresh_hotel_receiver", title: "4. Fresh received · Hotel", allow: role === "hotel" || role === "admin" },
              ],
            },
          ];

          return (
            <div className="flex flex-col gap-3">
              {groups.map((grp) => (
                <div key={grp.heading} className="flex flex-col gap-1.5">
                  <div
                    className="text-[11px] font-bold uppercase tracking-wider px-0.5"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    {grp.heading}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {grp.slots.map((slot) => {
                      const sig = chalan.signatures[slot.stage];
                      const blockedRewash =
                        slot.stage === "fresh_hotel_receiver" && !closeCheck.allowed;
                      const blockedOrder =
                        (slot.stage === "fresh_laundry_deliverer" && !pickupReady) ||
                        (slot.stage === "fresh_hotel_receiver" && !blockedRewash && !deliverySigned);
                      const isBlocked = blockedRewash || blockedOrder;

                      const blockText = blockedRewash
                        ? `${totals.rewash} re-wash pending — resolve first`
                        : slot.stage === "fresh_laundry_deliverer" && !pickupReady
                          ? "Complete pickup sign-off first"
                          : slot.stage === "fresh_hotel_receiver" && !deliverySigned
                            ? "Awaiting Laundry delivery sign-off"
                            : "Awaiting signature";

                      return (
                        <div
                          key={slot.stage}
                          className="p-3 rounded-xl flex items-center justify-between gap-2"
                          style={{
                            background: "var(--bg-elevated)",
                            border: "1px solid var(--border-hairline)",
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                              {slot.title}
                            </div>
                            {sig ? (
                              <div className="mt-1">
                                <div className="text-xs font-bold flex items-center gap-1">
                                  <CheckCircle2 size={13} style={{ color: "var(--status-green)" }} />
                                  <span>{sig.signerName}</span>
                                </div>
                                <div className="text-[10px] mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                                  {methodLabel(sig.method)} · {sig.signedAt}
                                </div>
                              </div>
                            ) : (
                              <div
                                className="text-xs font-medium mt-1"
                                style={{
                                  color: blockedRewash
                                    ? "var(--status-amber)"
                                    : blockedOrder
                                      ? "var(--ink-secondary)"
                                      : "var(--ink-muted)",
                                }}
                              >
                                {blockText}
                              </div>
                            )}
                          </div>

                          {sig ? (
                            role === "admin" ? (
                              resignConfirmStage === slot.stage ? (
                                <div className="flex items-center gap-1 shrink-0 no-print">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResignConfirmStage(null);
                                      setSignStage(slot.stage);
                                    }}
                                    className="h-7 px-2.5 rounded-full text-[11px] font-bold text-white cursor-pointer"
                                    style={{ background: "var(--blue-primary)" }}
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setResignConfirmStage(null)}
                                    className="h-7 px-2 rounded-full text-[11px] font-semibold cursor-pointer"
                                    style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setResignConfirmStage(slot.stage)}
                                  className="h-8 px-2.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer no-print"
                                  style={{
                                    background: "var(--bg-subtle)",
                                    color: "var(--ink-secondary)",
                                    border: "1px solid var(--border-hairline)",
                                  }}
                                >
                                  Re-sign
                                </button>
                              )
                            ) : (
                              <span
                                className="h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                                style={{
                                  background: "rgba(22,163,74,0.12)",
                                  color: "var(--status-green)",
                                }}
                              >
                                Verified
                              </span>
                            )
                          ) : blockedRewash ? (
                            <button
                              type="button"
                              onClick={openRewashFilter}
                              className="h-8 px-3 rounded-full text-xs font-bold shrink-0 cursor-pointer no-print"
                              style={{
                                background: "rgba(217,119,6,0.14)",
                                color: "var(--status-amber)",
                              }}
                            >
                              Resolve →
                            </button>
                          ) : (
                            slot.allow && (
                              <button
                                disabled={isBlocked}
                                onClick={() => setSignStage(slot.stage)}
                                className="h-8 px-3 rounded-full text-xs font-bold shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed no-print"
                                style={{
                                  background: isBlocked ? "var(--bg-subtle)" : "var(--blue-primary)",
                                  color: isBlocked ? "var(--ink-secondary)" : "#FFFFFF",
                                  border: isBlocked ? "1px solid var(--border-hairline)" : "none",
                                }}
                              >
                                {isBlocked ? "Locked" : "Sign"}
                              </button>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      {/* Fast Numpad Modal (S2) */}
      {numpadTarget && (
        <NumpadModal
          line={numpadTarget.line}
          field={numpadTarget.field}
          requireEditRequest={isFieldLocked(numpadTarget.field)}
          onClose={() => setNumpadTarget(null)}
          onSaveDirect={(qty, extra) => {
            updateChalanLineQty(chalan.id, numpadTarget.line.id, numpadTarget.field, qty, extra);
            setNumpadTarget(null);
            showToast(`Updated ${numpadTarget.line.itemName}`);
          }}
          onSaveAndNext={handleSaveAndNext}
          onSubmitEditRequest={(requestedQty, reason) => {
            submitEditRequest({
              hotelId: hotel.id,
              chalanId: chalan.id,
              chalanNo: chalan.chalanNo,
              lineId: numpadTarget.line.id,
              itemName: numpadTarget.line.itemName,
              field: numpadTarget.field,
              previousQty:
                numpadTarget.field === "soiled"
                  ? numpadTarget.line.soiledIssuedQty
                  : numpadTarget.line.freshReceivedQty,
              requestedQty,
              reason,
              requestedBy: `${activeHotelMember?.name ?? hotel.name} (${hotel.name})`,
            });
            setNumpadTarget(null);
            showToast("Edit request sent to Laundry for approval");
          }}
        />
      )}

      {/* 4-Role Signature Modal (S3) */}
      {signStage && (
        <SignatureModal
          stage={signStage}
          stageTitle={stageLabels[signStage]}
          summaryLine={`Chalan #${chalan.chalanNo} · ${role === "hotel" ? hotel.name : hotel.shortName} · Soiled: ${totals.soiled} pcs · Fresh: ${totals.fresh} pcs`}
          suggestedPeople={suggestedSignersForStage(signStage)}
          onClose={() => setSignStage(null)}
          onConfirm={(sig) => {
            const res = signChalanStage(chalan.id, sig);
            setSignStage(null);
            if (!res.ok) {
              showToast(res.error ?? "Cannot close chalan with pending re-wash");
              return;
            }
            showToast(`Signed: ${sig.signerName}`);
          }}
        />
      )}

      {/* Add Custom Item / Sq. Ft. Size Modal */}
      {addItemOpen && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
          onClick={() => setAddItemOpen(false)}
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
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold m-0">Add item or curtain size</h3>
              <button
                onClick={() => setAddItemOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: "var(--bg-subtle)" }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Item name (e.g., Curtain, Duster, Blanket)
                </label>
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl text-sm outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                    Section
                  </label>
                  <select
                    value={newSection}
                    onChange={(e) => setNewSection(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl text-xs font-semibold outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    <option value="PARTICULARS">Room Linen</option>
                    <option value="BATH LINEN">Bath Linen</option>
                    <option value="F&B LINEN">F&amp;B Linen</option>
                    <option value="STAFF LAUNDRY">Uniform / Staff</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                    Unit
                  </label>
                  <select
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value as RateUnit)}
                    className="w-full h-11 px-3 rounded-xl text-xs font-semibold outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    <option value="piece">Per piece</option>
                    <option value="kg">Per kg</option>
                    <option value="sqft">Per sq. ft.</option>
                  </select>
                </div>
              </div>

              {newUnit === "sqft" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                      Width (ft)
                    </label>
                    <input
                      type="number"
                      value={newWidthFt}
                      onChange={(e) => setNewWidthFt(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl text-sm tnum outline-none"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                      Height (ft)
                    </label>
                    <input
                      type="number"
                      value={newHeightFt}
                      onChange={(e) => setNewHeightFt(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl text-sm tnum outline-none"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    />
                  </div>
                </div>
              )}

              {newUnit === "kg" && (
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                    Total weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={newWeightKg}
                    onChange={(e) => setNewWeightKg(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl text-sm tnum outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Piece quantity (always tracked)
                </label>
                <input
                  type="number"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl text-sm font-bold tnum outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>

              <button
                onClick={() => {
                  addCustomLineToChalan(chalan.id, {
                    itemName: newItemName.trim() || "Custom Item",
                    section: newSection,
                    unit: newUnit,
                    qty: parseInt(newQty || "0", 10) || 0,
                    widthFt: newUnit === "sqft" ? parseFloat(newWidthFt || "0") : undefined,
                    heightFt: newUnit === "sqft" ? parseFloat(newHeightFt || "0") : undefined,
                    weightKg: newUnit === "kg" ? parseFloat(newWeightKg || "0") : undefined,
                  });
                  setAddItemOpen(false);
                  showToast("Added separate line item to chalan");
                }}
                className="w-full h-12 rounded-full text-sm font-bold text-white cursor-pointer mt-1"
                style={{ background: "var(--blue-primary)" }}
              >
                Add to chalan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* S4 — Re-wash Loop & Combined Damaged / Lost Modal */}
      {issueLine && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
          onClick={() => setIssueLine(null)}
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
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold m-0">Re-wash or Damaged / Lost</h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                  {issueLine.itemName} · Chalan #{chalan.chalanNo}
                  {issueLine.rewashQty > 0 ? ` · ${issueLine.rewashQty} out for re-wash` : ""}
                </p>
              </div>
              <button
                onClick={() => setIssueLine(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: "var(--bg-subtle)" }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 mb-3">
              {(
                [
                  { id: "rewash_send", label: "Send Re-wash", Icon: RotateCcw },
                  { id: "damage_lost", label: "Damaged / Lost", Icon: AlertTriangle },
                  ...(issueLine.rewashQty > 0
                    ? [
                        { id: "rewash_back_fresh" as LineIssueAction, label: "Re-wash → Fresh", Icon: CheckCircle2 },
                        { id: "rewash_back_damaged" as LineIssueAction, label: "Re-wash → Dmg/Lost", Icon: Shield },
                      ]
                    : []),
                ] as { id: LineIssueAction; label: string; Icon: typeof RotateCcw }[]
              ).map(({ id, label, Icon }) => {
                const active = issueAction === id;
                return (
                  <button
                    key={id}
                    onClick={() => setIssueAction(id)}
                    className="h-11 px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
                    style={{
                      background: active ? "var(--blue-tint)" : "var(--bg-subtle)",
                      color: active ? "var(--blue-text)" : "var(--ink-secondary)",
                      border: active ? "1px solid var(--blue-text)" : "1px solid var(--border-hairline)",
                    }}
                  >
                    <Icon size={14} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  placeholder="Piece quantity"
                  value={issueQty}
                  onChange={(e) => setIssueQty(e.target.value)}
                  className="flex-1 h-11 px-3 rounded-xl text-sm font-bold tnum outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
                {[1, 5, 10].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setIssueQty(String((parseInt(issueQty || "0", 10) || 0) + d))}
                    className="h-11 px-3 rounded-xl text-xs font-bold tnum cursor-pointer"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    +{d}
                  </button>
                ))}
              </div>

              {issueAction === "damage_lost" && (
                <div className="flex flex-wrap gap-1.5">
                  {["Torn / Damaged", "Permanent Stain", "Lost / Missing"].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setIssueRemarks(tag)}
                      className="h-7 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer"
                      style={{
                        background: issueRemarks === tag ? "var(--blue-tint)" : "var(--bg-subtle)",
                        color: issueRemarks === tag ? "var(--blue-text)" : "var(--ink-secondary)",
                        border: "1px solid var(--border-hairline)",
                      }}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}

              {issueAction === "rewash_send" && (
                <input
                  type="text"
                  placeholder={`Original chalan / date (e.g., #${chalan.chalanNo} · ${formattedChalanDate})`}
                  value={issueSourceRef}
                  onChange={(e) => setIssueSourceRef(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl text-xs outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              )}

              <input
                type="text"
                placeholder="Remarks (e.g., Oil stain / Torn corner)"
                value={issueRemarks}
                onChange={(e) => setIssueRemarks(e.target.value)}
                className="w-full h-11 px-3 rounded-xl text-xs outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />

              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoOpenTicket}
                  onChange={(e) => setAlsoOpenTicket(e.target.checked)}
                />
                <span>Also open a service ticket</span>
              </label>

              <div className="text-[11px] leading-snug" style={{ color: "var(--ink-secondary)" }}>
                {issueAction === "rewash_send"
                  ? "Moves pieces out of Fresh back into B/C and re-opens this chalan until returned. Zero double-billing."
                  : issueAction === "rewash_back_fresh"
                    ? "Marks returned re-wash pieces as Fresh (added back to delivered count & unlocks closing)."
                    : "Combined under Damaged / Lost on the chalan and excluded from billing & pending balance."}
              </div>

              <button
                onClick={() => {
                  const qtyNum = Math.max(1, parseInt(issueQty || "1", 10) || 1);
                  recordLineIssue(chalan.id, issueLine.id, issueAction, qtyNum, issueRemarks, issueSourceRef);
                  if (alsoOpenTicket) {
                    const who =
                      role === "hotel"
                        ? hotel.staffList.find((s) => s.id === activeHotelStaffId)?.name ?? hotel.name
                        : role === "laundry"
                          ? activeStaff?.name ?? "Laundry Staff"
                          : "CNC Admin";
                    addTicket({
                      hotelId: hotel.id,
                      chalanNo: chalan.chalanNo,
                      raisedByRole: role ?? "admin",
                      raisedByName: who,
                      category:
                        issueAction === "rewash_send" ? "Re-wash / Stain attention" : "Damage note",
                      title: `${qtyNum} ${issueLine.itemName} · ${issueAction.replace(/_/g, " ")}`,
                      message: issueRemarks || `Logged on Chalan #${chalan.chalanNo}`,
                    });
                  }
                  setIssueLine(null);
                  showToast("Issue saved to chalan");
                }}
                className="w-full h-11 rounded-full text-sm font-bold text-white cursor-pointer"
                style={{ background: "var(--blue-primary)" }}
              >
                Save issue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
