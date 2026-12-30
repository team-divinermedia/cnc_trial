"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  KeyRound,
  Lock,
  Pencil,
  Phone,
  Plus,
  QrCode,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { HotelAvatar, compressLogoFile } from "@/components/HotelAvatar";
import {
  chalanAgeDays,
  chalanTotals,
  formatINR,
  formatRate,
  formatShortDate,
  getMonthLabel,
  isChalanOver3Days,
  lineBillableMultiplier,
  REFERENCE_TODAY_ISO,
  resolveRateForMonth,
  unitLabel,
} from "@/lib/calc";
import {
  Chalan,
  EditRequest,
  GarmentItem,
  Hotel,
  RateUnit,
  ServiceTicket,
} from "@/types/laundry";

export type HotelProfileSection = "info" | "pending" | "issues" | "rates" | "chalans";

interface HotelProfilePageProps {
  hotel: Hotel;
  mode: "admin" | "hotel" | "laundry";
  garments: GarmentItem[];
  chalans: Chalan[];
  editRequests: EditRequest[];
  tickets: ServiceTicket[];
  hideMoney?: boolean;
  hideFinancials?: boolean;
  settingsOnly?: boolean;
  scrollTarget?: HotelProfileSection | null;
  onScrolled?: () => void;
  onOpenChalan: (chalanId: string) => void;
  renderChalanCard?: (chalan: Chalan) => React.ReactNode;
  onOpenOwner?: () => void;
  // Hotel-only logo & self-service team/phone management
  activeStaffId?: string;
  ownerUnlocked?: boolean;
  onRequestOwnerUnlock?: () => void;
  onUpdateLogo?: (logoUrl: string | undefined) => void;
  onUpdatePhone?: (phone: string) => void;
  onAddStaff?: (staff: { name: string; phone: string; pin: string }) => void;
  onUpdateStaff?: (staffId: string, pin: string, phone?: string) => void;
  onRemoveStaff?: (staffId: string) => void;
  onOpenAdminPins?: () => void;
  // Admin actions
  onBack?: () => void;
  onOpenQR?: () => void;
  onUpdateShortName?: (shortName: string) => void;
  onDownloadRates?: () => void;
  onOpenBulkUpload?: () => void;
  onOpenAddGarment?: () => void;
  onEditGarment?: (garment: GarmentItem, activeRate?: { unit: RateUnit; rate: number; month: string }) => void;
  onReviewEdit?: (editId: string, decision: "approved" | "rejected") => void;
  onInspectEdit?: (editId: string) => void;
  onInspectTicket?: (ticketId: string) => void;
}

const SECTION_LABEL: Record<string, string> = {
  PARTICULARS: "Room",
  "BATH LINEN": "Bath",
  "F&B LINEN": "F&B",
  "STAFF LAUNDRY": "Uniform",
};

/**
 * Single-page Complete Hotel Profile shared across Admin & Hotel views.
 * Logo upload/removal is strictly rendered only when mode === "hotel".
 */
