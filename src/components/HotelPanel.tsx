"use client";

import React, { useState } from "react";
import { CheckCircle2, ChevronRight, Plus, Search, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { AppShell, NavTab, NotificationNavigateTarget } from "@/components/AppShell";
import { ChalanSheet } from "@/components/ChalanSheet";
import { HotelAvatar } from "@/components/HotelAvatar";
import { EditorialHeroKPI, FourUpActionDock } from "@/components/V3Widgets";
import {
  chalanTotals,
  formatShortDate,
  isChalanOver3Days,
  todayLocalIso,
} from "@/lib/calc";
import { Chalan, ServiceTicket } from "@/types/laundry";

export function HotelPanel() {
  const {
    activeHotelId,
    activeHotelStaffId,
    hotels,
    chalans,
    editRequests,
    tickets,
    createChalan,
    addTicket,
    toggleTicketStatus,
  } = useApp();

  const hotel = hotels.find((h) => h.id === activeHotelId) ?? hotels[0];
  const activeHotelStaff =
    hotel.staffList.find((s) => s.id === activeHotelStaffId) ?? hotel.staffList[0];
  const [tab, setTab] = useState<"home" | "chalans" | "tickets">(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "chalans" || t === "tickets") return t;
    }
    return "home";
  });
  const [openChalanId, setOpenChalanId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("chalan");
    }
    return null;
  });

  // Raise Ticket modal
  const [ticketModal, setTicketModal] = useState(false);
  const [tkCategory, setTkCategory] = useState<ServiceTicket["category"]>("Re-wash / Stain attention");
  const [tkTitle, setTkTitle] = useState("");
  const [tkMsg, setTkMsg] = useState("");
  const [tkChalan, setTkChalan] = useState("");

  // New soiled chalan modal
  const [newChalanOpen, setNewChalanOpen] = useState(false);
  const [ncDept, setNcDept] = useState("All Categories");
  const [ncDate, setNcDate] = useState(() => todayLocalIso());

  const [chalanFilter, setChalanFilter] = useState<"all" | "pending" | "closed" | "items">("all");
  const [chalanSearch, setChalanSearch] = useState("");
  const [ticketFilter, setTicketFilter] = useState<"all" | "open" | "resolved">("all");
  const [ticketSearch, setTicketSearch] = useState("");
  const [inspectTicketId, setInspectTicketId] = useState<string | null>(null);
  const [inspectEditId, setInspectEditId] = useState<string | null>(null);

  const isChalanPending = (c: Chalan) => {
    const t = chalanTotals(c);
    return c.washStatus !== "done" || t.bc > 0 || t.rewash > 0;
  };

  const hotelChalans = chalans
    .filter((c) => c.hotelId === hotel.id)
    .sort((a, b) => {
      const bcDiff = chalanTotals(b).bc - chalanTotals(a).bc;
      if (bcDiff !== 0) return bcDiff;
      return b.date.localeCompare(a.date);
    });
  const hotelEditReqs = editRequests.filter((e) => e.hotelId === hotel.id);
  const hotelTickets = [...tickets.filter((t) => t.hotelId === hotel.id)].sort((a, b) =>
    a.status === "open" && b.status !== "open" ? -1 : a.status !== "open" && b.status === "open" ? 1 : 0
  );
  const openTicketsCount = hotelTickets.filter((t) => t.status === "open").length;

  const pendingItemRows = hotelChalans
    .flatMap((c) =>
      c.lines
        .map((l) => ({
          chalanId: c.id,
          chalanNo: c.chalanNo,
          date: c.date,
          itemName: l.itemName,
          bc: Math.max(0, l.bfQty + l.soiledIssuedQty - l.freshReceivedQty - l.damageLostQty),
        }))
        .filter((x) => x.bc > 0)
    )
    .filter((x) => {
      if (!chalanSearch.trim()) return true;
      const q = chalanSearch.toLowerCase();
      return (
        x.itemName.toLowerCase().includes(q) ||
        x.chalanNo.toLowerCase().includes(q) ||
        x.date.includes(q)
      );
    });

  const filteredHotelChalans = hotelChalans.filter((c) => {
    if (chalanFilter === "pending" && !isChalanPending(c)) return false;
    if (chalanFilter === "closed" && isChalanPending(c)) return false;
    if (chalanSearch.trim()) {
      const q = chalanSearch.toLowerCase();
      return (
        c.chalanNo.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.date.includes(q) ||
        c.lines.some((l) => l.itemName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const filteredTickets = hotelTickets.filter((tk) => {
    if (ticketFilter === "open" && tk.status !== "open") return false;
    if (ticketFilter === "resolved" && tk.status === "open") return false;
    if (ticketSearch.trim()) {
      const q = ticketSearch.toLowerCase();
      return (
        tk.title.toLowerCase().includes(q) ||
        tk.category.toLowerCase().includes(q) ||
        (tk.chalanNo ?? "").toLowerCase().includes(q) ||
        tk.raisedByName.toLowerCase().includes(q) ||
        tk.message.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const renderHotelChalanCard = (c: Chalan) => {
    const t = chalanTotals(c);
    const allDone = c.washStatus === "done" && t.bc === 0;
    const isOver3 = isChalanOver3Days(c);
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
          <HotelAvatar hotel={hotel} size="md" highlighted={!allDone} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2 w-full">
              <span className="text-sm font-bold leading-snug">{hotel.name}</span>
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

  const summary = hotelChalans.reduce(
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

  const tabs: NavTab[] = [
    { id: "home", label: "Home", icon: "home" },
    { id: "chalans", label: "Chalans", icon: "chalans" },
    { id: "tickets", label: "Tickets", icon: "tickets", badge: hotelTickets.filter((t) => t.status === "open").length || undefined },
  ];

  const handleNotificationNavigate = (target: NotificationNavigateTarget) => {
    if (target.chalanId) {
      setOpenChalanId(target.chalanId);
      return;
    }
    if (target.tab === "chalans" || target.tab === "tickets") {
      setOpenChalanId(null);
      setTab(target.tab);
    } else if (target.tab === "owner" || target.tab === "profile") {
      setOpenChalanId(null);
      setTab("chalans");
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
        identityLabel={hotel.name}
        identitySub={activeHotelStaff?.name ?? "Hotel Staff"}
        showHomePill
        onAvatarClick={() => {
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

  const totalRewash = hotelChalans.reduce((s, c) => s + chalanTotals(c).rewash, 0);
  const pendingEditsCount = hotelEditReqs.filter((e) => e.status === "pending").length;
  const overdueCount = hotelChalans.filter((c) => isChalanOver3Days(c)).length;

  const hotelHero =
    tab === "home" ? (
      <div className="flex flex-col gap-5">
        <EditorialHeroKPI
          subtitle="At laundry"
          value={`${summary.bc.toLocaleString("en-IN")} pcs`}
          secondaryLine={`${summary.soiled.toLocaleString("en-IN")} sent · ${summary.fresh.toLocaleString("en-IN")} fresh returned`}
          onSecondaryClick={() => setTab("chalans")}
          pillText={(() => {
            const hasUrgent = totalRewash > 0 || overdueCount > 0;
            if (openTicketsCount === 0 && !hasUrgent && pendingEditsCount === 0) {
              return "0 open issues · All clear";
            }
            const urgentLabel =
              totalRewash > 0
                ? `${totalRewash} re-wash`
                : overdueCount > 0
                  ? `${overdueCount} overdue`
                  : "";
            return (
              <>
                <span>
                  {openTicketsCount} open {openTicketsCount === 1 ? "ticket" : "tickets"}
                  {pendingEditsCount > 0 && !urgentLabel ? ` · ${pendingEditsCount} edit pending` : ""}
                </span>
                {urgentLabel && (
                  <span className="font-bold" style={{ color: "var(--edit-red)" }}>
                    {" · "}
                    {urgentLabel}
                  </span>
                )}
              </>
            );
          })()}
          onPillClick={() => setTab("tickets")}
        />

        <FourUpActionDock
          actions={[
            {
              label: "Issue soiled",
              icon: <Plus size={20} strokeWidth={2.2} />,
              tone: "dark",
              onClick: () => setNewChalanOpen(true),
            },
            {
              label: "Mark fresh",
              icon: <CheckCircle2 size={19} strokeWidth={2} />,
              tone: "sky",
              onClick: () => {
                const openDelivery =
                  hotelChalans.find((c) => !c.freshLockedForHotel) ?? hotelChalans[0];
                if (openDelivery) setOpenChalanId(openDelivery.id);
              },
            },
          ]}
        />
      </div>
    ) : undefined;

  return (
    <AppShell
      tabs={tabs}
      activeTab={tab}
      onTabChange={(id) => setTab(id as typeof tab)}
      identityLabel={hotel.name}
      identitySub={activeHotelStaff?.name ?? "Hotel Staff"}
      showHomePill={tab !== "home"}
      onAvatarClick={() => setTab("home")}
      onNotificationNavigate={handleNotificationNavigate}
      heroContent={hotelHero}
    >
      {/* SCREEN H1 — HOTEL HOME (Counts Only — Zero ₹) */}
      {tab === "home" && (
        <div className="flex flex-col gap-5">
          {/* Recent Chalans (Unified 4-Box Chalan Cards) */}
          <section>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-base font-bold m-0">Recent Chalans</h2>
              <button
                type="button"
                onClick={() => setTab("chalans")}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: "var(--blue-text)" }}
              >
                View all ({hotelChalans.length})
              </button>
            </div>
            <div className="flex flex-col gap-2.5">
              {hotelChalans.slice(0, 3).map(renderHotelChalanCard)}
            </div>
          </section>

          {/* Edit Request Status (Grouped Left-Accent Triage Inbox) */}
          {hotelEditReqs.length > 0 && (
            <section className="flex flex-col gap-1.5">
              <div
                className="text-[11px] font-bold uppercase tracking-wide px-1"
                style={{ color: "var(--ink-secondary)" }}
              >
                Edit request status
              </div>
              <div
                className="rounded-2xl overflow-hidden"
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  boxShadow: "var(--card-float-shadow)",
                }}
              >
                {hotelEditReqs.map((er, idx) => {
                  const borderColor =
                    er.status === "approved"
                      ? "var(--status-green)"
                      : er.status === "rejected"
                        ? "var(--edit-red)"
                        : "var(--blue-primary)";
                  const delta = er.requestedQty - er.previousQty;
                  const deltaText = `${er.previousQty} → ${er.requestedQty} (${delta >= 0 ? "+" : ""}${delta})`;
                  return (
                    <button
                      key={er.id}
                      type="button"
                      onClick={() => setInspectEditId(er.id)}
                      className="w-full px-3.5 py-3 flex flex-col gap-1.5 text-left cursor-pointer active:bg-black/[0.02]"
                      style={{
                        borderLeft: `3.5px solid ${borderColor}`,
                        borderBottom: idx < hotelEditReqs.length - 1 ? "1px solid var(--border-hairline)" : "none",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="text-[13.5px] font-bold truncate">{er.itemName}</span>
                        <span
                          className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full tnum shrink-0 whitespace-nowrap"
                          style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                        >
                          {deltaText}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="text-[11.5px] truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                          #{er.chalanNo} · {er.reason}
                        </span>
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full capitalize shrink-0"
                          style={{
                            background:
                              er.status === "approved"
                                ? "rgba(22,163,74,0.12)"
                                : er.status === "rejected"
                                  ? "rgba(220,38,38,0.10)"
                                  : "var(--bg-subtle)",
                            color:
                              er.status === "approved"
                                ? "var(--status-green)"
                                : er.status === "rejected"
                                  ? "var(--edit-red)"
                                  : "var(--ink-secondary)",
                          }}
                        >
                          {er.status}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SCREEN H2 — CHALANS */}
      {tab === "chalans" && (
        <div className="flex flex-col gap-3.5">
          {/* Standard 51px Header Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight m-0 truncate">Chalans</h1>
              <p className="text-xs m-0 mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                {filteredHotelChalans.length} {filteredHotelChalans.length === 1 ? "chalan" : "chalans"} ·{" "}
                {filteredHotelChalans.reduce((s, c) => s + chalanTotals(c).bc, 0).toLocaleString("en-IN")} pcs B/C
              </p>
            </div>
            <button
              onClick={() => setNewChalanOpen(true)}
              className="h-9 px-3.5 rounded-full text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
              style={{ background: "var(--blue-primary)" }}
            >
              + Issue soiled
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
              placeholder="Search chalan #, date, or item"
              value={chalanSearch}
              onChange={(e) => setChalanSearch(e.target.value)}
              className="w-full bg-transparent text-xs font-medium outline-none"
            />
            {chalanSearch && (
              <button
                type="button"
                onClick={() => setChalanSearch("")}
                aria-label="Clear search"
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
            {(
              [
                { id: "all", label: "All" },
                { id: "pending", label: "Pending" },
                { id: "closed", label: "Closed" },
                { id: "items", label: pendingItemRows.length > 0 ? `Items (${pendingItemRows.length})` : "Items" },
              ] as const
            ).map((f) => {
              const active = chalanFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setChalanFilter(f.id)}
                  className="h-8 px-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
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

          {chalanFilter === "items" ? (
            pendingItemRows.length === 0 ? (
              <div
                className="p-6 rounded-2xl text-center text-xs"
                style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
              >
                All garments returned — 0 pending items.
              </div>
            ) : (
              <div
                className="rounded-2xl overflow-hidden"
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  boxShadow: "var(--card-float-shadow)",
                }}
              >
                {pendingItemRows.map((row, idx) => (
                  <button
                    key={`${row.chalanId}-${idx}`}
                    type="button"
                    onClick={() => setOpenChalanId(row.chalanId)}
                    className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer active:bg-black/[0.02]"
                    style={{
                      borderBottom: idx < pendingItemRows.length - 1 ? "1px solid var(--border-hairline)" : "none",
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-bold truncate">{row.itemName}</div>
                      <div className="text-[11.5px] mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                        #{row.chalanNo} · {formatShortDate(row.date)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-bold tnum" style={{ color: "var(--blue-text)" }}>
                        {row.bc} pcs
                      </span>
                      <ChevronRight size={14} style={{ color: "var(--ink-muted)" }} />
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : filteredHotelChalans.length === 0 ? (
            <div
              className="p-6 rounded-2xl text-center text-xs"
              style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
            >
              No chalans match this filter.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredHotelChalans.map(renderHotelChalanCard)}
            </div>
          )}
        </div>
      )}

      {/* SCREEN H3 — TICKETS (Grouped Triage Inbox; No "Complaints") */}
      {tab === "tickets" && (
        <div className="flex flex-col gap-3.5">
          {/* Standard 51px Header Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight m-0 truncate">Tickets</h1>
              <p className="text-xs m-0 mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                {openTicketsCount > 0 ? `${openTicketsCount} open · Coordinate with CNC` : "All service tickets resolved"}
              </p>
            </div>
            <button
              onClick={() => {
                setTkChalan(hotelChalans[0]?.chalanNo ?? "");
                setTicketModal(true);
              }}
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
              placeholder="Search ticket title, category, or chalan #"
              value={ticketSearch}
              onChange={(e) => setTicketSearch(e.target.value)}
              className="w-full bg-transparent text-xs font-medium outline-none"
            />
            {ticketSearch && (
              <button
                type="button"
                onClick={() => setTicketSearch("")}
                aria-label="Clear ticket search"
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Unified 32px / 12px Segmented Filter */}
          <div
            className="grid grid-cols-3 p-1 rounded-full gap-1"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            {(
              [
                { id: "all", label: `All (${hotelTickets.length})` },
                { id: "open", label: openTicketsCount > 0 ? `Open (${openTicketsCount})` : "Open" },
                { id: "resolved", label: "Resolved" },
              ] as const
            ).map((f) => {
              const active = ticketFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTicketFilter(f.id)}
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

          {filteredTickets.length === 0 ? (
            <div
              className="p-6 rounded-2xl text-center text-xs"
              style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
            >
              No tickets in this view.
            </div>
          ) : (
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
                {filteredTickets.map((tk, idx) => {
                  const isOpen = tk.status === "open";
                  return (
                    <button
                      key={tk.id}
                      type="button"
                      onClick={() => setInspectTicketId(tk.id)}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer active:bg-black/[0.02]"
                      style={{
                        borderLeft: `3.5px solid ${isOpen ? "var(--ink-secondary)" : "var(--status-green)"}`,
                        borderBottom: idx < filteredTickets.length - 1 ? "1px solid var(--border-hairline)" : "none",
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-bold truncate">{tk.title}</div>
                        <div className="text-[11.5px] mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
                          {tk.category}{tk.chalanNo ? ` · #${tk.chalanNo}` : ""} · {tk.raisedByName.replace(/\s*\(.*?\)/, "")}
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
      )}

      {/* Edit Request Detail Sheet */}
      {(() => {
        const inspectedEdit = hotelEditReqs.find((e) => e.id === inspectEditId);
        if (!inspectedEdit) return null;
        const delta = inspectedEdit.requestedQty - inspectedEdit.previousQty;
        const linkedChalan = hotelChalans.find((c) => c.chalanNo === inspectedEdit.chalanNo);
        return (
          <div
            className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
            onClick={() => setInspectEditId(null)}
          >
            <div
              className="w-full max-w-md rounded-[24px] p-5 animate-sheet flex flex-col gap-4 max-h-[85dvh] overflow-y-auto"
              style={{
                background: "var(--modal-bg)",
                border: "1px solid var(--border-strong)",
                boxShadow: "var(--dock-shadow)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold tnum" style={{ color: "var(--ink-secondary)" }}>
                    {hotel.name} · Chalan #{inspectedEdit.chalanNo}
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
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span className="text-xs" style={{ color: "var(--ink-muted)" }}>
                    {inspectedEdit.requestedBy} · {inspectedEdit.requestedAt}
                  </span>
                  <span
                    className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full capitalize"
                    style={{
                      background:
                        inspectedEdit.status === "approved"
                          ? "rgba(22,163,74,0.12)"
                          : inspectedEdit.status === "rejected"
                            ? "rgba(220,38,38,0.10)"
                            : "var(--blue-tint)",
                      color:
                        inspectedEdit.status === "approved"
                          ? "var(--status-green)"
                          : inspectedEdit.status === "rejected"
                            ? "var(--edit-red)"
                            : "var(--blue-text)",
                    }}
                  >
                    {inspectedEdit.status}
                  </span>
                </div>
              </div>

              {linkedChalan && (
                <button
                  type="button"
                  onClick={() => {
                    setInspectEditId(null);
                    setOpenChalanId(linkedChalan.id);
                  }}
                  className="h-10 rounded-full text-xs font-bold text-white cursor-pointer"
                  style={{ background: "var(--blue-primary)" }}
                >
                  Open Chalan #{linkedChalan.chalanNo} →
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Ticket Detail Inspection Sheet */}
      {(() => {
        const inspectedTicket = hotelTickets.find((t) => t.id === inspectTicketId);
        if (!inspectedTicket) return null;
        const linkedChalan = inspectedTicket.chalanNo
          ? hotelChalans.find((c) => c.chalanNo === inspectedTicket.chalanNo)
          : undefined;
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
                    {inspectedTicket.category} {inspectedTicket.chalanNo ? `· #${inspectedTicket.chalanNo}` : ""}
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
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => toggleTicketStatus(inspectedTicket.id)}
                  className="h-10 px-4 rounded-full text-xs font-bold cursor-pointer shrink-0 w-full sm:w-auto sm:flex-1"
                  style={{
                    background:
                      inspectedTicket.status === "open"
                        ? "rgba(22,163,74,0.12)"
                        : "var(--bg-subtle)",
                    color:
                      inspectedTicket.status === "open"
                        ? "var(--status-green)"
                        : "var(--ink-primary)",
                    border:
                      inspectedTicket.status === "open"
                        ? "1px solid rgba(22,163,74,0.28)"
                        : "1px solid var(--border-hairline)",
                  }}
                >
                  {inspectedTicket.status === "open" ? "Mark resolved" : "Reopen ticket"}
                </button>
                {linkedChalan && (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectTicketId(null);
                      setOpenChalanId(linkedChalan.id);
                    }}
                    className="h-10 px-4 rounded-full text-xs font-bold text-white cursor-pointer shrink-0 w-full sm:w-auto sm:flex-1"
                    style={{ background: "var(--blue-primary)" }}
                  >
                    Open Chalan #{linkedChalan.chalanNo} →
                  </button>
                )}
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
              <h3 className="text-base font-bold m-0">Raise a service ticket</h3>
              <button onClick={() => setTicketModal(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: "var(--bg-subtle)" }}>
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <select
                value={tkCategory}
                onChange={(e) => setTkCategory(e.target.value as ServiceTicket["category"])}
                className="h-11 px-3 rounded-xl text-xs font-semibold outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                <option>Re-wash / Stain attention</option>
                <option>Shortage check</option>
                <option>Damage note</option>
                <option>Pickup timing</option>
                <option>General</option>
              </select>
              {hotelChalans.length > 0 ? (
                <select
                  value={tkChalan}
                  onChange={(e) => setTkChalan(e.target.value)}
                  aria-label="Chalan number (required)"
                  className="h-11 px-3 rounded-xl text-xs font-semibold tnum outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                >
                  <option value="">Select Chalan # (required)</option>
                  {hotelChalans.map((c) => (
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
                  value={tkChalan}
                  onChange={(e) => setTkChalan(e.target.value)}
                  className="h-11 px-3 rounded-xl text-xs outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              )}
              <input
                type="text"
                placeholder="Short title *"
                value={tkTitle}
                onChange={(e) => setTkTitle(e.target.value)}
                className="h-11 px-3 rounded-xl text-sm outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
              <textarea
                rows={3}
                placeholder="Details for CNC Laundry team"
                value={tkMsg}
                onChange={(e) => setTkMsg(e.target.value)}
                className="p-3 rounded-xl text-xs outline-none resize-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
              {(() => {
                const cleanChalan = tkChalan.trim().replace(/^#/, "");
                const canSubmit = Boolean(cleanChalan && tkTitle.trim());
                return (
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={() => {
                      if (!canSubmit) return;
                      addTicket({
                        hotelId: hotel.id,
                        chalanNo: cleanChalan,
                        raisedByRole: "hotel",
                        raisedByName: activeHotelStaff?.name ?? hotel.name,
                        category: tkCategory,
                        title: tkTitle.trim(),
                        message: tkMsg.trim(),
                      });
                      setTicketModal(false);
                      setTkChalan("");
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

      {/* New Soiled Chalan Modal */}
      {newChalanOpen && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
          onClick={() => setNewChalanOpen(false)}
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
              <h3 className="text-base font-bold m-0">Issue soiled chalan</h3>
              <button onClick={() => setNewChalanOpen(false)} className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: "var(--bg-subtle)" }}>
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <select
                value={ncDept}
                onChange={(e) => setNcDept(e.target.value)}
                className="h-11 px-3 rounded-xl text-sm font-semibold outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              >
                <option value="All Categories">All categories (Unified chalan)</option>
                {hotel.departments.map((d) => (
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
                const openToday = chalans.find(
                  (c) => c.hotelId === hotel.id && c.date === ncDate && c.washStatus !== "done"
                );
                return (
                  <>
                    {openToday && (
                      <div
                        className="px-3 py-2 rounded-xl text-xs font-medium"
                        style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                      >
                        Chalan #{openToday.chalanNo} already exists for this date — adding {ncDept} will auto-merge into one unified sheet.
                      </div>
                    )}
                    <button
                      onClick={() => {
                        const created = createChalan(hotel.id, ncDept, ncDate);
                        setNewChalanOpen(false);
                        setOpenChalanId(created.id);
                      }}
                      className="h-12 rounded-full text-sm font-bold text-white cursor-pointer"
                      style={{ background: "var(--blue-primary)" }}
                    >
                      {openToday ? `Add to Chalan #${openToday.chalanNo}` : "Open sheet & enter counts"}
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
