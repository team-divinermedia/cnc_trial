"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Building2,
  Check,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  MoreHorizontal,
  Plus,
  Search,
  Share2,
  Ticket,
  Upload,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { AppShell, NavTab, NotificationNavigateTarget } from "@/components/AppShell";
import { ChalanSheet } from "@/components/ChalanSheet";
import { BinoriMatrix } from "@/components/BinoriMatrix";
import { ExpensesLedger } from "@/components/ExpensesLedger";
import { HotelQRModal } from "@/components/HotelQRModal";
import { HotelAvatar } from "@/components/HotelAvatar";
import { HotelProfilePage, HotelProfileSection } from "@/components/HotelProfilePage";
import {
  BarTrendChart,
  EditorialHeroKPI,
  FourUpActionDock,
} from "@/components/V3Widgets";
import {
  chalanAgeDays,
  chalanTotals,
  findMissingRateRows,
  formatChalanDateRange,
  formatINR,
  formatRate,
  formatShortDate,
  getMonthLabel,
  hotelLateMetrics,
  isChalanOver3Days,
  lineBillableMultiplier,
  REFERENCE_TODAY_ISO,
  resolveRateForMonth,
  todayLocalIso,
  unitLabel,
} from "@/lib/calc";
import { buildMonthlyMatrix } from "@/lib/matrixBuilder";
import {
  exportAllBillsZip,
  exportRateTemplateExcel,
  ParsedRateRow,
  parseRateCsvText,
  parseRateUploadFile,
  shareWhatsAppText,
} from "@/lib/export";
import { Chalan, GarmentItem, RateUnit } from "@/types/laundry";

/** Computes estimated billing across a list of chalans for a YYYY-MM month. */
function computeMonthChalanBilling(chalanList: Chalan[], garments: GarmentItem[], monthIso: string): number {
  return chalanList
    .filter((c) => c.date.startsWith(monthIso))
    .reduce((sum, c) => {
      const hotelGarments = garments.filter((g) => g.hotelId === c.hotelId);
      return (
        sum +
        c.lines.reduce((ls, line) => {
          const g = hotelGarments.find(
            (item) =>
              item.id === line.garmentItemId ||
              item.name.toLowerCase() === line.itemName.toLowerCase()
          );
          const rate = g ? resolveRateForMonth(g.rates, monthIso)?.rate ?? 14.5 : 14.5;
          return ls + lineBillableMultiplier(line) * rate;
        }, 0)
      );
    }, 0);
}