export function HotelProfilePage({
  hotel,
  mode,
  garments,
  chalans,
  editRequests,
  tickets,
  hideMoney = false,
  hideFinancials = false,
  settingsOnly = false,
  scrollTarget,
  onScrolled,
  onOpenChalan,
  renderChalanCard,
  onOpenOwner,
  activeStaffId,
  ownerUnlocked = false,
  onRequestOwnerUnlock,
  onUpdateLogo,
  onUpdatePhone,
  onAddStaff,
  onUpdateStaff,
  onRemoveStaff,
  onOpenAdminPins,
  onBack,
  onOpenQR,
  onUpdateShortName,
  onDownloadRates,
  onOpenBulkUpload,
  onOpenAddGarment,
  onEditGarment,
  onReviewEdit,
  onInspectEdit,
  onInspectTicket,
}: HotelProfilePageProps) {
  const isAdmin = mode === "admin";
  const isLaundry = mode === "laundry";
  const isHotel = mode === "hotel";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<HotelProfileSection>(
    scrollTarget ?? (mode === "laundry" ? "chalans" : "info")
  );
  const [rateSectionFilter, setRateSectionFilter] = useState<string>("ALL");
  const [editingShortName, setEditingShortName] = useState(false);
  const [shortNameDraft, setShortNameDraft] = useState(hotel.shortName);
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState(hotel.phone ?? "");
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffPhone, setNewStaffPhone] = useState("");
  const [newStaffPin, setNewStaffPin] = useState("");
  const [staffFormError, setStaffFormError] = useState("");
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);
  const [staffEditMode, setStaffEditMode] = useState<"phone" | "pin" | null>(null);
  const [staffPhoneDraft, setStaffPhoneDraft] = useState("");
  const [staffPinDraft, setStaffPinDraft] = useState("");

  useEffect(() => {
    setShortNameDraft(hotel.shortName);
    setEditingShortName(false);
    setPhoneDraft(hotel.phone ?? "");
    setEditingPhone(false);
    setAddStaffOpen(false);
    setExpandedStaffId(null);
    setStaffEditMode(null);
    setStaffFormError("");
  }, [hotel.id, hotel.shortName, hotel.phone]);

  useEffect(() => {
    if (hideFinancials && activeTab === "rates") {
      setActiveTab("info");
    }
  }, [hideFinancials, activeTab]);

  useEffect(() => {
    if (!scrollTarget) return;
    setActiveTab(scrollTarget);
    onScrolled?.();
  }, [scrollTarget, onScrolled]);

  const handleLogoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onUpdateLogo) return;
    setLogoError(null);
    setLogoBusy(true);
    try {
      const compressed = await compressLogoFile(file, 256);
      onUpdateLogo(compressed);
    } catch {
      setLogoError("Could not read that image. Please try a PNG or JPG.");
    } finally {
      setLogoBusy(false);
    }
  };

  const hotelChalans = chalans.filter((c) => c.hotelId === hotel.id);
  const latestDate = hotelChalans.reduce((max, c) => (c.date > max ? c.date : max), "");
  const latestBc = latestDate
    ? hotelChalans.filter((c) => c.date === latestDate).reduce((s, c) => s + chalanTotals(c).bc, 0)
    : 0;

  const currentMonth = REFERENCE_TODAY_ISO.slice(0, 7);
  const hotelGarments = garments.filter((g) => g.hotelId === hotel.id);
  const mtdBilling = hotelChalans
    .filter((c) => c.date.startsWith(currentMonth))
    .reduce((sum, c) => {
      return (
        sum +
        c.lines.reduce((ls, line) => {
          const g = hotelGarments.find(
            (item) =>
              item.id === line.garmentItemId ||
              item.name.toLowerCase() === line.itemName.toLowerCase()
          );
          const rate = g ? resolveRateForMonth(g.rates, currentMonth)?.rate ?? 14.5 : 14.5;
          return ls + lineBillableMultiplier(line) * rate;
        }, 0)
      );
    }, 0);

  const ownerPhones =
    hotel.ownerPhones && hotel.ownerPhones.length > 0
      ? hotel.ownerPhones
      : hotel.phone
        ? [hotel.phone]
        : [];

  const pendingRows = hotelChalans.flatMap((c) =>
    c.lines
      .map((l) => ({
        chalanId: c.id,
        chalanNo: c.chalanNo,
        itemName: l.itemName,
        bc: Math.max(0, l.bfQty + l.soiledIssuedQty - l.freshReceivedQty - l.damageLostQty),
      }))
      .filter((x) => x.bc > 0)
  );

  const hReqs = editRequests.filter((e) => e.hotelId === hotel.id);
  const hTks = tickets.filter((t) => t.hotelId === hotel.id);
  const hOverdueChalans = hotelChalans.filter((c) => isChalanOver3Days(c));
  const hRewashChalans = hotelChalans.filter((c) => chalanTotals(c).rewash > 0);
  const activeIssuesCount =
    hReqs.filter((e) => e.status === "pending").length +
    hTks.filter((t) => t.status === "open").length +
    hOverdueChalans.length +
    hRewashChalans.length;

  const garmentSections = Array.from(new Set(hotelGarments.map((g) => g.section)));

  return (
    <div className="flex flex-col gap-3 pb-6">
      {/* Top Action Bar */}
      {!settingsOnly && (
        <div className="flex items-center justify-between gap-2">
          {(isAdmin || isLaundry) && onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="h-9 px-3.5 rounded-full text-xs font-semibold cursor-pointer"
              style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
            >
              ← Hotels
            </button>
          ) : (
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight m-0 truncate">Hotel profile</h1>
              <p className="text-xs m-0 mt-0.5 truncate" style={{ color: "var(--ink-secondary)" }}>
                Directory, pending items &amp; staff
              </p>
            </div>
          )}

          {onOpenQR && (
            <button
              type="button"
              onClick={onOpenQR}
              className="h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: "var(--mono-cta-bg)", color: "var(--mono-cta-ink)" }}
            >
              <QrCode size={14} />
              <span>QR Card</span>
            </button>
          )}
        </div>
      )}

      {/* 1. Compact Identity, Logo & Operational Summary Card */}
      <section
        className="rounded-[20px] p-3.5 flex flex-col gap-2.5"
        style={{
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-hairline)",
          boxShadow: "var(--card-float-shadow)",
        }}
      >
        <div className="flex items-start gap-3">
          <HotelAvatar
            hotel={isHotel ? { ...hotel, shortName: hotel.name } : hotel}
            size="circle"
            highlighted={isHotel}
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-bold tracking-tight m-0 leading-snug">{hotel.name}</h2>
            <p className="text-[11px] mt-1 m-0 leading-relaxed break-words" style={{ color: "var(--ink-secondary)" }}>
              {hotel.address}
            </p>
            {(isAdmin || isLaundry) && hotel.phone && (
              <a
                href={`tel:${hotel.phone.replace(/\s+/g, "")}`}
                className="mt-2 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-semibold tnum whitespace-nowrap no-underline"
                style={{
                  background: "var(--bg-subtle)",
                  color: "var(--ink-primary)",
                  border: "1px solid var(--border-hairline)",
                }}
              >
                <Phone size={11} style={{ color: "var(--blue-text)" }} />
                <span>{hotel.phone}</span>
              </a>
            )}
          </div>
        </div>

        {/* Hotel-only Logo Upload & QR Controls */}
        {mode === "hotel" && (onUpdateLogo || onOpenQR) && (
          <div
            className="pt-3 flex flex-wrap items-center justify-between gap-2"
            style={{ borderTop: "1px solid var(--border-hairline)" }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLogoSelected}
            />
            {onUpdateLogo && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={logoBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                >
                  <Camera size={13} />
                  <span>{logoBusy ? "Saving..." : hotel.logoUrl ? "Change logo" : "Upload logo"}</span>
                </button>
                {hotel.logoUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateLogo(undefined)}
                    className="h-9 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ background: "rgba(220,38,38,0.08)", color: "var(--edit-red)" }}
                    aria-label="Remove logo"
                  >
                    <Trash2 size={12} />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            )}
            {onOpenQR && (
              <button
                type="button"
                onClick={onOpenQR}
                className="h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                style={{ background: "var(--mono-cta-bg)", color: "var(--mono-cta-ink)" }}
              >
                <QrCode size={14} />
                <span>QR Card</span>
              </button>
            )}
            {logoError && (
              <div className="w-full text-[11px] font-semibold" style={{ color: "var(--edit-red)" }}>
                {logoError}
              </div>
            )}
          </div>
        )}

        {/* Latest B/C + Billing (or Department Count when financials hidden) */}
        {!settingsOnly && (
          <div
            className="grid grid-cols-2 pt-2.5 tnum gap-3"
            style={{ borderTop: "1px solid var(--border-hairline)" }}
          >
            <div>
              <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                {latestDate ? `Latest B/C · ${formatShortDate(latestDate).slice(0, 6)}` : "Latest B/C"}
              </div>
              <div
                className="text-lg font-bold leading-tight"
                style={{ color: latestBc > 0 ? "var(--blue-text)" : "var(--status-green)" }}
              >
                {latestBc} pcs
              </div>
            </div>
            {isLaundry ? (
              <div className="text-right">
                <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                  Open chalans
                </div>
                <div className="text-lg font-bold leading-tight">
                  {hotelChalans.filter((c) => c.washStatus !== "done" || chalanTotals(c).bc > 0).length}
                </div>
              </div>
            ) : hideFinancials ? (
              <div className="text-right">
                <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                  Active departments
                </div>
                <div className="text-lg font-bold leading-tight">
                  {hotel.departments.length}
                </div>
              </div>
            ) : (
              <div className="text-right">
                <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                  Est. billing ({getMonthLabel(currentMonth).slice(0, 3)} MTD)
                </div>
                <div className="text-lg font-bold leading-tight">
                  {hideMoney ? "₹ ••••" : formatINR(mtdBilling, 0)}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Segmented Profile Tab Bar */}
      {!settingsOnly && (
        <div
          className="flex items-center justify-between p-1 rounded-full gap-1 overflow-x-auto no-scrollbar"
          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
        >
          {(isLaundry
            ? [
                { id: "chalans" as const, label: `Chalans (${hotelChalans.length})` },
                { id: "pending" as const, label: pendingRows.length > 0 ? `Pending (${pendingRows.length})` : "Pending" },
                { id: "issues" as const, label: activeIssuesCount > 0 ? `Issues (${activeIssuesCount})` : "Issues" },
                { id: "info" as const, label: "Info" },
              ]
            : [
                { id: "info" as const, label: "Info" },
                { id: "pending" as const, label: pendingRows.length > 0 ? `Pending (${pendingRows.length})` : "Pending" },
                { id: "issues" as const, label: activeIssuesCount > 0 ? `Issues (${activeIssuesCount})` : "Issues" },
                ...(!hideFinancials ? [{ id: "rates" as const, label: `Rates (${hotelGarments.length})` }] : []),
              ]
          ).map((chip) => {
            const isActive = activeTab === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveTab(chip.id)}
                className="h-8 px-2.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                style={{
                  background: isActive ? "var(--mono-cta-bg)" : "transparent",
                  color: isActive ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                }}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 1: UNIFIED INFO CARD (Login ID + Owner Numbers + Authorized Staff) */}
      {(settingsOnly || activeTab === "info") && (
        <section
          className="p-4 rounded-[22px] flex flex-col gap-3.5 text-xs"
          style={{
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-hairline)",
            boxShadow: "var(--card-float-shadow)",
          }}
        >
          {/* Hotel Login ID (Admin & Hotel only) */}
          {!isLaundry && (
            <div className="min-w-0">
              <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                Hotel login ID
              </div>
              <div className="text-sm font-bold font-mono mt-0.5 truncate">{hotel.code}</div>
            </div>
          )}

          {/* Admin-only Editable Short Name */}
          {isAdmin && (
            <div className="pt-3 flex flex-col gap-2" style={{ borderTop: "1px solid var(--border-hairline)" }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                  Short name (admin only)
                </span>
                {!editingShortName && onUpdateShortName && (
                  <button
                    type="button"
                    onClick={() => {
                      setShortNameDraft(hotel.shortName);
                      setEditingShortName(true);
                    }}
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                  >
                    <Pencil size={11} />
                    <span>Edit</span>
                  </button>
                )}
              </div>
              {editingShortName && onUpdateShortName ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={shortNameDraft}
                    onChange={(e) => setShortNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && shortNameDraft.trim()) {
                        onUpdateShortName(shortNameDraft.trim());
                        setEditingShortName(false);
                      } else if (e.key === "Escape") {
                        setShortNameDraft(hotel.shortName);
                        setEditingShortName(false);
                      }
                    }}
                    placeholder="e.g., Gift City"
                    className="flex-1 min-w-0 h-9 px-3 rounded-xl text-xs font-bold outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
                    autoFocus
                  />
                  <button
                    type="button"
                    disabled={!shortNameDraft.trim()}
                    onClick={() => {
                      const trimmed = shortNameDraft.trim();
                      if (!trimmed) return;
                      onUpdateShortName(trimmed);
                      setEditingShortName(false);
                    }}
                    className="h-9 px-3 rounded-full text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                    style={{ background: "var(--blue-primary)" }}
                  >
                    <Check size={12} />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShortNameDraft(hotel.shortName);
                      setEditingShortName(false);
                    }}
                    className="h-9 w-9 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    aria-label="Cancel short name edit"
                  >
                    <X size={13} />
                  </button>
                </div>
              ) : (
                <div className="text-sm font-bold">{hotel.shortName}</div>
              )}
            </div>
          )}

          {/* Primary Contact Phone (Hotel self-service) */}
          {isHotel && onUpdatePhone && (
            <div className="pt-3 flex flex-col gap-2" style={{ borderTop: "1px solid var(--border-hairline)" }}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                    Primary hotel phone
                  </div>
                  <div className="text-sm font-bold tnum mt-0.5">
                    {hotel.phone || "Not set"}
                  </div>
                </div>
                {!editingPhone && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!ownerUnlocked) {
                        onRequestOwnerUnlock?.();
                        return;
                      }
                      setPhoneDraft(hotel.phone ?? "");
                      setEditingPhone(true);
                    }}
                    className="h-8 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    {!ownerUnlocked && <Lock size={11} style={{ color: "var(--ink-muted)" }} />}
                    <span>Change</span>
                  </button>
                )}
              </div>
              {editingPhone && ownerUnlocked && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="tel"
                    value={phoneDraft}
                    onChange={(e) => setPhoneDraft(e.target.value)}
                    placeholder="+91 98250 11242"
                    className="flex-1 min-w-0 h-9 px-3 rounded-xl text-xs font-semibold tnum outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const cleaned = phoneDraft.trim();
                      if (cleaned.replace(/\D/g, "").length < 10) return;
                      onUpdatePhone(cleaned);
                      setEditingPhone(false);
                    }}
                    className="h-9 px-3.5 rounded-full text-[11px] font-bold text-white cursor-pointer shrink-0"
                    style={{ background: "var(--blue-primary)" }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingPhone(false)}
                    className="h-9 px-3 rounded-full text-[11px] font-semibold cursor-pointer shrink-0"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Owner Login Numbers (Admin & Hotel only) */}
          {!isLaundry && (
          <div className="pt-3 flex flex-col gap-2" style={{ borderTop: "1px solid var(--border-hairline)" }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold whitespace-nowrap" style={{ color: "var(--ink-secondary)" }}>
                Owner login numbers ({ownerPhones.length})
              </span>
              {isAdmin && onOpenAdminPins ? (
                <button
                  type="button"
                  onClick={onOpenAdminPins}
                  className="text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{ color: "var(--blue-text)" }}
                >
                  <span>Edit PINs &amp; numbers →</span>
                </button>
              ) : (
                <span className="text-[10.5px] font-medium whitespace-nowrap shrink-0" style={{ color: "var(--ink-muted)" }}>
                  {isAdmin ? "Account & access" : "Managed by CNC"}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ownerPhones.map((ph) => (
                <span
                  key={ph}
                  className="h-7 px-2.5 rounded-full text-[11px] font-semibold tnum inline-flex items-center"
                  style={{
                    background: "var(--bg-subtle)",
                    color: "var(--ink-primary)",
                    border: "1px solid var(--border-hairline)",
                  }}
                >
                  {ph}
                </span>
              ))}
            </div>
          </div>
          )}

          {/* Authorized Staff Directory */}
          <div
            className={`${isLaundry ? "" : "pt-3"} flex flex-col gap-2.5`}
            style={isLaundry ? undefined : { borderTop: "1px solid var(--border-hairline)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                {isLaundry ? `Hotel contacts (${hotel.staffList.length})` : `Authorized staff (${hotel.staffList.length})`}
              </span>
              {isHotel && onAddStaff ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!ownerUnlocked) {
                      onRequestOwnerUnlock?.();
                      return;
                    }
                    setAddStaffOpen((v) => !v);
                    setStaffFormError("");
                  }}
                  className="h-8 px-3 rounded-full text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{ background: "var(--blue-primary)" }}
                >
                  {!ownerUnlocked ? (
                    <Lock size={11} />
                  ) : addStaffOpen ? (
                    <X size={12} />
                  ) : (
                    <Plus size={12} />
                  )}
                  <span>{addStaffOpen && ownerUnlocked ? "Close" : "Add staff"}</span>
                </button>
              ) : isAdmin && onOpenAdminPins ? (
                <button
                  type="button"
                  onClick={onOpenAdminPins}
                  className="text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{ color: "var(--blue-text)" }}
                >
                  <span>Reset PINs →</span>
                </button>
              ) : isHotel && onOpenOwner ? (
                <button
                  type="button"
                  onClick={onOpenOwner}
                  className="text-[11px] font-semibold cursor-pointer"
                  style={{ color: "var(--blue-text)" }}
                >
                  Owner portal →
                </button>
              ) : null}
            </div>

            {isHotel && addStaffOpen && ownerUnlocked && onAddStaff && (
              <div
                className="p-3 rounded-2xl flex flex-col gap-2"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
              >
                <input
                  type="text"
                  placeholder="Staff full name"
                  value={newStaffName}
                  onChange={(e) => {
                    setNewStaffName(e.target.value);
                    setStaffFormError("");
                  }}
                  className="w-full h-10 px-3 rounded-xl text-xs font-medium outline-none"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="tel"
                    placeholder="10-digit phone"
                    value={newStaffPhone}
                    onChange={(e) => {
                      setNewStaffPhone(e.target.value);
                      setStaffFormError("");
                    }}
                    className="w-full min-w-0 h-10 px-3 rounded-xl text-xs font-semibold tnum outline-none"
                    style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="4-digit PIN"
                    value={newStaffPin}
                    onChange={(e) => {
                      setNewStaffPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                      setStaffFormError("");
                    }}
                    className="w-full min-w-0 h-10 px-3 rounded-xl text-xs font-bold tnum outline-none"
                    style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>
                {staffFormError && (
                  <div className="text-[11px] font-semibold" style={{ color: "var(--edit-red)" }}>
                    {staffFormError}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const name = newStaffName.trim();
                    const digits = newStaffPhone.replace(/\D/g, "");
                    const cleanPhone = digits.length > 10 ? digits.slice(-10) : digits;
                    if (name.length < 2) {
                      setStaffFormError("Enter staff member's full name.");
                      return;
                    }
                    if (cleanPhone.length !== 10) {
                      setStaffFormError("Enter a valid 10-digit phone number.");
                      return;
                    }
                    if (!/^\d{4}$/.test(newStaffPin)) {
                      setStaffFormError("Set an initial 4-digit PIN.");
                      return;
                    }
                    if (hotel.staffList.some((st) => st.phone.replace(/\D/g, "").slice(-10) === cleanPhone)) {
                      setStaffFormError("This phone number is already registered.");
                      return;
                    }
                    onAddStaff({ name, phone: cleanPhone, pin: newStaffPin });
                    setNewStaffName("");
                    setNewStaffPhone("");
                    setNewStaffPin("");
                    setAddStaffOpen(false);
                  }}
                  className="h-10 rounded-full text-xs font-bold text-white cursor-pointer"
                  style={{ background: "var(--blue-primary)" }}
                >
                  Add staff member
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2">
              {hotel.staffList.map((s) => {
                const isCurrent = isHotel && s.id === activeStaffId;
                const canManage = isHotel && Boolean(onUpdateStaff);
                const isExpanded = canManage && ownerUnlocked && expandedStaffId === s.id;
                return (
                  <div
                    key={s.id}
                    className="p-3 rounded-2xl flex flex-col gap-2.5 text-xs"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[13px] leading-snug">{s.name}</span>
                          {isCurrent && (
                            <span
                              className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                              style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                            >
                              Signed in
                            </span>
                          )}
                        </div>
                        {!isLaundry && (
                          <div className="tnum font-medium mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                            {s.phone}
                          </div>
                        )}
                      </div>

                      {isLaundry && (
                        <a
                          href={`tel:${s.phone.replace(/\s+/g, "")}`}
                          className="h-8 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 no-underline tnum shrink-0"
                          style={{
                            background: "var(--bg-elevated)",
                            color: "var(--ink-primary)",
                            border: "1px solid var(--border-hairline)",
                          }}
                        >
                          <Phone size={11} style={{ color: "var(--blue-text)" }} />
                          <span>{s.phone}</span>
                        </a>
                      )}

                      {canManage && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!ownerUnlocked) {
                              onRequestOwnerUnlock?.();
                              return;
                            }
                            if (expandedStaffId === s.id) {
                              setExpandedStaffId(null);
                              setStaffEditMode(null);
                            } else {
                              setExpandedStaffId(s.id);
                              setStaffEditMode(null);
                              setStaffPhoneDraft(s.phone);
                              setStaffPinDraft("");
                            }
                          }}
                          className="h-8 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          style={{
                            background: isExpanded ? "var(--mono-cta-bg)" : "var(--bg-elevated)",
                            color: isExpanded ? "var(--mono-cta-ink)" : "var(--ink-primary)",
                            border: isExpanded ? "none" : "1px solid var(--border-hairline)",
                          }}
                        >
                          {!ownerUnlocked ? (
                            <Lock size={10} style={{ color: "var(--ink-muted)" }} />
                          ) : (
                            <ChevronDown
                              size={12}
                              className={isExpanded ? "rotate-180 transition-transform" : "transition-transform"}
                            />
                          )}
                          <span>Manage</span>
                        </button>
                      )}
                    </div>

                    {isExpanded && (
                      <div
                        className="pt-2.5 flex flex-col gap-2"
                        style={{ borderTop: "1px solid var(--border-hairline)" }}
                      >
                        {staffEditMode === null && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setStaffEditMode("phone");
                                setStaffPhoneDraft(s.phone);
                              }}
                              className="flex-1 h-9 px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                              style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                            >
                              <Phone size={12} />
                              <span>Phone</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setStaffEditMode("pin");
                                setStaffPinDraft("");
                              }}
                              className="flex-1 h-9 px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                              style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                            >
                              <KeyRound size={12} />
                              <span>Reset PIN</span>
                            </button>
                            {!isCurrent && hotel.staffList.length > 1 && onRemoveStaff && (
                              <button
                                type="button"
                                aria-label={`Remove ${s.name}`}
                                onClick={() => {
                                  onRemoveStaff(s.id);
                                  setExpandedStaffId(null);
                                }}
                                className="w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
                                style={{ background: "rgba(220,38,38,0.10)", color: "var(--edit-red)" }}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        )}

                        {staffEditMode === "phone" && onUpdateStaff && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="tel"
                              value={staffPhoneDraft}
                              onChange={(e) => setStaffPhoneDraft(e.target.value)}
                              placeholder="10-digit phone"
                              className="flex-1 min-w-0 h-9 px-3 rounded-xl text-xs font-semibold tnum outline-none"
                              style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-strong)" }}
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (staffPhoneDraft.replace(/\D/g, "").length < 10) return;
                                onUpdateStaff(s.id, s.pin, staffPhoneDraft.trim());
                                setStaffEditMode(null);
                              }}
                              className="h-9 px-3.5 rounded-full text-[11px] font-bold text-white cursor-pointer shrink-0"
                              style={{ background: "var(--blue-primary)" }}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setStaffEditMode(null)}
                              className="h-9 px-3 rounded-full text-[11px] font-semibold cursor-pointer shrink-0"
                              style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                            >
                              Cancel
                            </button>
                          </div>
                        )}

                        {staffEditMode === "pin" && onUpdateStaff && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              value={staffPinDraft}
                              onChange={(e) => setStaffPinDraft(e.target.value.replace(/\D/g, "").slice(0, 4))}
                              placeholder="New 4-digit PIN"
                              className="flex-1 min-w-0 h-9 px-3 rounded-xl text-xs font-bold tnum outline-none"
                              style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-strong)" }}
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={!/^\d{4}$/.test(staffPinDraft)}
                              onClick={() => {
                                onUpdateStaff(s.id, staffPinDraft);
                                setStaffEditMode(null);
                                setStaffPinDraft("");
                              }}
                              className="h-9 px-3.5 rounded-full text-[11px] font-bold text-white cursor-pointer shrink-0 disabled:opacity-45"
                              style={{ background: "var(--blue-primary)" }}
                            >
                              Save PIN
                            </button>
                            <button
                              type="button"
                              onClick={() => setStaffEditMode(null)}
                              className="h-9 px-3 rounded-full text-[11px] font-semibold cursor-pointer shrink-0"
                              style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* LAUNDRY CHALANS TAB */}
      {!settingsOnly && activeTab === "chalans" && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-sm font-bold m-0">Hotel chalans</h3>
            <span className="text-[11px] font-semibold tnum" style={{ color: "var(--ink-secondary)" }}>
              {hotelChalans.length} {hotelChalans.length === 1 ? "chalan" : "chalans"}
            </span>
          </div>
          {hotelChalans.length === 0 ? (
            <div
              className="p-5 rounded-2xl text-center text-xs"
              style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
            >
              No chalans yet for {hotel.shortName}.
            </div>
          ) : renderChalanCard ? (
            <div className="flex flex-col gap-2.5">
              {[...hotelChalans]
                .sort((a, b) => chalanTotals(b).bc - chalanTotals(a).bc || b.date.localeCompare(a.date))
                .map((c) => renderChalanCard(c))}
            </div>
          ) : null}
        </section>
      )}

      {/* TAB 2: PENDING GARMENTS (B/C) */}
      {!settingsOnly && activeTab === "pending" && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-sm font-bold m-0">Pending garments (B/C)</h3>
            <span className="text-[11px] font-semibold tnum" style={{ color: "var(--ink-secondary)" }}>
              {pendingRows.reduce((s, r) => s + r.bc, 0)} pcs
            </span>
          </div>

          {pendingRows.length === 0 ? (
            <div
              className="p-5 rounded-2xl text-center text-xs"
              style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
            >
              All garments returned — 0 pending.
            </div>
          ) : (
            pendingRows.map((row, i) => (
              <button
                key={`${row.chalanId}-${i}`}
                type="button"
                onClick={() => onOpenChalan(row.chalanId)}
                className="p-3.5 rounded-2xl flex items-center justify-between text-sm text-left cursor-pointer"
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  boxShadow: "var(--card-float-shadow)",
                }}
              >
                <span className="truncate">
                  <strong>{row.itemName}</strong>{" "}
                  <span className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                    #{row.chalanNo}
                  </span>
                </span>
                <span className="font-bold tnum shrink-0" style={{ color: "var(--blue-text)" }}>
                  {row.bc} pcs
                </span>
              </button>
            ))
          )}
        </section>
      )}

      {/* TAB 3: OPEN & RECENT ISSUES */}
      {!settingsOnly && activeTab === "issues" && (
        <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-sm font-bold m-0">Issues &amp; tickets</h3>
          <span className="text-[11px] font-semibold tnum" style={{ color: "var(--ink-secondary)" }}>
            {activeIssuesCount} open
          </span>
        </div>

        {hReqs.length === 0 && hTks.length === 0 && hOverdueChalans.length === 0 && hRewashChalans.length === 0 ? (
          <div
            className="p-4 rounded-2xl text-center text-xs"
            style={{ background: "var(--bg-elevated)", color: "var(--ink-secondary)", border: "1px solid var(--border-hairline)" }}
          >
            No issues for {isAdmin ? hotel.shortName : hotel.name}.
          </div>
        ) : (
          <>
            {hOverdueChalans.map((c) => (
              <button
                key={`late-${c.id}`}
                type="button"
                onClick={() => onOpenChalan(c.id)}
                className="p-3.5 rounded-2xl flex items-center justify-between gap-2.5 text-left cursor-pointer active:scale-[0.99]"
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  boxShadow: "var(--card-float-shadow)",
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">Overdue &gt;3 days · #{c.chalanNo}</span>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 tnum"
                      style={{ background: "rgba(217,119,6,0.14)", color: "var(--status-amber)" }}
                    >
                      {chalanAgeDays(c.date)}d old
                    </span>
                  </div>
                  <div className="text-xs mt-1 truncate" style={{ color: "var(--ink-secondary)" }}>
                    {chalanTotals(c).bc} pcs pending return · Tap to inspect chalan
                  </div>
                </div>
                <ChevronRight size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
              </button>
            ))}

            {hRewashChalans.map((c) => (
              <button
                key={`rw-${c.id}`}
                type="button"
                onClick={() => onOpenChalan(c.id)}
                className="p-3.5 rounded-2xl flex items-center justify-between gap-2.5 text-left cursor-pointer active:scale-[0.99]"
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  boxShadow: "var(--card-float-shadow)",
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">Re-wash open · #{c.chalanNo}</span>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 tnum"
                      style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                    >
                      {chalanTotals(c).rewash} pcs
                    </span>
                  </div>
                  <div className="text-xs mt-1 truncate" style={{ color: "var(--ink-secondary)" }}>
                    Hold chalan open until re-wash pieces return
                  </div>
                </div>
                <ChevronRight size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
              </button>
            ))}

            {hReqs.map((er) => {
              const delta = er.requestedQty - er.previousQty;
              const deltaText = `${er.previousQty} → ${er.requestedQty} (${delta >= 0 ? "+" : ""}${delta})`;
              return (
                <div
                  key={er.id}
                  className="p-3.5 rounded-2xl flex flex-col gap-2.5"
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-hairline)",
                    boxShadow: "var(--card-float-shadow)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onInspectEdit?.(er.id)}
                    className={`w-full text-left flex items-center justify-between gap-2.5 ${onInspectEdit ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold truncate">{er.itemName}</span>
                        {er.status === "pending" ? (
                          <span
                            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 tnum"
                            style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                          >
                            {deltaText}
                          </span>
                        ) : (
                          <span
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full capitalize shrink-0"
                            style={{
                              background: er.status === "approved" ? "rgba(22,163,74,0.12)" : "rgba(220,38,38,0.10)",
                              color: er.status === "approved" ? "var(--status-green)" : "var(--edit-red)",
                            }}
                          >
                            {er.status}
                          </span>
                        )}
                      </div>
                      <div className="text-xs mt-1 truncate" style={{ color: "var(--ink-secondary)" }}>
                        #{er.chalanNo} · {er.requestedBy.replace(/\s*\(.*?\)/, "")}
                      </div>
                    </div>
                    {isAdmin && <ChevronRight size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />}
                  </button>

                  {(isAdmin || isLaundry) && er.status === "pending" && onReviewEdit && (
                    <div className="flex items-center justify-end gap-2 pt-2" style={{ borderTop: "1px solid var(--border-hairline)" }}>
                      <button
                        type="button"
                        onClick={() => onReviewEdit(er.id, "rejected")}
                        className="h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer"
                        style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => onReviewEdit(er.id, "approved")}
                        className="h-8 px-4 rounded-full text-xs font-bold text-white cursor-pointer"
                        style={{ background: "var(--blue-primary)" }}
                      >
                        Approve
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {hTks.map((tk) => (
              <button
                key={tk.id}
                type="button"
                onClick={() => onInspectTicket?.(tk.id)}
                className={`p-3.5 rounded-2xl flex items-center justify-between gap-2.5 text-left ${onInspectTicket ? "cursor-pointer active:scale-[0.99]" : "cursor-default"}`}
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  boxShadow: "var(--card-float-shadow)",
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">{tk.title}</span>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                      style={{
                        background: tk.status === "open" ? "rgba(217,119,6,0.12)" : "rgba(22,163,74,0.12)",
                        color: tk.status === "open" ? "var(--status-amber)" : "var(--status-green)",
                      }}
                    >
                      {tk.status === "open" ? "Open" : "Resolved"}
                    </span>
                  </div>
                  <div className="text-xs mt-1 truncate" style={{ color: "var(--ink-secondary)" }}>
                    {tk.category} · {tk.raisedByName.replace(/\s*\(.*?\)/, "")}
                  </div>
                </div>
                {isAdmin && <ChevronRight size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />}
              </button>
            ))}
          </>
        )}
        </section>
      )}

      {/* TAB 4: RATE CARD */}
      {activeTab === "rates" && (
        <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h3 className="text-sm font-bold m-0">Rate card ({hotelGarments.length} items)</h3>
          {!isAdmin && (
            <span className="text-[10px] font-medium" style={{ color: "var(--ink-muted)" }}>
              Read-only
            </span>
          )}
        </div>

        {isAdmin && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {onDownloadRates && (
                <button
                  type="button"
                  onClick={onDownloadRates}
                  className="h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                >
                  <Download size={12} />
                  <span>Download</span>
                </button>
              )}
              {onOpenBulkUpload && (
                <button
                  type="button"
                  onClick={onOpenBulkUpload}
                  className="h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                >
                  <Upload size={12} />
                  <span>Upload</span>
                </button>
              )}
            </div>

            {onOpenAddGarment && (
              <button
                type="button"
                onClick={onOpenAddGarment}
                className="h-8 px-3.5 rounded-full text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer shrink-0 active:scale-[0.98]"
                style={{ background: "var(--blue-primary)" }}
              >
                <Plus size={13} strokeWidth={2.2} />
                <span>Add item</span>
              </button>
            )}
          </div>
        )}

        {garmentSections.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setRateSectionFilter("ALL")}
              className="h-8 px-3 rounded-full text-xs font-semibold shrink-0 cursor-pointer"
              style={{
                background: rateSectionFilter === "ALL" ? "var(--mono-cta-bg)" : "var(--bg-elevated)",
                color: rateSectionFilter === "ALL" ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                border: "1px solid var(--border-hairline)",
              }}
            >
              All ({hotelGarments.length})
            </button>
            {garmentSections.map((sec) => (
              <button
                type="button"
                key={sec}
                onClick={() => setRateSectionFilter(sec)}
                className="h-8 px-3 rounded-full text-xs font-semibold shrink-0 cursor-pointer"
                style={{
                  background: rateSectionFilter === sec ? "var(--mono-cta-bg)" : "var(--bg-elevated)",
                  color: rateSectionFilter === sec ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                  border: "1px solid var(--border-hairline)",
                }}
              >
                {SECTION_LABEL[sec] ?? sec}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {hotelGarments
            .filter((g) => rateSectionFilter === "ALL" || g.section === rateSectionFilter)
            .map((g) => {
              const activeRate = resolveRateForMonth(g.rates, "2026-12");
              const latestRate = [...g.rates].sort((a, b) =>
                b.effectiveFromMonth.localeCompare(a.effectiveFromMonth)
              )[0];
              const hasScheduledFuture =
                latestRate &&
                activeRate &&
                latestRate.effectiveFromMonth > "2026-12" &&
                latestRate.effectiveFromMonth !== activeRate.effectiveFromMonth;

              const rowContent = (
                <>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{g.name}</div>
                    <div className="text-[11px] truncate" style={{ color: "var(--ink-secondary)" }}>
                      {unitLabel(activeRate?.unit ?? "piece")} · From {activeRate?.effectiveFromMonth}
                      {hasScheduledFuture && (
                        <span style={{ color: "var(--blue-text)" }}>
                          {" "}· Next ({latestRate.effectiveFromMonth}): ₹{formatRate(latestRate.rate)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-bold tnum">
                      {hideMoney && isAdmin ? "₹ ••••" : `₹${formatRate(activeRate?.rate ?? 0)}`}
                    </span>
                    {isAdmin && <ChevronRight size={15} style={{ color: "var(--ink-muted)" }} />}
                  </div>
                </>
              );

              if (isAdmin && onEditGarment) {
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onEditGarment(g, {
                        unit: (latestRate ?? activeRate)?.unit ?? "piece",
                        rate: (latestRate ?? activeRate)?.rate ?? 0,
                        month: "2026-12",
                      })
                    }
                    className="p-3 rounded-2xl flex items-center justify-between gap-3 text-left cursor-pointer active:scale-[0.99]"
                    style={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-hairline)",
                      boxShadow: "var(--card-float-shadow)",
                    }}
                  >
                    {rowContent}
                  </button>
                );
              }

              return (
                <div
                  key={g.id}
                  className="p-3 rounded-2xl flex items-center justify-between gap-3 text-left"
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-hairline)",
                    boxShadow: "var(--card-float-shadow)",
                  }}
                >
                  {rowContent}
                </div>
              );
            })}
        </div>
        </section>
      )}
    </div>
  );
}
