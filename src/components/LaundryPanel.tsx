"use client";

import React, { useState } from "react";
import {
  ChevronRight,
  ClipboardCheck,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { AppShell, NavTab, NotificationNavigateTarget } from "@/components/AppShell";
import { ChalanSheet } from "@/components/ChalanSheet";
import { ExpensesLedger } from "@/components/ExpensesLedger";
import { HotelAvatar } from "@/components/HotelAvatar";
import { HotelProfilePage } from "@/components/HotelProfilePage";
import { EditorialHeroKPI, FourUpActionDock } from "@/components/V3Widgets";
import {
  chalanTotals,
  formatChalanDateRange,
  formatShortDate,
  hotelLateMetrics,
  isChalanOver3Days,
} from "@/lib/calc";
import { Chalan, ServiceTicket, WashStatus } from "@/types/laundry";

export function LaundryPanel() {
  const {
    activeStaffId,
    laundryStaff,
    hotels,
    garments,
    chalans,
    editRequests,
    tickets,
    reviewEditRequest,
    addTicket,
  } = useApp();

  const staff = laundryStaff.find((s) => s.id === activeStaffId) ?? laundryStaff[0];
  const [tab, setTab] = useState<"home" | "chalans" | "hotels" | "issues">(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "chalans" || t === "hotels" || t === "issues") return t;
    }
    return "home";
  });
  const [issueSubTab, setIssueSubTab] = useState<"edits" | "rewash" | "tickets" | "expenses">("edits");
  const [chalanFilter, setChalanFilter] = useState<"all" | WashStatus>("all");
  const [chalanSearch, setChalanSearch] = useState("");
  const [hotelSearch, setHotelSearch] = useState("");
  const [hotelStatusFilter, setHotelStatusFilter] = useState<"all" | "pending" | "clear">("all");
  const [selectedHotelId, setSelectedHotelId] = useState<string | null>(null);
  const [openChalanId, setOpenChalanId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("chalan");
    }
    return null;
  });
  const [inspectTicketId, setInspectTicketId] = useState<string | null>(null);

  // Raise Ticket modal
  const [ticketModal, setTicketModal] = useState(false);
  const [tkHotelId, setTkHotelId] = useState("hillock");
  const [tkChalanNo, setTkChalanNo] = useState(() => chalans.find((c) => c.hotelId === "hillock")?.chalanNo ?? "");
  const [tkCategory, setTkCategory] = useState<ServiceTicket["category"]>("Damage note");
  const [tkTitle, setTkTitle] = useState("");
  const [tkMsg, setTkMsg] = useState("");

  const pendingEdits = editRequests.filter((e) => e.status === "pending");
  const openTickets = tickets.filter((t) => t.status === "open");
  const sortedEdits = [...editRequests].sort((a, b) =>
    a.status === "pending" && b.status !== "pending" ? -1 : a.status !== "pending" && b.status === "pending" ? 1 : 0
  );
  const sortedTickets = [...tickets].sort((a, b) =>
    a.status === "open" && b.status !== "open" ? -1 : a.status !== "open" && b.status === "open" ? 1 : 0
  );

  const sortedChalans = [...chalans].sort((a, b) => {
    const bcDiff = chalanTotals(b).bc - chalanTotals(a).bc;
    if (bcDiff !== 0) return bcDiff;
    return b.date.localeCompare(a.date);
  });

  const filteredChalans = sortedChalans.filter((c) => {
    if (chalanFilter !== "all" && c.washStatus !== chalanFilter) return false;
    if (chalanSearch.trim()) {
      const h = hotels.find((x) => x.id === c.hotelId);
      const q = chalanSearch.toLowerCase();
      return (
        c.chalanNo.toLowerCase().includes(q) ||
        c.date.includes(q) ||
        (h?.name.toLowerCase().includes(q) ?? false) ||
        (h?.shortName.toLowerCase().includes(q) ?? false) ||
        c.lines.some((l) => l.itemName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const rewashLines = chalans.flatMap((c) => {
    const h = hotels.find((x) => x.id === c.hotelId);
    return c.lines
      .filter((l) => l.rewashQty > 0 || l.damageLostQty > 0)
      .map((l) => ({ chalan: c, hotelName: h?.shortName ?? "", line: l }));
  });

  const openChalans = sortedChalans.filter((c) => c.washStatus !== "done" || chalanTotals(c).bc > 0);
  const floorTotals = chalans.reduce(
    (acc, c) => {
      const t = chalanTotals(c);
      return {
        totalPcs: acc.totalPcs + t.soiled,
        totalBc: acc.totalBc + t.bc,
        totalRewash: acc.totalRewash + t.rewash,
        pending: acc.pending + (c.washStatus === "pending" ? t.soiled : 0),
        washing: acc.washing + (c.washStatus === "washing" ? t.soiled : 0),
        done: acc.done + (c.washStatus === "done" ? t.soiled : 0),
      };
    },
    { totalPcs: 0, totalBc: 0, totalRewash: 0, pending: 0, washing: 0, done: 0 }
  );

  // Clean 4-tab Laundry Staff Navigation (Zero ₹ anywhere)
  const tabs: NavTab[] = [
    { id: "home", label: "Home", icon: "home" },
    { id: "chalans", label: "Chalans", icon: "chalans" },
    { id: "hotels", label: "Hotels", icon: "hotels" },
    {
      id: "issues",
      label: "Issues",
      icon: "issues",
      badge: pendingEdits.length + openTickets.length || undefined,
    },
  ];

  const handleNotificationNavigate = (target: NotificationNavigateTarget) => {
    if (target.chalanId) {
      setOpenChalanId(target.chalanId);
      return;
    }
    if (target.tab === "chalans" || target.tab === "hotels" || target.tab === "issues") {
      setOpenChalanId(null);
      setSelectedHotelId(null);
      setTab(target.tab);
    }
  };

  const handleLogoTap = () => {
    setOpenChalanId(null);
    setSelectedHotelId(null);
    setTab("home");
  };

  const renderLaundryChalanCard = (c: Chalan) => {
    const h = hotels.find((x) => x.id === c.hotelId);
    const t = chalanTotals(c);
    const isOver3 = isChalanOver3Days(c);
    const allDone = c.washStatus === "done" && t.bc === 0;
    const hasRedEdit = c.lines.some((l) => l.soiledEditColor === "red" || l.freshEditColor === "red");
    const hasBlueEdit = c.lines.some((l) => l.soiledEditColor === "blue" || l.freshEditColor === "blue");
    const pickupSigns =
      (c.signatures.soiled_hotel_issuer ? 1 : 0) + (c.signatures.soiled_laundry_collector ? 1 : 0);
    const deliverySigns =
      (c.signatures.fresh_laundry_deliverer ? 1 : 0) + (c.signatures.fresh_hotel_receiver ? 1 : 0);

    return (
      <button
        key={c.id}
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
                <span className="text-xs whitespace-nowrap tnum" style={{ color: "var(--ink-secondary)" }}>
                  {formatShortDate(c.date)}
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

        <div className="grid grid-cols-4 gap-1.5 text-center tnum w-full">
          {[
            { label: "B/F", value: t.bf, color: "var(--ink-secondary)" },
            { label: "Soiled", value: t.soiled, color: "var(--ink-primary)" },
            { label: "Fresh", value: t.fresh, color: "var(--status-green)" },
            {
              label: "B/C",
              value: t.bc,
              color: t.bc > 0 ? "var(--blue-text)" : "var(--status-green)",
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

  if (openChalanId) {
    return (
      <AppShell
        tabs={tabs}
        activeTab={selectedHotelId ? "hotels" : "chalans"}
        onTabChange={(id) => {
          setOpenChalanId(null);
          setSelectedHotelId(null);
          setTab(id as typeof tab);
        }}
        identityLabel="CNC Laundry"
        identitySub={`${staff.name} · ${staff.roleTitle}`}
        showHomePill
        onAvatarClick={handleLogoTap}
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

  const totalOpenIssues = pendingEdits.length + openTickets.length;
  const laundryHero =
    tab === "home" ? (
      <div className="flex flex-col gap-5">
        <EditorialHeroKPI
          subtitle="On wash floor"
          value={`${floorTotals.totalBc.toLocaleString("en-IN")} pcs`}
          secondaryLine={`${openChalans.length} open ${openChalans.length === 1 ? "chalan" : "chalans"} · ${floorTotals.washing.toLocaleString("en-IN")} soiled washing`}
          onSecondaryClick={() => setTab("chalans")}
          pillText={
            totalOpenIssues === 0 && floorTotals.totalRewash === 0 ? (
              "0 open issues · All clear"
            ) : (
              <>
                <span>
                  {totalOpenIssues} open {totalOpenIssues === 1 ? "issue" : "issues"}
                </span>
                {floorTotals.totalRewash > 0 && (
                  <span className="font-bold" style={{ color: "var(--edit-red)" }}>
                    {" · "}
                    {floorTotals.totalRewash} re-wash
                  </span>
                )}
              </>
            )
          }
          onPillClick={() => {
            setIssueSubTab(
              pendingEdits.length > 0 ? "edits" : rewashLines.length > 0 ? "rewash" : "tickets"
            );
            setTab("issues");
          }}
        />

        <FourUpActionDock
          actions={[
            {
              label: "Verify pickup",
              icon: <ClipboardCheck size={19} strokeWidth={2.2} />,
              tone: "dark",
              onClick: () => {
                const pendingPickup = sortedChalans.find((c) => !c.signatures.soiled_laundry_collector);
                if (pendingPickup) {
                  setOpenChalanId(pendingPickup.id);
                } else {
                  setTab("chalans");
                }
              },
            },
            {
              label: "Raise ticket",
              icon: <Plus size={20} strokeWidth={2.2} />,
              tone: "sky",
              onClick: () => setTicketModal(true),
            },
          ]}
        />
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
      identityLabel="CNC Laundry"
      identitySub={`${staff.name} · ${staff.roleTitle}`}
      showHomePill={tab !== "home"}
      onAvatarClick={handleLogoTap}
      onNotificationNavigate={handleNotificationNavigate}
      heroContent={laundryHero}
    >
      {/* SCREEN L1 — LAUNDRY STAFF HOME */}
      {tab === "home" && (
        <div className="flex flex-col gap-5">
          <section>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-base font-bold m-0">Open chalans</h2>
              <button
                type="button"
                onClick={() => setTab("chalans")}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: "var(--blue-text)" }}
              >
                View all ({sortedChalans.length})
              </button>
            </div>
            <div className="flex flex-col gap-2.5">
              {(openChalans.length > 0 ? openChalans : sortedChalans.slice(0, 3)).map((c) =>
                renderLaundryChalanCard(c)
              )}
            </div>
          </section>
        </div>
      )}

      {/* SCREEN L2 — CHALANS */}
      {tab === "chalans" && (
        <div className="flex flex-col gap-3.5">
          {/* Standard 51px Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight m-0 truncate">Chalans</h1>
              <p className="text-xs m-0 mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                {filteredChalans.length} {filteredChalans.length === 1 ? "chalan" : "chalans"} ·{" "}
                {filteredChalans.reduce((s, c) => s + chalanTotals(c).bc, 0).toLocaleString("en-IN")} pcs B/C
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTicketModal(true)}
              className="h-9 px-3.5 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
              style={{ background: "var(--blue-primary)" }}
            >
              <Plus size={14} />
              <span>Raise ticket</span>
            </button>
          </div>

          {/* Unified White Search Bar */}
          <div
            className="h-10 px-3.5 rounded-xl flex items-center gap-2"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
          >
            <Search size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
            <input
              type="text"
              placeholder="Search hotel, chalan #, or item"
              value={chalanSearch}
              onChange={(e) => setChalanSearch(e.target.value)}
              className="w-full bg-transparent text-xs font-medium outline-none"
            />
            {chalanSearch && (
              <button
                type="button"
                onClick={() => setChalanSearch("")}
                aria-label="Clear chalan search"
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Unified 32px / 12px Segmented Filter */}
          <div
            className="grid grid-cols-4 p-1 rounded-full gap-1"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            {(["all", "pending", "washing", "done"] as const).map((f) => {
              const active = chalanFilter === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setChalanFilter(f)}
                  className="h-8 px-1.5 rounded-full text-xs font-semibold capitalize cursor-pointer whitespace-nowrap transition-colors"
                  style={{
                    background: active ? "var(--mono-cta-bg)" : "transparent",
                    color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                  }}
                >
                  {f}
                </button>
              );
            })}
          </div>

          {filteredChalans.length === 0 ? (
            <div
              className="p-6 rounded-2xl text-center text-xs"
              style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
            >
              No floor chalans match this filter.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredChalans.map((c) => renderLaundryChalanCard(c))}
            </div>
          )}
        </div>
      )}

      {/* SCREEN L3 — HOTELS OVERVIEW (Counts Only Executive 2-Column Tiles, Zero ₹) */}
      {tab === "hotels" && (() => {
        const selectedHotelDetail = selectedHotelId
          ? hotels.find((x) => x.id === selectedHotelId) ?? null
          : null;
        if (selectedHotelDetail) {
          return (
            <HotelProfilePage
              hotel={selectedHotelDetail}
              mode="laundry"
              hideFinancials
              garments={garments}
              chalans={chalans}
              editRequests={editRequests}
              tickets={tickets}
              onBack={() => setSelectedHotelId(null)}
              onOpenChalan={(id) => setOpenChalanId(id)}
              renderChalanCard={(c) => renderLaundryChalanCard(c)}
              onReviewEdit={(id, decision) => reviewEditRequest(id, decision, staff.name)}
              onInspectTicket={(id) => setInspectTicketId(id)}
            />
          );
        }
        return (
        <div className="flex flex-col gap-3.5">
          {/* Standard 51px Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight m-0 truncate">Hotels</h1>
              <p className="text-xs m-0 mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                {hotels.length} clients · {floorTotals.totalBc.toLocaleString("en-IN")} pcs B/C
              </p>
            </div>
            <span
              className="text-[11px] font-semibold px-2.5 py-1 rounded-full tnum shrink-0"
              style={{
                background: "var(--blue-tint)",
                color: "var(--blue-text)",
                border: "1px solid var(--border-hairline)",
              }}
            >
              Counts only
            </span>
          </div>

          {/* Unified White Search Bar */}
          <div
            className="h-10 px-3.5 rounded-xl flex items-center gap-2"
            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
          >
            <Search size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
            <input
              type="text"
              placeholder="Search hotel name or login ID"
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

          {/* Unified 32px / 12px Filter Switch */}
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

          {/* Option 1 Executive 2-Column Tiles (Counts Only — Zero ₹) */}
          {(() => {
            const q = hotelSearch.trim().toLowerCase();
            const entries = hotels
              .map((h) => {
                const hc = chalans.filter((c) => c.hotelId === h.id);
                const bc = hc.reduce((s, c) => s + chalanTotals(c).bc, 0);
                const soiled = hc.reduce((s, c) => s + chalanTotals(c).soiled, 0);
                const hEdits = editRequests.filter((e) => e.hotelId === h.id && e.status === "pending").length;
                const hTks = tickets.filter((t) => t.hotelId === h.id && t.status === "open").length;
                const lateStats = hotelLateMetrics(h.id, chalans);
                const rewashCount = hc.filter((c) => chalanTotals(c).rewash > 0 && c.washStatus !== "done").length;
                const urgentCount = hEdits + hTks + lateStats.over3Chalans + rewashCount;
                const priorityRank =
                  urgentCount > 0 && bc > 0 ? 0 : urgentCount > 0 ? 1 : bc > 0 ? 2 : 3;
                return { h, hc, bc, soiled, urgentCount, priorityRank };
              })
              .filter(({ h, bc }) => {
                if (hotelStatusFilter === "pending" && bc === 0) return false;
                if (hotelStatusFilter === "clear" && bc > 0) return false;
                if (!q) return true;
                return (
                  h.name.toLowerCase().includes(q) ||
                  h.shortName.toLowerCase().includes(q) ||
                  h.code.toLowerCase().includes(q)
                );
              })
              .sort((a, b) => a.priorityRank - b.priorityRank || b.urgentCount - a.urgentCount || b.bc - a.bc);

            if (entries.length === 0) {
              return (
                <div
                  className="p-6 rounded-2xl text-center text-xs"
                  style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
                >
                  No hotels match this filter.
                </div>
              );
            }

            return (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
                {entries.map(({ h, hc, bc, soiled, urgentCount }) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setSelectedHotelId(h.id)}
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
                          <HotelAvatar hotel={h} size="md" highlighted={bc > 0} tone="dark" />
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
                        <div className="text-[11px] font-mono truncate mt-0.5" style={{ color: "var(--ink-muted)" }}>
                          {h.code}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-baseline justify-between gap-1 pt-2.5 tnum"
                      style={{ borderTop: "1px solid var(--border-hairline)" }}
                    >
                      <span
                        className="text-[12px] font-semibold truncate"
                        style={{ color: soiled > 0 ? "var(--ink-primary)" : "var(--ink-muted)" }}
                      >
                        {soiled > 0 ? `${soiled.toLocaleString("en-IN")} in` : `${hc.length} chalans`}
                      </span>
                      <span
                        className="text-[11px] font-bold shrink-0"
                        style={{ color: bc > 0 ? "var(--blue-text)" : "var(--status-green)" }}
                      >
                        {bc > 0 ? `${bc} B/C` : "All clear"}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            );
          })()}
        </div>
        );
      })()}

      {/* SCREEN L4 — ISSUES HUB (Edits | Re-wash | Tickets | Expenses) */}
      {tab === "issues" && (
        <div className="flex flex-col gap-3.5">
          {/* Standard 51px Header Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight m-0 truncate">Issues</h1>
              <p className="text-xs m-0 mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                {pendingEdits.length} edits · {rewashLines.length} re-wash · {openTickets.length} tickets
              </p>
            </div>
            <button
              onClick={() => setTicketModal(true)}
              className="h-9 px-3.5 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
              style={{ background: "var(--blue-primary)" }}
            >
              <Plus size={14} />
              <span>Raise ticket</span>
            </button>
          </div>

          {/* Unified 32px / 12px 4-Tab Bar */}
          <div
            className="flex items-center justify-between gap-0.5 p-1 rounded-full"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            {(
              [
                { id: "edits", label: pendingEdits.length > 0 ? `Edits (${pendingEdits.length})` : "Edits" },
                { id: "rewash", label: rewashLines.length > 0 ? `Re-wash (${rewashLines.length})` : "Re-wash" },
                { id: "tickets", label: openTickets.length > 0 ? `Tickets (${openTickets.length})` : "Tickets" },
                { id: "expenses", label: "Expenses" },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setIssueSubTab(sub.id)}
                className="h-8 px-2 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                style={{
                  background: issueSubTab === sub.id ? "var(--mono-cta-bg)" : "transparent",
                  color: issueSubTab === sub.id ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                }}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {issueSubTab === "edits" && (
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
                      borderBottom: idx < sortedEdits.length - 1 ? "1px solid var(--border-hairline)" : "none",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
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
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] truncate" style={{ color: "var(--ink-secondary)" }}>
                        #{er.chalanNo} · {er.reason}
                      </span>
                      {er.status === "pending" && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => reviewEditRequest(er.id, "approved", staff.name)}
                            className="h-7 px-3 rounded-full text-[11px] font-bold cursor-pointer active:scale-[0.98]"
                            style={{ background: "rgba(22,163,74,0.12)", color: "var(--status-green)" }}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewEditRequest(er.id, "rejected", staff.name)}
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
          )}

          {issueSubTab === "rewash" && (
            <div
              className="rounded-2xl overflow-hidden"
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-hairline)",
                boxShadow: "var(--card-float-shadow)",
              }}
            >
              {rewashLines.map(({ chalan, hotelName, line }, idx) => (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => setOpenChalanId(chalan.id)}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer active:bg-black/[0.02]"
                  style={{
                    borderLeft: `3.5px solid ${line.damageLostQty > 0 ? "var(--edit-red)" : "var(--status-amber)"}`,
                    borderBottom: idx < rewashLines.length - 1 ? "1px solid var(--border-hairline)" : "none",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-bold truncate">
                      {hotelName} · {line.itemName} (#{chalan.chalanNo})
                    </div>
                    <div className="text-[11.5px] mt-0.5 truncate" style={{ color: "var(--ink-secondary)" }}>
                      {line.remarks || "Logged on wash floor"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 tnum">
                    {line.rewashQty > 0 && (
                      <span
                        className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"
                        style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                      >
                        <RotateCcw size={10} /> {line.rewashQty} re-wash
                      </span>
                    )}
                    {line.damageLostQty > 0 && (
                      <span
                        className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{ background: "rgba(220,38,38,0.10)", color: "var(--edit-red)" }}
                      >
                        {line.damageLostQty} dmg
                      </span>
                    )}
                    <ChevronRight size={14} style={{ color: "var(--ink-muted)" }} />
                  </div>
                </button>
              ))}
            </div>
          )}

          {issueSubTab === "tickets" && (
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
                      borderLeft: `3.5px solid ${isOpen ? "var(--blue-primary)" : "var(--status-green)"}`,
                      borderBottom: idx < sortedTickets.length - 1 ? "1px solid var(--border-hairline)" : "none",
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
                        className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full capitalize"
                        style={{
                          background: isOpen ? "var(--blue-tint)" : "rgba(22,163,74,0.12)",
                          color: isOpen ? "var(--blue-text)" : "var(--status-green)",
                        }}
                      >
                        {tk.status}
                      </span>
                      <ChevronRight size={14} style={{ color: "var(--ink-muted)" }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {issueSubTab === "expenses" && <ExpensesLedger addedByName={staff.name} />}
        </div>
      )}

      {/* Ticket Detail Sheet */}
      {(() => {
        const inspectedTicket = tickets.find((t) => t.id === inspectTicketId);
        if (!inspectedTicket) return null;
        const h = hotels.find((x) => x.id === inspectedTicket.hotelId);
        return (
          <div
            className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
            onClick={() => setInspectTicketId(null)}
          >
            <div
              className="w-full max-w-md rounded-[24px] p-5 animate-sheet flex flex-col gap-3 max-h-[82dvh] overflow-y-auto"
              style={{
                background: "var(--modal-bg)",
                border: "1px solid var(--border-strong)",
                boxShadow: "var(--dock-shadow)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className="inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full capitalize mb-1.5"
                    style={{
                      background: inspectedTicket.status === "open" ? "var(--blue-tint)" : "rgba(22,163,74,0.12)",
                      color: inspectedTicket.status === "open" ? "var(--blue-text)" : "var(--status-green)",
                    }}
                  >
                    {inspectedTicket.status}
                  </span>
                  <h3 className="text-base font-bold m-0">{inspectedTicket.title}</h3>
                  <div className="text-[11px] mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                    {h?.shortName ?? "Hotel"} · {inspectedTicket.category}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectTicketId(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                  style={{ background: "var(--bg-subtle)" }}
                >
                  <X size={15} />
                </button>
              </div>
              <div
                className="p-3.5 rounded-2xl text-xs leading-relaxed"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                {inspectedTicket.message}
              </div>
              <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                Raised by {inspectedTicket.raisedByName} ({inspectedTicket.raisedByRole}) · {inspectedTicket.createdAt}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Raise a Ticket Modal */}
      {ticketModal && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
          onClick={() => setTicketModal(false)}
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
              <h3 className="text-base font-bold m-0">Raise a floor ticket</h3>
              <button onClick={() => setTicketModal(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: "var(--bg-subtle)" }}>
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <select
                value={tkHotelId}
                onChange={(e) => {
                  const nextHotelId = e.target.value;
                  setTkHotelId(nextHotelId);
                  setTkChalanNo(chalans.find((c) => c.hotelId === nextHotelId)?.chalanNo ?? "");
                }}
                className="h-11 px-3 rounded-xl text-xs font-semibold outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>
              {(() => {
                const targetChalans = chalans.filter((c) => c.hotelId === tkHotelId);
                return targetChalans.length > 0 ? (
                  <select
                    value={tkChalanNo}
                    onChange={(e) => setTkChalanNo(e.target.value)}
                    aria-label="Chalan number (required)"
                    className="h-11 px-3 rounded-xl text-xs font-semibold tnum outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    <option value="">Select Chalan # (required)</option>
                    {targetChalans.map((c) => (
                      <option key={c.id} value={c.chalanNo}>
                        #{c.chalanNo} · {formatShortDate(c.date)} · {c.department}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Chalan # (required)"
                    value={tkChalanNo}
                    onChange={(e) => setTkChalanNo(e.target.value)}
                    className="h-11 px-3 rounded-xl text-xs outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                );
              })()}
              <select
                value={tkCategory}
                onChange={(e) => setTkCategory(e.target.value as ServiceTicket["category"])}
                className="h-11 px-3 rounded-xl text-xs font-semibold outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                <option>Damage note</option>
                <option>Shortage check</option>
                <option>Re-wash / Stain attention</option>
                <option>General</option>
              </select>
              <input
                type="text"
                placeholder="Short summary *"
                value={tkTitle}
                onChange={(e) => setTkTitle(e.target.value)}
                className="h-11 px-3 rounded-xl text-sm outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
              <textarea
                rows={3}
                placeholder="Note for hotel & admin"
                value={tkMsg}
                onChange={(e) => setTkMsg(e.target.value)}
                className="p-3 rounded-xl text-xs outline-none resize-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
              {(() => {
                const cleanChalan = tkChalanNo.trim().replace(/^#/, "");
                const canSubmit = Boolean(cleanChalan && tkTitle.trim());
                return (
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={() => {
                      if (!canSubmit) return;
                      addTicket({
                        hotelId: tkHotelId,
                        chalanNo: cleanChalan,
                        raisedByRole: "laundry",
                        raisedByName: staff.name,
                        category: tkCategory,
                        title: tkTitle.trim(),
                        message: tkMsg.trim(),
                      });
                      setTicketModal(false);
                      setTkTitle("");
                      setTkMsg("");
                    }}
                    className="h-12 rounded-full text-sm font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{ background: "var(--blue-primary)" }}
                  >
                    Submit ticket
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