export function AdminPanel() {
  const {
    hotels,
    garments,
    chalans,
    editRequests,
    tickets,
    expenses,
    laundryStaff,
    hideMoney,
    toggleHideMoney,
    createChalan,
    reviewEditRequest,
    updateGarmentRate,
    bulkApplyGarmentRates,
    addGarmentItem,
    addHotel,
    updateHotelShortName,
    addLaundryStaff,
    toggleTicketStatus,
  } = useApp();

  const [tab, setTab] = useState<"home" | "chalans" | "hotels" | "summary" | "issues" | "expenses">(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "chalans" || t === "hotels" || t === "summary" || t === "issues" || t === "expenses") return t;
    }
    return "home";
  });
  const [openChalanId, setOpenChalanId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("chalan");
    }
    return null;
  });
  const [selectedHotelId, setSelectedHotelId] = useState<string | null>(null);
  const [hotelScrollSection, setHotelScrollSection] = useState<HotelProfileSection | null>(null);
  const [chalanFilter, setChalanFilter] = useState<"all" | "pending" | "closed">("all");
  const [hotelFilterId, setHotelFilterId] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [hotelSearch, setHotelSearch] = useState("");
  const [hotelStatusFilter, setHotelStatusFilter] = useState<"all" | "pending" | "clear">("all");

  // Summary screen state
  const [summaryPeriod, setSummaryPeriod] = useState<"today" | "week" | "month" | "custom">("month");
  const [summaryHotelId, setSummaryHotelId] = useState<string>("binori");
  const [summaryMonth, setSummaryMonth] = useState<string>("2026-11");
  const [customFromDate, setCustomFromDate] = useState<string>("2026-11-10");
  const [customToDate, setCustomToDate] = useState<string>("2026-11-20");

  // Modals
  const [newChalanModal, setNewChalanModal] = useState(false);
  const [ncHotelId, setNcHotelId] = useState("hillock");
  const [ncDept, setNcDept] = useState("All Categories");
  const [ncDate, setNcDate] = useState(() => todayLocalIso());

  const [rateEditModal, setRateEditModal] = useState<{
    garmentId: string;
    name: string;
    unit: RateUnit;
    rate: string;
    month: string;
  } | null>(null);

  const [newHotelModal, setNewHotelModal] = useState(false);
  const [nhName, setNhName] = useState("");
  const [nhCode, setNhCode] = useState("");
  const [nhCodeEdited, setNhCodeEdited] = useState(false);
  const [nhShortName, setNhShortName] = useState("");
  const [nhShortEdited, setNhShortEdited] = useState(false);
  const [nhAddress, setNhAddress] = useState("");
  const [nhPhone, setNhPhone] = useState("");
  const [nhPin, setNhPin] = useState("1234");
  const [nhError, setNhError] = useState<string | null>(null);

  const slugifyHotelCode = (name: string) =>
    name
      .toLowerCase()
      .replace(/^the\s+/i, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

  const deriveDefaultShortName = (name: string) =>
    name.trim().replace(/^the\s+/i, "").split(/\s+/)[0] || "";

  const resetNewHotelForm = () => {
    setNhName("");
    setNhCode("");
    setNhCodeEdited(false);
    setNhShortName("");
    setNhShortEdited(false);
    setNhAddress("");
    setNhPhone("");
    setNhPin("1234");
    setNhError(null);
  };

  const [newGarmentName, setNewGarmentName] = useState("");
  const [newGarmentRate, setNewGarmentRate] = useState("15");
  const [newGarmentUnit, setNewGarmentUnit] = useState<RateUnit>("piece");
  const [addGarmentModal, setAddGarmentModal] = useState(false);

  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffPhone, setNewStaffPhone] = useState("");
  const [newStaffRole, setNewStaffRole] = useState("Pickup Driver");

  // New V4-inspired features: QR card, Late >3d alerts, Bulk rate upload, Send All Bills ZIP, Expenses
  const [qrHotelId, setQrHotelId] = useState<string | null>(null);
  const [bulkRateOpen, setBulkRateOpen] = useState(false);
  const [bulkMonth, setBulkMonth] = useState("2026-12");
  const [bulkCsvPaste, setBulkCsvPaste] = useState("");
  const [bulkParsed, setBulkParsed] = useState<{ valid: ParsedRateRow[]; errors: ParsedRateRow[] } | null>(null);
  const [bulkFeedback, setBulkFeedback] = useState<string | null>(null);
  const [sendAllBillsOpen, setSendAllBillsOpen] = useState(false);
  const [zipDownloading, setZipDownloading] = useState(false);
  const [sentBillMap, setSentBillMap] = useState<Record<string, boolean>>({});
  const [issueScope, setIssueScope] = useState<"all" | "late" | "edits" | "tickets">("all");
  const [inspectEditId, setInspectEditId] = useState<string | null>(null);
  const [inspectTicketId, setInspectTicketId] = useState<string | null>(null);
  const [openExpenseAddSignal, setOpenExpenseAddSignal] = useState(0);

  const pendingEdits = editRequests.filter((e) => e.status === "pending");
  const openTickets = tickets.filter((t) => t.status === "open");
  const over3Chalans = chalans.filter((c) => isChalanOver3Days(c));
  const rewashOpenChalans = chalans.filter((c) => chalanTotals(c).rewash > 0);
  const totalAlertsCount = pendingEdits.length + openTickets.length + over3Chalans.length;

  const tabs: NavTab[] = [
    { id: "chalans", label: "Chalans", icon: "chalans" },
    { id: "hotels", label: "Hotels", icon: "hotels" },
    { id: "summary", label: "Summary", icon: "summary" },
    { id: "issues", label: "Issues", icon: "issues", badge: totalAlertsCount || undefined },
    { id: "expenses", label: "Expenses", icon: "expenses" },
  ];

  // Aggregate metrics across all hotels
  const allTotals = chalans.reduce(
    (acc, c) => {
      const t = chalanTotals(c);
      return {
        soiled: acc.soiled + t.soiled,
        fresh: acc.fresh + t.fresh,
        bc: acc.bc + t.bc,
        dmgLost: acc.dmgLost + t.dmgLost,
      };
    },
    { soiled: 0, fresh: 0, bc: 0, dmgLost: 0 }
  );

  const binoriNovRows = buildMonthlyMatrix("binori", "2026-11", chalans, garments, "delivered");
  const binoriAmt = binoriNovRows.reduce(
    (s, r) => s + r.dailyCounts.reduce((a, b) => a + b, 0) * r.rate,
    0
  );

  // Dynamic MTD billing & expenses across all hotels for the current month
  const currentMonth = REFERENCE_TODAY_ISO.slice(0, 7);
  const currentMonthShort = getMonthLabel(currentMonth).slice(0, 3);
  const monthExpenses = expenses.filter((e) => e.date.startsWith(currentMonth));
  const monthExpensesTotal = monthExpenses.reduce((s, e) => s + e.amount, 0);
  const monthExpensesUnpaid = monthExpenses
    .filter((e) => !e.paid)
    .reduce((s, e) => s + e.amount, 0);
  const estTotalBilling = computeMonthChalanBilling(chalans, garments, currentMonth);

  const handleNotificationNavigate = (target: NotificationNavigateTarget) => {
    if (target.chalanId) {
      setOpenChalanId(target.chalanId);
      return;
    }
    if (target.hotelId && target.tab === "hotels") {
      setOpenChalanId(null);
      setSelectedHotelId(target.hotelId);
      setTab("hotels");
      return;
    }
    if (
      target.tab === "chalans" ||
      target.tab === "hotels" ||
      target.tab === "summary" ||
      target.tab === "issues" ||
      target.tab === "expenses"
    ) {
      setOpenChalanId(null);
      setSelectedHotelId(null);
      setTab(target.tab);
    }
  };

  if (openChalanId) {
    return (
      <AppShell
        tabs={tabs}
        activeTab="chalans"
        onTabChange={(id) => {
          setOpenChalanId(null);
          setTab(id as typeof tab);
        }}
        identityLabel="CNC Admin"
        identitySub="Owner dashboard"
        showHomePill
        onAvatarClick={() => {
          setSelectedHotelId(null);
          setOpenChalanId(null);
          setTab("home");
        }}
        onNotificationNavigate={handleNotificationNavigate}
      >
        <ChalanSheet
          chalanId={openChalanId}
          onBack={() => setOpenChalanId(null)}
          onSelectChalan={(id) => setOpenChalanId(id)}
        />
      </AppShell>
    );
  }

  const uniqueDates = Array.from(new Set(chalans.map((c) => c.date))).sort((a, b) =>
    b.localeCompare(a)
  );

  const isChalanPending = (c: Chalan) => {
    const t = chalanTotals(c);
    return c.washStatus !== "done" || t.bc > 0 || t.rewash > 0;
  };

  const compareChalansByPending = (a: Chalan, b: Chalan) => {
    const aBc = chalanTotals(a).bc;
    const bBc = chalanTotals(b).bc;
    if (bBc !== aBc) return bBc - aBc;
    const aOpen = isChalanPending(a) ? 1 : 0;
    const bOpen = isChalanPending(b) ? 1 : 0;
    if (bOpen !== aOpen) return bOpen - aOpen;
    return b.date.localeCompare(a.date);
  };

  const renderChalanFilterBar = (fullWidthOnDesktop = false) => (
    <div
      className={`grid grid-cols-3 sm:inline-grid p-1 rounded-full gap-1 ${
        fullWidthOnDesktop ? "self-stretch sm:self-start" : ""
      }`}
      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
    >
      {(
        [
          { id: "all", label: "All" },
          { id: "pending", label: "Pending" },
          { id: "closed", label: "Closed" },
        ] as const
      ).map((f) => {
        const active = chalanFilter === f.id;
        return (
          <button
            key={f.id}
            type="button"
            onClick={() => setChalanFilter(f.id)}
            className="h-8 px-4 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
            style={{
              background: active ? "var(--mono-cta-bg)" : "transparent",
              color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
            }}
          >
            {f.label}
          </button>
        );
      })}
    </div>
  );

  const matchesChalanTabFilter = (c: Chalan) => {
    if (chalanFilter === "pending") return isChalanPending(c);
    if (chalanFilter === "closed") return !isChalanPending(c);
    return true;
  };

  const homeChalans = chalans
    .filter(matchesChalanTabFilter)
    .sort(compareChalansByPending);

  const filteredChalans = chalans
    .filter((c) => {
      if (hotelFilterId !== "all" && c.hotelId !== hotelFilterId) return false;
      if (tab === "chalans" && dateFilter !== "all" && c.date !== dateFilter) return false;
      if (!matchesChalanTabFilter(c)) return false;
      if (searchQuery) {
        const h = hotels.find((x) => x.id === c.hotelId);
        const q = searchQuery.toLowerCase();
        return (
          c.chalanNo.toLowerCase().includes(q) ||
          c.department.toLowerCase().includes(q) ||
          (h?.name.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    })
    .sort(compareChalansByPending);

  const activeHotelDetail = hotels.find((h) => h.id === selectedHotelId);

  const renderChalanStatGrid = (sum: { bf: number; soiled: number; fresh: number; bc: number }) => (
    <div className="grid grid-cols-4 gap-1.5 text-center tnum w-full">
      {[
        { label: "B/F", value: sum.bf, color: "var(--ink-secondary)" },
        { label: "Soiled", value: sum.soiled, color: "var(--ink-primary)" },
        { label: "Fresh", value: sum.fresh, color: "var(--status-green)" },
        {
          label: "B/C",
          value: sum.bc,
          color: sum.bc > 0 ? "var(--blue-text)" : "var(--status-green)",
        },
      ].map((stat) => (
        <div
          key={stat.label}
          className="py-2 px-1.5 rounded-xl"
          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
        >
          <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
            {stat.label}
          </div>
          <div className="text-[15px] sm:text-base font-bold mt-0.5" style={{ color: stat.color }}>
            {stat.value.toLocaleString("en-IN")}
          </div>
        </div>
      ))}
    </div>
  );

  const renderSingleChalanCard = (c: Chalan, key: string) => {
    const h = hotels.find((x) => x.id === c.hotelId);
    const t = chalanTotals(c);
    const allDone = c.washStatus === "done" && t.bc === 0;
    const isOver3 = isChalanOver3Days(c);
    const hasRedEdit = c.lines.some((l) => l.soiledEditColor === "red" || l.freshEditColor === "red");
    const hasBlueEdit = c.lines.some((l) => l.soiledEditColor === "blue" || l.freshEditColor === "blue");
    const pickupSigns =
      (c.signatures.soiled_hotel_issuer ? 1 : 0) + (c.signatures.soiled_laundry_collector ? 1 : 0);
    const deliverySigns =
      (c.signatures.fresh_laundry_deliverer ? 1 : 0) + (c.signatures.fresh_hotel_receiver ? 1 : 0);
    const formattedDate = new Date(c.date + "T00:00:00").toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    return (
      <button
        key={key}
        type="button"
        onClick={() => setOpenChalanId(c.id)}
        className="p-4 rounded-[22px] flex flex-col gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform w-full"
        style={{
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-hairline)",
          boxShadow: "var(--card-float-shadow)",
        }}
      >
        <div className="flex items-start gap-3 w-full">
          <HotelAvatar hotel={h ?? { shortName: "H", name: "Hotel" }} size="md" highlighted={!allDone} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2 w-full">
              <span className="text-sm font-bold leading-snug">{h?.name ?? "Hotel"}</span>
              <ChevronRight size={15} className="shrink-0 mt-0.5" style={{ color: "var(--ink-muted)" }} />
            </div>
            <div className="flex items-center justify-between gap-2 mt-1 w-full">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="text-[11px] font-bold px-2 py-0.5 rounded-full tnum shrink-0 whitespace-nowrap"
                  style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                >
                  #{c.chalanNo}
                </span>
                <span className="text-xs whitespace-nowrap" style={{ color: "var(--ink-secondary)" }}>
                  {formattedDate}
                </span>
              </div>
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full capitalize shrink-0 whitespace-nowrap"
                style={{
                  background: allDone ? "rgba(22,163,74,0.12)" : "var(--blue-tint)",
                  color: allDone
                    ? "var(--status-green)"
                    : c.washStatus === "washing"
                      ? "var(--blue-text)"
                      : "var(--status-amber)",
                }}
              >
                {allDone ? "Done" : c.washStatus}
              </span>
            </div>
          </div>
        </div>

        {renderChalanStatGrid(t)}

        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] w-full tnum"
          style={{ borderTop: "1px solid var(--border-hairline)" }}
        >
          <span style={{ color: "var(--ink-secondary)" }}>
            Pickup {pickupSigns}/2 · Delivery {deliverySigns}/2
          </span>

          <div className="flex items-center gap-1 flex-wrap justify-end">
            {isOver3 && (
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{ background: "rgba(217,119,6,0.14)", color: "var(--status-amber)" }}
              >
                &gt;3d
              </span>
            )}
            {t.rewash > 0 && (
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
              >
                {t.rewash} rewash
              </span>
            )}
            {(hasRedEdit || hasBlueEdit) && (
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{
                  background: hasRedEdit ? "rgba(220,38,38,0.10)" : "var(--blue-tint)",
                  color: hasRedEdit ? "var(--edit-red)" : "var(--edit-blue)",
                }}
              >
                {hasRedEdit ? "Laundry edited" : "Hotel edited"}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  const adminHero =
    tab === "home" ? (
      <div className="flex flex-col gap-5">
        <EditorialHeroKPI
          subtitle={`Est. ${currentMonthShort} MTD billing`}
          value={hideMoney ? "₹ ••••••" : formatINR(estTotalBilling, 0)}
          secondaryLine={
            hideMoney
              ? `${currentMonthShort} expenses: ₹ ••••`
              : monthExpensesUnpaid > 0
                ? `${currentMonthShort} expenses: ${formatINR(monthExpensesTotal, 0)} · ${formatINR(monthExpensesUnpaid, 0)} unpaid`
                : `${currentMonthShort} expenses: ${formatINR(monthExpensesTotal, 0)} · All paid`
          }
          onSecondaryClick={() => setTab("expenses")}
          rightAdornment={
            <button
              onClick={toggleHideMoney}
              aria-label="Toggle billing visibility"
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer backdrop-blur-sm"
              style={{
                background: "var(--bg-elevated)",
                color: "var(--ink-secondary)",
                border: "1px solid var(--border-hairline)",
              }}
            >
              {hideMoney ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          }
          pillText={(() => {
            const urgentCount = over3Chalans.length + rewashOpenChalans.length;
            if (totalAlertsCount === 0 && urgentCount === 0) {
              return "0 open issues · All clear";
            }
            return urgentCount > 0 ? (
              <>
                <span>
                  {totalAlertsCount} open {totalAlertsCount === 1 ? "issue" : "issues"} ·{" "}
                </span>
                <span className="font-bold" style={{ color: "var(--edit-red)" }}>
                  {urgentCount} urgent
                </span>
              </>
            ) : (
              `${totalAlertsCount} open ${totalAlertsCount === 1 ? "issue" : "issues"}`
            );
          })()}
          onPillClick={() => setTab("issues")}
        />

        {/* 2-Up Editorial Quick Actions (New Chalan & Add Expense) */}
        <FourUpActionDock
          actions={[
            {
              label: "New Chalan",
              icon: <Plus size={20} strokeWidth={2.2} />,
              tone: "dark",
              onClick: () => setNewChalanModal(true),
            },
            {
              label: "Add Expense",
              icon: <Wallet size={19} strokeWidth={2} />,
              tone: "sky",
              onClick: () => {
                setOpenExpenseAddSignal((n) => n + 1);
                setTab("expenses");
              },
            },
          ]}
        />

        {/* Your Hotels Grid (2 Rows of Circular Avatars + Issue Dot) */}
        <div
          className="rounded-[22px] px-2.5 py-3.5 sm:p-3.5 flex flex-col gap-3 backdrop-blur-md"
          style={{
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-hairline)",
            boxShadow: "var(--card-float-shadow)",
          }}
        >
          <div className="flex items-center justify-between px-1 sm:px-0.5">
            <h3 className="text-sm font-bold m-0">Your hotels</h3>
            <button
              type="button"
              onClick={() => setTab("hotels")}
              className="text-xs font-semibold cursor-pointer"
              style={{ color: "var(--blue-text)" }}
            >
              View all ({hotels.length})
            </button>
          </div>

          <div className="grid grid-cols-5 md:grid-cols-10 gap-y-3 gap-x-0.5 sm:gap-x-1 pt-0.5">
            {hotels.slice(0, 10).map((h) => {
              const hasEdit = editRequests.some((e) => e.hotelId === h.id && e.status === "pending");
              const hasTicket = tickets.some((t) => t.hotelId === h.id && t.status === "open");
              const hasLate = hotelLateMetrics(h.id, chalans).over3Chalans > 0;
              const hasRewash = chalans.some((c) => c.hotelId === h.id && chalanTotals(c).rewash > 0);
              const hasIssue = hasEdit || hasTicket || hasLate || hasRewash;
              const pendingBc = chalans
                .filter((c) => c.hotelId === h.id)
                .reduce((s, c) => s + chalanTotals(c).bc, 0);

              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setSelectedHotelId(h.id);
                    setHotelScrollSection(hasIssue ? "issues" : pendingBc > 0 ? "pending" : "info");
                    setTab("hotels");
                  }}
                  className="flex flex-col items-center gap-1 min-w-0 cursor-pointer group"
                >
                  <div className="relative group-active:scale-95 transition-transform">
                    <HotelAvatar hotel={h} size="md" highlighted={hasIssue} />
                    {hasIssue && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2"
                        style={{ background: "var(--blue-primary)", borderColor: "var(--bg-canvas)" }}
                      />
                    )}
                  </div>
                  <span
                    className="text-[10px] sm:text-[11px] font-semibold leading-tight tracking-[-0.015em] max-w-full truncate text-center"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {h.shortName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    ) : undefined;

  return (
    <AppShell
      tabs={tabs}
      activeTab={tab}
      onTabChange={(id) => {
        setSelectedHotelId(null);
        setTab(id as typeof tab);
      }}
      identityLabel="CNC Admin"
      identitySub="Concept N Contact"
      showHomePill={tab !== "home"}
      onAvatarClick={() => {
        setSelectedHotelId(null);
        setTab("home");
      }}
      onNotificationNavigate={handleNotificationNavigate}
      heroContent={adminHero}
    >
      {/* SCREEN A1 — ADMIN HOME */}
      {tab === "home" && (
        <div className="flex flex-col gap-5">
          {/* Recent Chalans (Auto-sorted Highest Pending First) */}
          <section>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2.5">
              <h2 className="text-base font-bold m-0">Recent chalans</h2>
              {renderChalanFilterBar()}
            </div>

            <div className="flex flex-col gap-2.5">
              {homeChalans.length === 0 ? (
                <div
                  className="p-6 rounded-2xl text-center text-xs"
                  style={{
                    background: "var(--bg-elevated)",
                    color: "var(--ink-secondary)",
                    border: "1px solid var(--border-hairline)",
                  }}
                >
                  No chalans match this filter.
                </div>
              ) : (
                homeChalans.map((c) => renderSingleChalanCard(c, c.id))
              )}
            </div>
          </section>
        </div>
      )}

      {/* SCREEN A2 — ALL CHALANS */}
      {tab === "chalans" && (
        <div className="flex flex-col gap-3.5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight m-0">Chalans</h1>
              <p className="text-xs m-0 mt-0.5 tnum" style={{ color: "var(--ink-secondary)" }}>
                {filteredChalans.length} {filteredChalans.length === 1 ? "chalan" : "chalans"} ·{" "}
                {filteredChalans.reduce((s, c) => s + chalanTotals(c).bc, 0).toLocaleString("en-IN")} pcs B/C
              </p>
            </div>
            <button
              onClick={() => setNewChalanModal(true)}
              className="h-9 px-3.5 rounded-full text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
              style={{ background: "var(--blue-primary)" }}
            >
              + New Chalan
            </button>
          </div>

          {/* Search + Side-by-Side Hotel & Date Filters */}
          <div className="flex flex-col gap-2">
            <div
              className="h-10 px-3.5 rounded-xl flex items-center gap-2"
              style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
            >
              <Search size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
              <input
                type="text"
                placeholder="Search chalan #, hotel, or item"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs font-medium outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                  style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={hotelFilterId}
                onChange={(e) => setHotelFilterId(e.target.value)}
                className="h-10 px-3 rounded-xl text-xs font-semibold outline-none truncate"
                style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
              >
                <option value="all">All hotels ({hotels.length})</option>
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-10 px-3 rounded-xl text-xs font-semibold outline-none tnum"
                style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
              >
                <option value="all">All dates</option>
                {uniqueDates.map((d) => {
                  const formatted = new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  });
                  return (
                    <option key={d} value={d}>
                      {formatted}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Segmented Status Filter Bar */}
          {renderChalanFilterBar(true)}

          {/* Grouped Chalan Cards (Unified 1-card view when 1 chalan/day, expandable list when multiple) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
            {(() => {
              const groups: { key: string; hotelId: string; date: string; items: typeof filteredChalans }[] = [];
              const map = new Map<string, (typeof groups)[number]>();
              for (const c of filteredChalans) {
                const key = `${c.hotelId}__${c.date}`;
                let g = map.get(key);
                if (!g) {
                  g = { key, hotelId: c.hotelId, date: c.date, items: [] };
                  map.set(key, g);
                  groups.push(g);
                }
                g.items.push(c);
              }

              if (groups.length === 0) {
                return (
                  <div
                    className="p-6 rounded-2xl text-center text-xs col-span-full"
                    style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
                  >
                    No chalans match this filter.
                  </div>
                );
              }

              return groups.map((grp) => {
                const h = hotels.find((x) => x.id === grp.hotelId);
                const sum = grp.items.reduce(
                  (acc, c) => {
                    const t = chalanTotals(c);
                    return {
                      bf: acc.bf + t.bf,
                      soiled: acc.soiled + t.soiled,
                      fresh: acc.fresh + t.fresh,
                      bc: acc.bc + t.bc,
                    };
                  },
                  { bf: 0, soiled: 0, fresh: 0, bc: 0 }
                );
                const formattedDate = new Date(grp.date + "T00:00:00").toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                });
                const single = grp.items.length === 1 ? grp.items[0] : null;
                const allDone = grp.items.every((c) => c.washStatus === "done" && chalanTotals(c).bc === 0);

                if (single) {
                  return renderSingleChalanCard(single, grp.key);
                }

                return (
                  <div
                    key={grp.key}
                    className="p-4 rounded-[22px] flex flex-col gap-3"
                    style={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-hairline)",
                      boxShadow: "var(--card-float-shadow)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <HotelAvatar
                          hotel={h ?? { shortName: "H", name: "Hotel" }}
                          size="md"
                          highlighted={!allDone}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold leading-snug">{h?.name ?? "Hotel"}</div>
                          <div className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                            {formattedDate} · {grp.items.length} chalans
                          </div>
                        </div>
                      </div>
                    </div>

                    {renderChalanStatGrid(sum)}

                    {/* Sub-Rows When Multiple Chalans Exist for the Same Day */}
                    <div className="flex flex-col gap-1.5 pt-1">
                      {grp.items.map((c) => {
                        const t = chalanTotals(c);
                        const hasRedEdit = c.lines.some(
                          (l) => l.soiledEditColor === "red" || l.freshEditColor === "red"
                        );
                        const hasBlueEdit = c.lines.some(
                          (l) => l.soiledEditColor === "blue" || l.freshEditColor === "blue"
                        );
                        const pickupSigns =
                          (c.signatures.soiled_hotel_issuer ? 1 : 0) +
                          (c.signatures.soiled_laundry_collector ? 1 : 0);
                        const deliverySigns =
                          (c.signatures.fresh_laundry_deliverer ? 1 : 0) +
                          (c.signatures.fresh_hotel_receiver ? 1 : 0);
                        const showDept =
                          c.department &&
                          c.department !== "Default" &&
                          c.department !== "All Categories";

                        return (
                          <button
                            key={c.id}
                            onClick={() => setOpenChalanId(c.id)}
                            className="p-2.5 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                            style={{
                              background: "var(--bg-subtle)",
                              border: "1px solid var(--border-hairline)",
                            }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {showDept && <span className="text-xs font-bold">{c.department}</span>}
                                <span
                                  className="text-[11px] font-bold px-2 py-0.5 rounded-full tnum"
                                  style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                                >
                                  #{c.chalanNo}
                                </span>
                                {(hasRedEdit || hasBlueEdit) && (
                                  <span
                                    className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                                    style={{
                                      background: hasRedEdit ? "rgba(220,38,38,0.10)" : "var(--bg-elevated)",
                                      color: hasRedEdit ? "var(--edit-red)" : "var(--edit-blue)",
                                    }}
                                  >
                                    {hasRedEdit ? "Laundry edited" : "Hotel edited"}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] mt-0.5 tnum" style={{ color: "var(--ink-secondary)" }}>
                                {t.soiled.toLocaleString("en-IN")} Soiled · {t.fresh.toLocaleString("en-IN")} Fresh · Pickup {pickupSigns}/2 · Delivery {deliverySigns}/2
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className="text-[11px] font-bold px-2 py-0.5 rounded-full capitalize"
                                style={{
                                  background: "var(--bg-elevated)",
                                  color:
                                    c.washStatus === "done"
                                      ? "var(--status-green)"
                                      : c.washStatus === "washing"
                                      ? "var(--blue-text)"
                                      : "var(--status-amber)",
                                }}
                              >
                                {c.washStatus}
                              </span>
                              <ChevronRight size={14} style={{ color: "var(--ink-muted)" }} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* SCREEN A3 — HOTELS DIRECTORY & HOTEL DETAIL */}
      {tab === "hotels" && !activeHotelDetail && (
        <div className="flex flex-col gap-3.5">
          {/* Clean Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight m-0">Hotels</h1>
              <p className="text-xs m-0 mt-0.5 tnum" style={{ color: "var(--ink-secondary)" }}>
                {hotels.length} clients · {allTotals.bc} pcs at plant
              </p>
            </div>
            <button
              onClick={() => {
                resetNewHotelForm();
                setNewHotelModal(true);
              }}
              className="h-9 px-3.5 rounded-full text-xs font-bold text-white shrink-0 cursor-pointer active:scale-[0.98]"
              style={{ background: "var(--blue-primary)" }}
            >
              + Add hotel
            </button>
          </div>

          {/* Search Bar */}
          <div
            className="h-10 px-3.5 rounded-xl flex items-center gap-2"
            style={{
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            <Search size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
            <input
              type="text"
              placeholder="Search hotel name, area, or phone"
              value={hotelSearch}
              onChange={(e) => setHotelSearch(e.target.value)}
              className="w-full bg-transparent text-xs font-medium outline-none"
            />
            {hotelSearch && (
              <button
                type="button"
                onClick={() => setHotelSearch("")}
                aria-label="Clear hotel search"
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Unified V3 Pill Filter Switch */}
          <div
            className="grid grid-cols-3 p-1 rounded-full gap-1"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            {(
              [
                { id: "all", label: `All (${hotels.length})` },
                { id: "pending", label: "Pending" },
                { id: "clear", label: "All clear" },
              ] as const
            ).map((f) => {
              const active = hotelStatusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHotelStatusFilter(f.id)}
                  className="h-8 px-2 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                  style={{
                    background: active ? "var(--mono-cta-bg)" : "transparent",
                    color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {/* 2-Column Compact Client Directory Tiles */}
          {(() => {
            const q = hotelSearch.trim().toLowerCase();
            const hotelEntries = hotels
              .map((h) => {
                const hChalans = chalans.filter((c) => c.hotelId === h.id);
                const hPending = hChalans.reduce((s, c) => s + chalanTotals(c).bc, 0);
                const hActiveIssues =
                  editRequests.filter((e) => e.hotelId === h.id && e.status === "pending").length +
                  tickets.filter((t) => t.hotelId === h.id && t.status === "open").length;
                const lateStats = hotelLateMetrics(h.id, chalans);
                const hotelRewashCount = hChalans.filter(
                  (c) => chalanTotals(c).rewash > 0 && c.washStatus !== "done"
                ).length;
                const urgentCount = hActiveIssues + lateStats.over3Chalans + hotelRewashCount;
                const hotelGarmentCount = garments.filter((g) => g.hotelId === h.id).length;
                const mtdAmount = computeMonthChalanBilling(hChalans, garments, currentMonth);
                // Auto-sort priority: urgent + pending -> urgent -> pending -> all clear
                const priorityRank =
                  urgentCount > 0 && hPending > 0
                    ? 0
                    : urgentCount > 0
                      ? 1
                      : hPending > 0
                        ? 2
                        : 3;
                return { h, hPending, urgentCount, hotelGarmentCount, mtdAmount, priorityRank };
              })
              .filter(({ h, hPending }) => {
                if (hotelStatusFilter === "pending" && hPending === 0) return false;
                if (hotelStatusFilter === "clear" && hPending > 0) return false;
                if (!q) return true;
                return (
                  h.name.toLowerCase().includes(q) ||
                  h.shortName.toLowerCase().includes(q) ||
                  h.address.toLowerCase().includes(q) ||
                  h.phone.toLowerCase().includes(q)
                );
              })
              .sort(
                (a, b) =>
                  a.priorityRank - b.priorityRank ||
                  b.urgentCount - a.urgentCount ||
                  b.hPending - a.hPending
              );

            if (hotelEntries.length === 0) {
              return (
                <div
                  className="p-6 rounded-2xl text-center text-xs"
                  style={{
                    background: "var(--bg-elevated)",
                    color: "var(--ink-secondary)",
                    border: "1px solid var(--border-hairline)",
                  }}
                >
                  No hotels match this filter.
                </div>
              );
            }

            return (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
                {hotelEntries.map(({ h, hPending, urgentCount, hotelGarmentCount, mtdAmount }) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setSelectedHotelId(h.id);
                        setHotelScrollSection(null);
                      }}
                      className="p-3.5 rounded-[20px] text-left flex flex-col justify-between gap-3 cursor-pointer transition-transform active:scale-[0.98]"
                      style={{
                        background: "var(--bg-elevated)",
                        border: "1px solid var(--border-hairline)",
                        boxShadow: "var(--card-float-shadow)",
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="relative shrink-0">
                            <HotelAvatar hotel={h} size="md" highlighted={hPending > 0} tone="dark" />
                            {urgentCount > 0 && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white"
                                style={{ background: "var(--blue-primary)" }}
                              />
                            )}
                          </div>
                          {urgentCount > 0 ? (
                            <span
                              className="text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0 tnum"
                              style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                            >
                              {urgentCount} urgent
                            </span>
                          ) : (
                            <ChevronRight size={14} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
                          )}
                        </div>

                        <div className="mt-2.5 min-w-0">
                          <div className="text-[15px] font-bold truncate leading-tight tracking-tight">
                            {h.shortName}
                          </div>
                          <div
                            className="text-[11px] font-mono truncate mt-0.5"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            {h.code}
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex items-baseline justify-between gap-1 pt-2.5 tnum"
                        style={{ borderTop: "1px solid var(--border-hairline)" }}
                      >
                        <span
                          className={mtdAmount > 0 ? "text-[13px] font-bold truncate" : "text-[12px] font-semibold truncate"}
                          style={{ color: hPending > 0 && mtdAmount > 0 ? "var(--ink-primary)" : "var(--ink-muted)" }}
                        >
                          {mtdAmount > 0
                            ? formatINR(mtdAmount, 0)
                            : hotelGarmentCount > 0
                              ? `${hotelGarmentCount} rates`
                              : "New account"}
                        </span>

                        <span
                          className="text-[11px] font-bold shrink-0"
                          style={{ color: hPending > 0 ? "var(--blue-text)" : "var(--status-green)" }}
                        >
                          {hPending > 0 ? `${hPending} B/C` : "All clear"}
                        </span>
                      </div>
                    </button>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {tab === "hotels" && activeHotelDetail && (
        <HotelProfilePage
          hotel={activeHotelDetail}
          mode="admin"
          garments={garments}
          chalans={chalans}
          editRequests={editRequests}
          tickets={tickets}
          hideMoney={hideMoney}
          scrollTarget={hotelScrollSection}
          onScrolled={() => setHotelScrollSection(null)}
          onOpenChalan={(id) => setOpenChalanId(id)}
          onBack={() => {
            setHotelScrollSection(null);
            setSelectedHotelId(null);
          }}
          onOpenQR={() => setQrHotelId(activeHotelDetail.id)}
          onOpenAdminPins={() =>
            window.dispatchEvent(
              new CustomEvent("cnc:open-account", {
                detail: { section: "hotel_pins", search: activeHotelDetail.code },
              })
            )
          }
          onUpdateShortName={(nextShort) => updateHotelShortName(activeHotelDetail.id, nextShort)}
          onDownloadRates={() => {
            const items = garments
              .filter((g) => g.hotelId === activeHotelDetail.id)
              .map((g) => {
                const latest = [...g.rates].sort((a, b) =>
                  b.effectiveFromMonth.localeCompare(a.effectiveFromMonth)
                )[0];
                const r = latest ?? resolveRateForMonth(g.rates, "2026-12");
                return {
                  name: g.name,
                  section: g.section,
                  unit: r?.unit ?? ("piece" as RateUnit),
                  rate: r?.rate ?? 0,
                };
              });
            exportRateTemplateExcel(activeHotelDetail, items);
          }}
          onOpenBulkUpload={() => {
            setBulkParsed(null);
            setBulkFeedback(null);
            setBulkRateOpen(true);
          }}
          onOpenAddGarment={() => setAddGarmentModal(true)}
          onEditGarment={(g, active) =>
            setRateEditModal({
              garmentId: g.id,
              name: g.name,
              unit: active?.unit ?? "piece",
              rate: String(active?.rate ?? 0),
              month: active?.month ?? "2026-12",
            })
          }
          onReviewEdit={(id, decision) => reviewEditRequest(id, decision, "Admin")}
          onInspectEdit={(id) => setInspectEditId(id)}
          onInspectTicket={(id) => setInspectTicketId(id)}
        />
      )}

      {/* SCREEN A6 — ADMIN SUMMARY SCREEN (For Daily Monitoring & Billing) */}
      {tab === "summary" && (() => {
        const isAllHotels = summaryHotelId === "all";
        const selectedSummaryHotel = hotels.find((h) => h.id === summaryHotelId) ?? hotels[0];
        const isCustom = summaryPeriod === "custom";
        const safeFrom = customFromDate <= customToDate ? customFromDate : customToDate;
        const safeTo = customToDate >= customFromDate ? customToDate : customFromDate;

        const baseMatrixRows = isAllHotels
          ? []
          : buildMonthlyMatrix(
              summaryHotelId,
              isCustom ? safeFrom.slice(0, 7) : summaryMonth,
              chalans,
              garments,
              "delivered"
            );

        // If custom date range is within the same month, mask dailyCounts outside [fromDay..toDay]
        const sameCustomMonth = isCustom && safeFrom.slice(0, 7) === safeTo.slice(0, 7);
        const summaryMatrixRows = isCustom
          ? baseMatrixRows.map((r) => {
              const fromDay = parseInt(safeFrom.slice(8, 10) || "1", 10);
              const toDay = parseInt(safeTo.slice(8, 10) || "31", 10);
              return {
                ...r,
                dailyCounts: r.dailyCounts.map((val, idx) => {
                  const d = idx + 1;
                  if (sameCustomMonth) return d >= fromDay && d <= toDay ? val : 0;
                  return d >= fromDay ? val : 0;
                }),
              };
            })
          : baseMatrixRows;

        const selectedChalans = (isAllHotels
          ? chalans
          : chalans.filter((c) => c.hotelId === summaryHotelId)
        ).filter((c) => (!isCustom ? true : c.date >= safeFrom && c.date <= safeTo));

        const scopedTotals = selectedChalans.reduce(
          (a, c) => {
            const t = chalanTotals(c);
            return { soiled: a.soiled + t.soiled, fresh: a.fresh + t.fresh, bc: a.bc + t.bc };
          },
          { soiled: 0, fresh: 0, bc: 0 }
        );
        const matrixQty = summaryMatrixRows.reduce(
          (s, r) => s + r.dailyCounts.reduce((a, b) => a + b, 0),
          0
        );
        const matrixAmt = summaryMatrixRows.reduce(
          (s, r) => s + r.dailyCounts.reduce((a, b) => a + b, 0) * r.rate,
          0
        );
        const displayCollected =
          summaryHotelId === "binori" && matrixQty > 0 ? matrixQty : scopedTotals.soiled;
        const displayDelivered =
          !isAllHotels && matrixQty > 0 ? matrixQty : scopedTotals.fresh;
        const displayBilling = isAllHotels
          ? estTotalBilling
          : matrixAmt > 0
            ? matrixAmt
            : scopedTotals.fresh * 14.5;
        const periodHeadingLabel = isCustom
          ? formatChalanDateRange([safeFrom, safeTo])
          : getMonthLabel(summaryMonth);

        return (
          <div className="flex flex-col gap-3.5">
            {/* Header + Batch ZIP */}
            <div className="flex items-center justify-between gap-2 no-print">
              <div className="min-w-0">
                <h1 className="text-[22px] font-bold tracking-tight m-0">Monthly Summary</h1>
                <p className="text-xs m-0 mt-0.5 truncate" style={{ color: "var(--ink-secondary)" }}>
                  Daily counts &amp; billing statements
                </p>
              </div>

              <button
                onClick={() => setSendAllBillsOpen(true)}
                className="h-9 px-3.5 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                style={{ background: "var(--blue-primary)" }}
              >
                <Archive size={14} />
                <span>All bills (ZIP)</span>
              </button>
            </div>

            {/* Hotel Selector Row (Top) */}
            <div className="grid grid-cols-12 gap-2 no-print">
              <select
                value={summaryHotelId}
                onChange={(e) => setSummaryHotelId(e.target.value)}
                aria-label="Select hotel"
                className={`${isCustom ? "col-span-12" : "col-span-7 sm:col-span-8"} h-10 px-3 rounded-xl text-xs sm:text-sm font-semibold outline-none truncate`}
                style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
              >
                <option value="all">All 8 hotels</option>
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>

              {!isCustom && (
                <input
                  type="month"
                  value={summaryMonth}
                  onChange={(e) => setSummaryMonth(e.target.value)}
                  aria-label="Select billing month"
                  className="col-span-5 sm:col-span-4 h-10 px-2.5 rounded-xl text-xs sm:text-sm font-semibold tnum outline-none"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                />
              )}
            </div>

            {/* Segmented Period Switch (Below Hotel) */}
            <div
              className="grid grid-cols-4 sm:inline-grid p-1 rounded-full gap-1 no-print"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              {(["today", "week", "month", "custom"] as const).map((p) => {
                const active = summaryPeriod === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSummaryPeriod(p)}
                    className="h-8 px-1.5 sm:px-3.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                    style={{
                      background: active ? "var(--mono-cta-bg)" : "transparent",
                      color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                    }}
                  >
                    {p === "today" ? "Today" : p === "week" ? "Week" : p === "month" ? "This month" : "Custom"}
                  </button>
                );
              })}
            </div>

            {/* Custom From / To Date Pickers */}
            {isCustom && (
              <div className="grid grid-cols-2 gap-2 no-print">
                <input
                  type="date"
                  value={customFromDate}
                  onChange={(e) => setCustomFromDate(e.target.value)}
                  aria-label="From date"
                  className="h-10 px-2.5 rounded-xl text-xs sm:text-sm font-semibold tnum outline-none"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                />
                <input
                  type="date"
                  value={customToDate}
                  onChange={(e) => setCustomToDate(e.target.value)}
                  aria-label="To date"
                  className="h-10 px-2.5 rounded-xl text-xs sm:text-sm font-semibold tnum outline-none"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                />
              </div>
            )}

            {/* Compact Unified 4-Stat Bar */}
            <div
              className="rounded-2xl overflow-hidden grid grid-cols-2 sm:grid-cols-4 tnum"
              style={{
                background: "var(--border-hairline)",
                border: "1px solid var(--border-hairline)",
                gap: "1px",
              }}
            >
              {[
                { label: "Collected", value: `${displayCollected.toLocaleString("en-IN")} pcs` },
                { label: "Delivered", value: `${displayDelivered.toLocaleString("en-IN")} pcs` },
                { label: "Pending B/C", value: `${scopedTotals.bc} pcs` },
                {
                  label: isAllHotels ? "Est. total bill" : "Hotel bill",
                  value: hideMoney
                    ? "₹ ••••••"
                    : formatINR(displayBilling, isAllHotels ? 0 : 2),
                  accent: true,
                },
              ].map((k) => (
                <div
                  key={k.label}
                  className="px-3.5 py-2.5"
                  style={{ background: "var(--bg-elevated)" }}
                >
                  <div className="text-[11px] font-medium" style={{ color: "var(--ink-secondary)" }}>
                    {k.label}
                  </div>
                  <div
                    className="text-base font-bold mt-0.5 leading-tight"
                    style={{ color: k.accent ? "var(--blue-text)" : "var(--ink-primary)" }}
                  >
                    {k.value}
                  </div>
                </div>
              ))}
            </div>

            {/* V3 Dated Daily Delivery Bar Chart */}
            {(() => {
              const activeMonth = isCustom ? safeFrom.slice(0, 7) : summaryMonth;
              const [yr, mo] = activeMonth.split("-").map(Number);
              const daysInMonth = yr && mo ? new Date(yr, mo, 0).getDate() : 30;
              const shortMo =
                yr && mo
                  ? new Date(yr, mo - 1, 1).toLocaleString("en-GB", { month: "short" })
                  : "";
              const allMonthDays = Array.from({ length: daysInMonth }, (_, i) => ({
                dayNum: i + 1,
                label: `${i + 1} ${shortMo}`,
                value: summaryMatrixRows.reduce((s, r) => s + (r.dailyCounts[i] ?? 0), 0),
              }));

              const customDays: { label: string; value: number }[] = [];
              if (isCustom) {
                const startTs = new Date(`${safeFrom}T00:00:00`).getTime();
                const endTs = new Date(`${safeTo}T00:00:00`).getTime();
                for (let ts = startTs, step = 0; ts <= endTs && step < 45; ts += 86400000, step++) {
                  const dObj = new Date(ts);
                  const iso = dObj.toISOString().slice(0, 10);
                  const lbl = dObj.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
                  let val = 0;
                  if (iso.slice(0, 7) === activeMonth) {
                    const dayIdx = dObj.getDate() - 1;
                    val = allMonthDays[dayIdx]?.value ?? 0;
                  } else {
                    val = chalans
                      .filter((c) => c.hotelId === summaryHotelId && c.date === iso)
                      .reduce((s, c) => s + chalanTotals(c).fresh, 0);
                  }
                  customDays.push({ label: lbl, value: val });
                }
              }

              const visibleDays = isCustom
                ? customDays
                : summaryPeriod === "today"
                  ? allMonthDays.filter((d) => d.value > 0).slice(-1)
                  : summaryPeriod === "week"
                    ? (() => {
                        const nonZeroEnd = Math.max(
                          7,
                          allMonthDays.reduce((last, d, i) => (d.value > 0 ? i + 1 : last), 7)
                        );
                        return allMonthDays.slice(Math.max(0, nonZeroEnd - 7), nonZeroEnd);
                      })()
                    : allMonthDays;

              const trendPoints = isAllHotels
                ? hotels.map((h) => ({
                    label: h.shortName,
                    value:
                      h.id === "binori"
                        ? 11184
                        : chalans
                            .filter((c) => c.hotelId === h.id)
                            .reduce((s, c) => s + chalanTotals(c).soiled, 0) || 0,
                  }))
                : visibleDays.length > 0
                  ? visibleDays
                  : allMonthDays.slice(0, 7);
              return (
                <div
                  className="rounded-[22px] p-4 backdrop-blur-md no-print"
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-hairline)",
                    boxShadow: "var(--card-float-shadow)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold" style={{ color: "var(--ink-primary)" }}>
                      {isAllHotels ? "Wash volume by hotel" : `${selectedSummaryHotel.shortName} · Daily delivery trend`}
                    </span>
                    <span className="text-[11px] font-semibold tnum" style={{ color: "var(--blue-text)" }}>
                      {displayDelivered.toLocaleString("en-IN")} pcs
                    </span>
                  </div>
                  <BarTrendChart data={trendPoints} />
                </div>
              );
            })()}

            {isAllHotels ? (
              <div
                className="rounded-2xl overflow-x-auto"
                style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
              >
                <table className="w-full border-collapse text-xs tnum">
                  <thead>
                    <tr style={{ background: "var(--bg-subtle)", borderBottom: "1px solid var(--border-hairline)" }}>
                      <th className="p-3 text-left">Hotel</th>
                      <th className="p-3 text-right">Chalans</th>
                      <th className="p-3 text-right">Collected</th>
                      <th className="p-3 text-right">Delivered</th>
                      <th className="p-3 text-right">Pending B/C</th>
                      <th className="p-3 text-right">Est. Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hotels.map((h) => {
                      const hc = chalans.filter((c) => c.hotelId === h.id);
                      const sum = hc.reduce(
                        (a, c) => {
                          const t = chalanTotals(c);
                          return { soiled: a.soiled + t.soiled, fresh: a.fresh + t.fresh, bc: a.bc + t.bc };
                        },
                        { soiled: 0, fresh: 0, bc: 0 }
                      );
                      const amt = h.id === "binori" ? binoriAmt : sum.fresh * 14.5;
                      return (
                        <tr
                          key={h.id}
                          onClick={() => setSummaryHotelId(h.id)}
                          className="cursor-pointer"
                          style={{ borderBottom: "1px solid var(--border-hairline)" }}
                        >
                          <td className="p-3 font-bold" style={{ color: "var(--blue-text)" }}>
                            {h.name}
                          </td>
                          <td className="p-3 text-right">{hc.length}</td>
                          <td className="p-3 text-right">{sum.soiled}</td>
                          <td className="p-3 text-right">{h.id === "binori" ? "11,184" : sum.fresh}</td>
                          <td className="p-3 text-right font-semibold">{sum.bc}</td>
                          <td className="p-3 text-right font-bold">
                            {hideMoney ? "₹ ••••" : formatINR(amt, 2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <BinoriMatrix
                hotel={selectedSummaryHotel}
                monthLabel={periodHeadingLabel}
                rows={summaryMatrixRows}
                onFixRatesClick={() => {
                  setSelectedHotelId(selectedSummaryHotel.id);
                  setHotelScrollSection("rates");
                  setTab("hotels");
                }}
              />
            )}
          </div>
        );
      })()}

      {/* SCREEN A5 & A7 — ISSUES: NEEDS ATTENTION, APPROVALS, TICKETS & STAFF */}
      {tab === "issues" && (() => {
        const lateCount = over3Chalans.length + rewashOpenChalans.length;
        const sortedEdits = [...editRequests].sort((a, b) =>
          a.status === "pending" && b.status !== "pending" ? -1 : a.status !== "pending" && b.status === "pending" ? 1 : 0
        );
        const sortedTickets = [...tickets].sort((a, b) =>
          a.status === "open" && b.status !== "open" ? -1 : a.status !== "open" && b.status === "open" ? 1 : 0
        );
        const showLate = issueScope === "all" || issueScope === "late";
        const showEdits = issueScope === "all" || issueScope === "edits";
        const showTickets = issueScope === "all" || issueScope === "tickets";

        const scopeEmpty =
          (issueScope === "all" && lateCount === 0 && editRequests.length === 0 && tickets.length === 0) ||
          (issueScope === "late" && lateCount === 0) ||
          (issueScope === "edits" && editRequests.length === 0) ||
          (issueScope === "tickets" && tickets.length === 0);

        return (
          <div className="flex flex-col gap-3.5">
            {/* Clean Editorial Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="text-[22px] font-bold tracking-tight m-0">Issues</h1>
                <p className="text-xs m-0 mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                  {totalAlertsCount > 0
                    ? `${totalAlertsCount} open${lateCount > 0 ? ` · ${lateCount} urgent delays` : ""}`
                    : "No active delays or tickets"}
                </p>
              </div>
              <span
                className="text-[11px] font-semibold px-2.5 py-1 rounded-full tnum shrink-0"
                style={{
                  background: totalAlertsCount > 0 ? "var(--blue-tint)" : "var(--bg-elevated)",
                  color: totalAlertsCount > 0 ? "var(--blue-text)" : "var(--status-green)",
                  border: "1px solid var(--border-hairline)",
                }}
              >
                {totalAlertsCount > 0 ? `${totalAlertsCount} open` : "All clear"}
              </span>
            </div>

            {/* Unified Segmented Filter Pill */}
            <div
              className="grid grid-cols-4 p-1 rounded-full gap-1"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              {(
                [
                  { id: "all", label: "All" },
                  { id: "late", label: lateCount > 0 ? `Late (${lateCount})` : "Late" },
                  { id: "edits", label: pendingEdits.length > 0 ? `Edits (${pendingEdits.length})` : "Edits" },
                  { id: "tickets", label: openTickets.length > 0 ? `Tickets (${openTickets.length})` : "Tickets" },
                ] as const
              ).map((s) => {
                const active = issueScope === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setIssueScope(s.id)}
                    className="h-8 px-1 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors truncate"
                    style={{
                      background: active ? "var(--mono-cta-bg)" : "transparent",
                      color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                    }}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>

            {scopeEmpty && (
              <div
                className="p-6 rounded-2xl text-center text-xs"
                style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
              >
                Nothing needs attention here.
              </div>
            )}

            {/* Grouped Triage Inbox: Delays & Re-wash */}
            {showLate && lateCount > 0 && (() => {
              const delayRows = [
                ...rewashOpenChalans.map((c) => ({ kind: "rewash" as const, c })),
                ...over3Chalans.map((c) => ({ kind: "late" as const, c })),
              ];
              return (
                <section className="flex flex-col gap-1.5">
                  <div
                    className="text-[11px] font-bold uppercase tracking-wide px-1"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    Delays &amp; re-wash
                  </div>
                  <div
                    className="rounded-2xl overflow-hidden"
                    style={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-hairline)",
                      boxShadow: "var(--card-float-shadow)",
                    }}
                  >
                    {delayRows.map(({ kind, c }, idx) => {
                      const h = hotels.find((x) => x.id === c.hotelId);
                      const t = chalanTotals(c);
                      const age = chalanAgeDays(c.date);
                      const isRw = kind === "rewash";
                      return (
                        <button
                          key={`${kind}-${c.id}`}
                          type="button"
                          onClick={() => setOpenChalanId(c.id)}
                          className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer active:bg-black/[0.02]"
                          style={{
                            borderLeft: `3.5px solid ${isRw ? "var(--edit-red)" : "var(--status-amber)"}`,
                            borderBottom:
                              idx < delayRows.length - 1 ? "1px solid var(--border-hairline)" : "none",
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-bold truncate">
                              {h?.shortName ?? "Hotel"} · #{c.chalanNo}
                            </div>
                            <div className="text-[11.5px] mt-0.5 tnum truncate" style={{ color: "var(--ink-secondary)" }}>
                              {isRw
                                ? `Stage #4 held · ${formatShortDate(c.date)}`
                                : `${t.bc} pcs B/C · ${formatShortDate(c.date)}`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full tnum"
                              style={{
                                background: isRw ? "rgba(220,38,38,0.10)" : "rgba(217,119,6,0.12)",
                                color: isRw ? "var(--edit-red)" : "var(--status-amber)",
                              }}
                            >
                              {isRw ? `Re-wash · ${t.rewash}` : `${age}d late`}
                            </span>
                            <ChevronRight size={14} style={{ color: "var(--ink-muted)" }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {/* Grouped Triage Inbox: Hotel Edit Requests */}
            {showEdits && sortedEdits.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <div
                  className="text-[11px] font-bold uppercase tracking-wide px-1"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  Edit requests
                </div>
                <div
                  className="rounded-2xl overflow-hidden"
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-hairline)",
                    boxShadow: "var(--card-float-shadow)",
                  }}
                >
                  {sortedEdits.map((er, idx) => {
                    const h = hotels.find((x) => x.id === er.hotelId);
                    const delta = er.requestedQty - er.previousQty;
                    const deltaText = `${er.previousQty} → ${er.requestedQty} (${delta >= 0 ? "+" : ""}${delta})`;
                    const borderTone =
                      er.status === "pending"
                        ? "var(--blue-primary)"
                        : er.status === "approved"
                          ? "var(--status-green)"
                          : "var(--edit-red)";
                    return (
                      <div
                        key={er.id}
                        className="px-3.5 py-3 flex flex-col gap-2"
                        style={{
                          borderLeft: `3.5px solid ${borderTone}`,
                          borderBottom:
                            idx < sortedEdits.length - 1 ? "1px solid var(--border-hairline)" : "none",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setInspectEditId(er.id)}
                          className="w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="text-[13.5px] font-bold truncate">
                            {h?.shortName ?? "Hotel"} · {er.itemName}
                          </span>
                          {er.status === "pending" ? (
                            <span
                              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 tnum"
                              style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                            >
                              {deltaText}
                            </span>
                          ) : (
                            <span
                              className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full capitalize shrink-0"
                              style={{
                                background: er.status === "approved" ? "rgba(22,163,74,0.12)" : "rgba(220,38,38,0.10)",
                                color: er.status === "approved" ? "var(--status-green)" : "var(--edit-red)",
                              }}
                            >
                              {er.status}
                            </span>
                          )}
                        </button>

                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setInspectEditId(er.id)}
                            className="text-[11.5px] truncate text-left cursor-pointer"
                            style={{ color: "var(--ink-secondary)" }}
                          >
                            #{er.chalanNo} · {er.requestedBy.replace(/\s*\(.*?\)/, "")}
                          </button>

                          {er.status === "pending" && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => reviewEditRequest(er.id, "approved", "Admin")}
                                className="h-7 px-3 rounded-full text-[11px] font-bold cursor-pointer active:scale-[0.98]"
                                style={{ background: "rgba(22,163,74,0.12)", color: "var(--status-green)" }}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => reviewEditRequest(er.id, "rejected", "Admin")}
                                className="h-7 px-3 rounded-full text-[11px] font-bold cursor-pointer active:scale-[0.98]"
                                style={{ background: "rgba(220,38,38,0.10)", color: "var(--edit-red)" }}
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Grouped Triage Inbox: Service Tickets */}
            {showTickets && sortedTickets.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <div
                  className="text-[11px] font-bold uppercase tracking-wide px-1"
                  style={{ color: "var(--ink-secondary)" }}
                >
                  Service tickets
                </div>
                <div
                  className="rounded-2xl overflow-hidden"
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-hairline)",
                    boxShadow: "var(--card-float-shadow)",
                  }}
                >
                  {sortedTickets.map((tk, idx) => {
                    const h = hotels.find((x) => x.id === tk.hotelId);
                    const isOpen = tk.status === "open";
                    return (
                      <button
                        key={tk.id}
                        type="button"
                        onClick={() => setInspectTicketId(tk.id)}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer active:bg-black/[0.02]"
                        style={{
                          borderLeft: `3.5px solid ${isOpen ? "var(--ink-secondary)" : "var(--status-green)"}`,
                          borderBottom:
                            idx < sortedTickets.length - 1 ? "1px solid var(--border-hairline)" : "none",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-bold truncate">
                            {h?.shortName ?? "Hotel"} · {tk.title}
                          </div>
                          <div className="text-[11.5px] mt-0.5 truncate" style={{ color: "var(--ink-secondary)" }}>
                            {tk.category} · {tk.raisedByName.replace(/\s*\(.*?\)/, "")}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full"
                            style={{
                              background: isOpen ? "var(--blue-tint)" : "rgba(22,163,74,0.12)",
                              color: isOpen ? "var(--blue-text)" : "var(--status-green)",
                            }}
                          >
                            {isOpen ? "Open" : "Resolved"}
                          </span>
                          <ChevronRight size={14} style={{ color: "var(--ink-muted)" }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        );
      })()}

      {/* SCREEN A8 — DEDICATED EXPENSES TAB */}
      {tab === "expenses" && (
        <div className="flex flex-col gap-4">
          <ExpensesLedger addedByName="CNC Admin" canDelete openAddSignal={openExpenseAddSignal} />
        </div>
      )}

      {/* Shared Edit Request Detail Sheet */}
      {(() => {
        const inspectedEdit = editRequests.find((e) => e.id === inspectEditId);
        if (!inspectedEdit) return null;
        const h = hotels.find((x) => x.id === inspectedEdit.hotelId);
        const delta = inspectedEdit.requestedQty - inspectedEdit.previousQty;
        return (
          <div
            className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
            onClick={() => setInspectEditId(null)}
          >
            <div
              className="w-full max-w-md rounded-[24px] p-5 animate-sheet flex flex-col gap-4 max-h-[85dvh] overflow-y-auto"
              style={{ background: "var(--modal-bg)", border: "1px solid var(--border-strong)", boxShadow: "var(--dock-shadow)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
                    {h?.name ?? "Hotel"} · Chalan #{inspectedEdit.chalanNo}
                  </div>
                  <h3 className="text-lg font-bold m-0 mt-0.5">{inspectedEdit.itemName}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectEditId(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                  style={{ background: "var(--bg-subtle)" }}
                >
                  <X size={15} />
                </button>
              </div>

              <div
                className="p-3.5 rounded-2xl flex items-center justify-between tnum"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                <span className="text-xs font-medium" style={{ color: "var(--ink-secondary)" }}>
                  Requested change
                </span>
                <span className="text-base font-bold">
                  <span className="line-through mr-1.5" style={{ color: "var(--ink-muted)" }}>
                    {inspectedEdit.previousQty}
                  </span>
                  <span style={{ color: "var(--blue-text)" }}>
                    {inspectedEdit.requestedQty} ({delta >= 0 ? "+" : ""}{delta})
                  </span>
                </span>
              </div>

              <div>
                <div className="text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Reason
                </div>
                <p className="text-sm m-0 leading-relaxed">{inspectedEdit.reason}</p>
                <div className="text-xs mt-2" style={{ color: "var(--ink-muted)" }}>
                  {inspectedEdit.requestedBy} · {inspectedEdit.requestedAt}
                </div>
              </div>

              {inspectedEdit.status === "pending" && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      reviewEditRequest(inspectedEdit.id, "rejected", "Admin");
                      setInspectEditId(null);
                    }}
                    className="h-10 rounded-full text-xs font-semibold cursor-pointer"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      reviewEditRequest(inspectedEdit.id, "approved", "Admin");
                      setInspectEditId(null);
                    }}
                    className="h-10 rounded-full text-xs font-bold text-white cursor-pointer"
                    style={{ background: "var(--blue-primary)" }}
                  >
                    Approve
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Shared Service Ticket Detail Sheet */}
      {(() => {
        const inspectedTicket = tickets.find((t) => t.id === inspectTicketId);
        if (!inspectedTicket) return null;
        return (
          <div
            className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
            onClick={() => setInspectTicketId(null)}
          >
            <div
              className="w-full max-w-md rounded-[24px] p-5 animate-sheet flex flex-col gap-4 max-h-[85dvh] overflow-y-auto"
              style={{ background: "var(--modal-bg)", border: "1px solid var(--border-strong)", boxShadow: "var(--dock-shadow)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span
                    className="inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full"
                    style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                  >
                    {inspectedTicket.category}
                  </span>
                  <h3 className="text-lg font-bold m-0 mt-1.5 leading-snug">{inspectedTicket.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectTicketId(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                  style={{ background: "var(--bg-subtle)" }}
                >
                  <X size={15} />
                </button>
              </div>

              <p className="text-sm m-0 leading-relaxed" style={{ color: "var(--ink-primary)" }}>
                {inspectedTicket.message}
              </p>

              <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                Raised by {inspectedTicket.raisedByName} ({inspectedTicket.raisedByRole}) · {inspectedTicket.createdAt}
              </div>

              <button
                type="button"
                onClick={() => {
                  toggleTicketStatus(inspectedTicket.id);
                  setInspectTicketId(null);
                }}
                className="h-10 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  background: inspectedTicket.status === "open" ? "var(--mono-cta-bg)" : "var(--bg-subtle)",
                  color: inspectedTicket.status === "open" ? "var(--mono-cta-ink)" : "var(--ink-primary)",
                  border: inspectedTicket.status === "open" ? "none" : "1px solid var(--border-hairline)",
                }}
              >
                {inspectedTicket.status === "open" ? "Mark resolved" : "Reopen ticket"}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Modal: Add Garment Item */}
      {addGarmentModal && activeHotelDetail && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setAddGarmentModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] p-5 animate-sheet flex flex-col gap-3 max-h-[85dvh] overflow-y-auto"
            style={{ background: "var(--modal-bg)", border: "1px solid var(--border-strong)", boxShadow: "var(--dock-shadow)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold m-0">Add garment item</h3>
              <button
                type="button"
                onClick={() => setAddGarmentModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: "var(--bg-subtle)" }}
              >
                <X size={15} />
              </button>
            </div>

            <input
              type="text"
              placeholder="Garment item name"
              value={newGarmentName}
              onChange={(e) => setNewGarmentName(e.target.value)}
              className="h-11 px-3 rounded-xl text-sm outline-none"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newGarmentUnit}
                onChange={(e) => setNewGarmentUnit(e.target.value as RateUnit)}
                className="h-11 px-3 rounded-xl text-xs font-semibold outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                <option value="piece">Per piece</option>
                <option value="kg">Per kg</option>
                <option value="sqft">Per sq. ft.</option>
              </select>
              <input
                type="number"
                step="0.001"
                placeholder="Rate (₹)"
                value={newGarmentRate}
                onChange={(e) => setNewGarmentRate(e.target.value)}
                className="h-11 px-3 rounded-xl text-sm tnum outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (!newGarmentName.trim()) return;
                addGarmentItem({
                  hotelId: activeHotelDetail.id,
                  section: "PARTICULARS",
                  department: activeHotelDetail.departments[0] ?? "Default",
                  name: newGarmentName.trim(),
                  sortOrder: 99,
                  rates: [
                    {
                      id: `rv-${Date.now()}`,
                      unit: newGarmentUnit,
                      rate: parseFloat(newGarmentRate || "0") || 0,
                      effectiveFromMonth: "2026-12",
                    },
                  ],
                });
                setNewGarmentName("");
                setAddGarmentModal(false);
              }}
              className="h-10 rounded-full text-xs font-bold text-white cursor-pointer"
              style={{ background: "var(--blue-primary)" }}
            >
              Save garment
            </button>
          </div>
        </div>
      )}

      {/* Modal: New Chalan */}
      {newChalanModal && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setNewChalanModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] p-5 animate-sheet max-h-[85dvh] overflow-y-auto"
            style={{ background: "var(--modal-bg)", border: "1px solid var(--border-strong)", boxShadow: "var(--dock-shadow)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold m-0">Create new chalan</h3>
              <button onClick={() => setNewChalanModal(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: "var(--bg-subtle)" }}>
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <select
                value={hotels.some((h) => h.id === ncHotelId) ? ncHotelId : (hotels[0]?.id ?? "")}
                onChange={(e) => {
                  const id = e.target.value;
                  setNcHotelId(id);
                  setNcDept("All Categories");
                }}
                className="h-11 px-3 rounded-xl text-sm font-semibold outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>

              <select
                value={ncDept}
                onChange={(e) => setNcDept(e.target.value)}
                className="h-11 px-3 rounded-xl text-sm font-semibold outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                <option value="All Categories">All categories (Unified chalan)</option>
                {(hotels.find((h) => h.id === (hotels.some((x) => x.id === ncHotelId) ? ncHotelId : hotels[0]?.id))?.departments ?? []).map((d) => (
                  <option key={d} value={d}>{d} only</option>
                ))}
              </select>

              <input
                type="date"
                value={ncDate}
                onChange={(e) => setNcDate(e.target.value)}
                className="h-11 px-3 rounded-xl text-sm font-semibold tnum outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />

              {(() => {
                const effectiveNcHotelId = hotels.some((h) => h.id === ncHotelId) ? ncHotelId : (hotels[0]?.id ?? "");
                const openToday = chalans.find(
                  (c) => c.hotelId === effectiveNcHotelId && c.date === ncDate && c.washStatus !== "done"
                );
                return (
                  <>
                    {openToday && (
                      <div
                        className="px-3 py-2 rounded-xl text-xs font-medium"
                        style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                      >
                        Chalan #{openToday.chalanNo} already exists for this date — adding another category will auto-merge into one unified sheet.
                      </div>
                    )}
                    <button
                      disabled={!effectiveNcHotelId}
                      onClick={() => {
                        if (!effectiveNcHotelId) return;
                        const created = createChalan(effectiveNcHotelId, ncDept, ncDate);
                        setNewChalanModal(false);
                        setOpenChalanId(created.id);
                      }}
                      className="h-12 rounded-full text-sm font-bold text-white cursor-pointer"
                      style={{ background: "var(--blue-primary)" }}
                    >
                      {openToday ? `Add to Chalan #${openToday.chalanNo}` : "Create & open gate pass"}
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Rate with Custom Effective Month */}
      {rateEditModal && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setRateEditModal(null)}
        >
          <div
            className="w-full max-w-md rounded-[24px] p-5 animate-sheet max-h-[85dvh] overflow-y-auto"
            style={{ background: "var(--modal-bg)", border: "1px solid var(--border-strong)", boxShadow: "var(--dock-shadow)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold m-0">Update rate · {rateEditModal.name}</h3>
              <button onClick={() => setRateEditModal(null)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: "var(--bg-subtle)" }}>
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Billing unit
                </label>
                <select
                  value={rateEditModal.unit}
                  onChange={(e) => setRateEditModal({ ...rateEditModal, unit: e.target.value as RateUnit })}
                  className="w-full h-11 px-3 rounded-xl text-sm font-semibold outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                >
                  <option value="piece">Per piece (default)</option>
                  <option value="kg">Per kg</option>
                  <option value="sqft">Per sq. ft.</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Rate (₹ — supports up to 3 decimals)
                </label>
                <input
                  type="number"
                  step="0.001"
                  value={rateEditModal.rate}
                  onChange={(e) => setRateEditModal({ ...rateEditModal, rate: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl text-sm font-bold tnum outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Apply from which month? (Older bills never change)
                </label>
                <input
                  type="month"
                  value={rateEditModal.month}
                  onChange={(e) => setRateEditModal({ ...rateEditModal, month: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl text-sm font-semibold tnum outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>

              <button
                onClick={() => {
                  updateGarmentRate(
                    rateEditModal.garmentId,
                    rateEditModal.unit,
                    parseFloat(rateEditModal.rate || "0") || 0,
                    rateEditModal.month
                  );
                  setRateEditModal(null);
                }}
                className="h-12 rounded-full text-sm font-bold text-white cursor-pointer"
                style={{ background: "var(--blue-primary)" }}
              >
                Save rate for {getMonthLabel(rateEditModal.month)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Hotel */}
      {newHotelModal && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setNewHotelModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] p-5 animate-sheet max-h-[85dvh] overflow-y-auto"
            style={{ background: "var(--modal-bg)", border: "1px solid var(--border-strong)", boxShadow: "var(--dock-shadow)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-base font-bold m-0">Add hotel client</h3>
              <button
                onClick={() => {
                  setNewHotelModal(false);
                  resetNewHotelForm();
                }}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: "var(--bg-subtle)" }}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Hotel name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Taj Skyline Ahmedabad"
                  value={nhName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNhName(val);
                    if (!nhCodeEdited) setNhCode(slugifyHotelCode(val));
                    if (!nhShortEdited) setNhShortName(deriveDefaultShortName(val));
                    setNhError(null);
                  }}
                  className="w-full h-11 px-3 rounded-xl text-sm outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                      Hotel login ID
                    </label>
                    <span className="text-[10px]" style={{ color: "var(--ink-muted)" }}>
                      QR &amp; staff
                    </span>
                  </div>
                  <input
                    type="text"
                    placeholder="e.g., taj_skyline"
                    value={nhCode}
                    onChange={(e) => {
                      setNhCodeEdited(true);
                      setNhCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                      setNhError(null);
                    }}
                    className="w-full h-11 px-3 rounded-xl text-sm font-mono outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                      Short name
                    </label>
                    <span className="text-[10px]" style={{ color: "var(--ink-muted)" }}>
                      Admin only
                    </span>
                  </div>
                  <input
                    type="text"
                    placeholder="e.g., Skyline"
                    value={nhShortName}
                    onChange={(e) => {
                      setNhShortEdited(true);
                      setNhShortName(e.target.value);
                      setNhError(null);
                    }}
                    className="w-full h-11 px-3 rounded-xl text-sm outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Address
                </label>
                <input
                  type="text"
                  placeholder="Area, City"
                  value={nhAddress}
                  onChange={(e) => setNhAddress(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl text-sm outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                    Owner login phone
                  </label>
                  <input
                    type="tel"
                    placeholder="10-digit phone"
                    value={nhPhone}
                    onChange={(e) => {
                      setNhPhone(e.target.value);
                      setNhError(null);
                    }}
                    className="w-full h-11 px-3 rounded-xl text-sm tnum outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                    Owner PIN (4 digits)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="1234"
                    value={nhPin}
                    onChange={(e) => {
                      setNhPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                      setNhError(null);
                    }}
                    className="w-full h-11 px-3 rounded-xl text-sm font-bold tnum outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>
              </div>

              {nhError && (
                <div
                  className="px-3 py-2 rounded-xl text-xs font-semibold"
                  style={{ background: "rgba(220,38,38,0.08)", color: "var(--edit-red)" }}
                >
                  {nhError}
                </div>
              )}

              <button
                type="button"
                disabled={!nhName.trim() || nhPin.length !== 4}
                onClick={() => {
                  const trimmedName = nhName.trim();
                  if (!trimmedName) {
                    setNhError("Enter the hotel name.");
                    return;
                  }
                  const cleanCode = (nhCode.trim() || slugifyHotelCode(trimmedName)).replace(/^_+|_+$/g, "");
                  if (!cleanCode) {
                    setNhError("Enter a valid Hotel login ID.");
                    return;
                  }
                  if (hotels.some((h) => h.code.toLowerCase() === cleanCode.toLowerCase())) {
                    setNhError(`Login ID "${cleanCode}" is already used by another hotel.`);
                    return;
                  }
                  if (nhPin.length !== 4) {
                    setNhError("Owner PIN must be 4 digits.");
                    return;
                  }
                  const cleanShortName =
                    nhShortName.trim() || deriveDefaultShortName(trimmedName) || trimmedName;
                  addHotel({
                    code: cleanCode,
                    name: trimmedName,
                    shortName: cleanShortName,
                    address: nhAddress.trim() || "Ahmedabad",
                    phone: nhPhone.trim(),
                    ownerPhones: nhPhone.trim() ? [nhPhone.trim()] : [],
                    departments: ["Default"],
                    ownerPin: nhPin,
                    billingBasis: "delivered",
                    staffList: [],
                  });
                  setNewHotelModal(false);
                  resetNewHotelForm();
                }}
                className="h-12 mt-1 rounded-full text-sm font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{ background: "var(--blue-primary)" }}
              >
                Save hotel client
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hotel QR Card Modal */}
      {qrHotelId && hotels.find((h) => h.id === qrHotelId) && (
        <HotelQRModal
          hotel={hotels.find((h) => h.id === qrHotelId)!}
          onClose={() => setQrHotelId(null)}
        />
      )}

      {/* Bulk Excel / CSV Rate Upload Modal */}
      {bulkRateOpen && activeHotelDetail && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setBulkRateOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-[24px] p-5 animate-sheet max-h-[85dvh] overflow-y-auto"
            style={{ background: "var(--modal-bg)", border: "1px solid var(--border-strong)", boxShadow: "var(--dock-shadow)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold m-0">Upload rate Excel · {activeHotelDetail.shortName}</h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                  Replaces this hotel&apos;s rate list with the rows in your Excel sheet
                </p>
              </div>
              <button onClick={() => setBulkRateOpen(false)} className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer" style={{ background: "var(--bg-subtle)" }}>
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Apply uploaded rates from month
                </label>
                <input
                  type="month"
                  value={bulkMonth}
                  onChange={(e) => setBulkMonth(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl text-xs font-bold tnum outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Choose Excel (.xlsx / .xls) or CSV file
                </label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const res = await parseRateUploadFile(f);
                    setBulkParsed(res);
                    setBulkFeedback(null);
                  }}
                  className="w-full text-xs p-2.5 rounded-xl cursor-pointer"
                  style={{ background: "var(--bg-subtle)", border: "1px dashed var(--border-strong)" }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Or paste CSV lines (Item, Section, Unit, Rate)
                </label>
                <textarea
                  rows={3}
                  placeholder={"King Top Sheet, PARTICULARS, piece, 22\nPillow Cover, PARTICULARS, piece, 6.5"}
                  value={bulkCsvPaste}
                  onChange={(e) => setBulkCsvPaste(e.target.value)}
                  className="w-full p-2.5 rounded-xl text-xs font-mono outline-none resize-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!bulkCsvPaste.trim()) return;
                    setBulkParsed(parseRateCsvText(bulkCsvPaste));
                    setBulkFeedback(null);
                  }}
                  className="mt-1.5 h-8 px-3 rounded-full text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                >
                  Preview pasted CSV
                </button>
              </div>

              {bulkParsed && (
                <div className="p-3 rounded-xl text-xs" style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}>
                  <div className="font-bold mb-1">
                    Preview: {bulkParsed.valid.length} valid · {bulkParsed.errors.length} errors
                  </div>
                  {bulkParsed.errors.length > 0 && (
                    <div className="mb-2 text-[11px]" style={{ color: "var(--edit-red)" }}>
                      Atomic check failed — fix these rows before saving:
                      <ul className="m-0 pl-4 mt-1">
                        {bulkParsed.errors.slice(0, 5).map((err) => (
                          <li key={err.rowNum}>Row {err.rowNum} ({err.itemName}): {err.error}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="max-h-36 overflow-y-auto flex flex-col gap-1">
                    {bulkParsed.valid.slice(0, 10).map((row) => (
                      <div key={row.rowNum} className="flex justify-between tnum">
                        <span className="truncate">{row.itemName} ({row.unit})</span>
                        <strong>₹{formatRate(row.rate)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {bulkFeedback && (
                <div className="text-xs font-bold" style={{ color: "var(--status-green)" }}>
                  {bulkFeedback}
                </div>
              )}

              <button
                disabled={!bulkParsed || bulkParsed.errors.length > 0 || bulkParsed.valid.length === 0}
                onClick={() => {
                  if (!bulkParsed || bulkParsed.errors.length > 0) return;
                  const res = bulkApplyGarmentRates(activeHotelDetail.id, bulkMonth, bulkParsed.valid);
                  setBulkFeedback(
                    `Replaced rate list: ${res.updated + res.created} items from ${getMonthLabel(bulkMonth)}${
                      res.removed > 0 ? ` (${res.removed} old items removed)` : ""
                    }.`
                  );
                }}
                className="h-11 rounded-full text-sm font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{ background: "var(--blue-primary)" }}
              >
                Replace list with {bulkParsed?.valid.length ?? 0} items
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send All Bills (Month-end Checklist + 1-Click ZIP) Modal */}
      {sendAllBillsOpen && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
          onClick={() => setSendAllBillsOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-[24px] p-5 animate-sheet max-h-[82dvh] sm:max-h-[86dvh] overflow-y-auto"
            style={{
              background: "var(--modal-bg)",
              border: "1px solid var(--border-strong)",
              boxShadow: "var(--dock-shadow)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold m-0">Send all bills · {getMonthLabel(summaryMonth)}</h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                  Download 1 ZIP containing separate Excel bills for all {hotels.length} hotels
                </p>
              </div>
              <button onClick={() => setSendAllBillsOpen(false)} className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer" style={{ background: "var(--bg-subtle)" }}>
                <X size={16} />
              </button>
            </div>

            <button
              disabled={zipDownloading}
              onClick={async () => {
                setZipDownloading(true);
                await exportAllBillsZip(hotels, getMonthLabel(summaryMonth), (hId) =>
                  buildMonthlyMatrix(hId, summaryMonth, chalans, garments, "delivered")
                );
                setZipDownloading(false);
              }}
              className="w-full h-11 rounded-full text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer mb-4"
              style={{ background: "var(--blue-primary)" }}
            >
              <Archive size={16} />
              <span>{zipDownloading ? "Packaging ZIP…" : `Download All ${hotels.length} Hotel Bills (.zip)`}</span>
            </button>

            <div className="flex flex-col gap-2">
              {hotels.map((h) => {
                const rows = buildMonthlyMatrix(h.id, summaryMonth, chalans, garments, "delivered");
                const qty = rows.reduce((s, r) => s + r.dailyCounts.reduce((a, b) => a + b, 0), 0);
                const amt = rows.reduce((s, r) => s + r.dailyCounts.reduce((a, b) => a + b, 0) * r.rate, 0);
                const missingCount = findMissingRateRows(rows).length;
                const sent = Boolean(sentBillMap[h.id]);

                return (
                  <div
                    key={h.id}
                    className="p-3 rounded-xl flex items-center justify-between gap-2 text-xs"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{h.name}</div>
                      <div className="tnum mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                        {qty.toLocaleString("en-IN")} pcs · {hideMoney ? "₹ ••••" : formatINR(amt, 0)}
                        {missingCount > 0 && (
                          <span className="ml-1.5 font-bold" style={{ color: "var(--status-amber)" }}>
                            · {missingCount} missing rate
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          setSentBillMap((m) => ({ ...m, [h.id]: true }));
                          shareWhatsAppText(
                            `${h.name} — ${getMonthLabel(summaryMonth)} Laundry Bill\nDelivered: ${qty.toLocaleString("en-IN")} pcs\nAmount: ${formatINR(amt)}`
                          );
                        }}
                        className="h-8 px-2.5 rounded-full font-semibold inline-flex items-center gap-1 cursor-pointer"
                        style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                      >
                        <Share2 size={12} />
                        <span>{sent ? "Sent ✓" : "WhatsApp"}</span>
                      </button>
                      <button
                        onClick={() => setSentBillMap((m) => ({ ...m, [h.id]: !m[h.id] }))}
                        title="Toggle sent"
                        className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                        style={{
                          background: sent ? "rgba(22,163,74,0.14)" : "var(--bg-elevated)",
                          color: sent ? "var(--status-green)" : "var(--ink-muted)",
                        }}
                      >
                        <Check size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
