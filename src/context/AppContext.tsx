"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  AppNotification,
  Chalan,
  ChalanLine,
  ChalanSignature,
  EditRequest,
  ExpenseItem,
  GarmentItem,
  Hotel,
  HotelStaffMember,
  LaundryStaffProfile,
  LineIssueAction,
  OfflineSyncItem,
  RateUnit,
  ServiceTicket,
  SignStage,
  ThemeMode,
  UserRole,
  WashStatus,
} from "@/types/laundry";
import {
  INITIAL_CHALANS,
  INITIAL_EDIT_REQUESTS,
  INITIAL_EXPENSES,
  INITIAL_GARMENTS,
  INITIAL_HOTELS,
  INITIAL_LAUNDRY_STAFF,
  INITIAL_NOTIFICATIONS,
  INITIAL_TICKETS,
} from "@/data/seed";
import { canCloseChalan } from "@/lib/calc";

interface AppState {
  role: UserRole | null;
  activeHotelId: string; // when logged in as Hotel
  activeHotelStaffId: string; // specific staff member picked during Hotel QR/PIN sign-in
  activeStaffId: string; // when logged in as Laundry Staff
  qrLockedHotelId?: string | null;
  adminPhone: string;
  adminLoginCode: string;
  laundryLoginCode: string;
  adminPin: string;
  adminPassword: string;
  hotelOwnerUnlocked: boolean;
  theme: ThemeMode;
  hideMoney: boolean;
  isOnline: boolean;
  syncQueue: OfflineSyncItem[];
  hotels: Hotel[];
  garments: GarmentItem[];
  chalans: Chalan[];
  editRequests: EditRequest[];
  tickets: ServiceTicket[];
  laundryStaff: LaundryStaffProfile[];
  expenses: ExpenseItem[];
  notifications: AppNotification[];
}

interface AppContextValue extends AppState {
  loginAs: (
    role: UserRole,
    hotelId?: string,
    staffId?: string,
    hotelStaffId?: string,
    ownerUnlocked?: boolean
  ) => void;
  logout: () => void;
  setTheme: (mode: ThemeMode) => void;
  toggleHideMoney: () => void;
  unlockHotelOwner: (pin: string) => boolean;
  lockHotelOwner: () => void;
  toggleOnline: () => void;
  syncNow: () => void;
  setHotelStaffPin: (hotelId: string, staffId: string, pin: string, phone?: string) => void;
  updateHotelOwnerPin: (hotelId: string, pin: string) => void;
  updateHotelOwnerPhones: (hotelId: string, phones: string[]) => void;
  updateHotelPhone: (hotelId: string, phone: string) => void;
  updateHotelLogo: (hotelId: string, logoUrl: string | undefined) => void;
  updateHotelShortName: (hotelId: string, shortName: string) => void;
  addHotelStaff: (hotelId: string, staff: Omit<HotelStaffMember, "id">) => HotelStaffMember;
  removeHotelStaff: (hotelId: string, staffId: string) => void;
  updateAccountSettings: (payload: {
    phone?: string;
    pin?: string;
    password?: string;
    adminLoginCode?: string;
    laundryLoginCode?: string;
  }) => void;
  updateChalanLineQty: (
    chalanId: string,
    lineId: string,
    field: "soiled" | "fresh",
    newQty: number,
    extra?: { widthFt?: number; heightFt?: number; weightKg?: number; remarks?: string }
  ) => void;
  addCustomLineToChalan: (
    chalanId: string,
    payload: {
      itemName: string;
      section: string;
      unit: RateUnit;
      qty: number;
      widthFt?: number;
      heightFt?: number;
      weightKg?: number;
      remarks?: string;
    }
  ) => void;
  submitEditRequest: (req: Omit<EditRequest, "id" | "requestedAt" | "status">) => void;
  reviewEditRequest: (requestId: string, decision: "approved" | "rejected", reviewerName: string) => void;
  signChalanStage: (chalanId: string, signature: ChalanSignature) => { ok: boolean; error?: string };
  updateWashStatus: (chalanId: string, status: WashStatus) => { ok: boolean; error?: string };
  recordLineIssue: (
    chalanId: string,
    lineId: string,
    action: LineIssueAction,
    qty: number,
    remarks: string,
    sourceRef?: string
  ) => void;
  createChalan: (hotelId: string, department: string, date: string) => Chalan;
  addHotel: (hotel: Omit<Hotel, "id">) => void;
  deleteHotel: (hotelId: string) => void;
  updateGarmentRate: (
    garmentId: string,
    unit: RateUnit,
    rate: number,
    effectiveFromMonth: string
  ) => void;
  bulkApplyGarmentRates: (
    hotelId: string,
    effectiveFromMonth: string,
    rows: { itemName: string; section: string; unit: RateUnit; rate: number }[]
  ) => { updated: number; created: number; removed: number };
  addGarmentItem: (item: Omit<GarmentItem, "id">) => void;
  addTicket: (ticket: Omit<ServiceTicket, "id" | "createdAt" | "status">) => void;
  toggleTicketStatus: (ticketId: string) => void;
  addLaundryStaff: (staff: Omit<LaundryStaffProfile, "id">) => LaundryStaffProfile;
  updateLaundryStaffPin: (staffId: string, pin: string, phone?: string) => void;
  addExpense: (expense: Omit<ExpenseItem, "id">) => void;
  toggleExpensePaid: (expenseId: string) => void;
  deleteExpense: (expenseId: string) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  resetDemoData: () => void;
}

const STORAGE_KEY = "cnc_laundry_v3_state_v6";

function pushNotification(
  prev: AppState,
  item: Omit<AppNotification, "id" | "createdAt" | "readBy">
): AppNotification[] {
  const actorRole = prev.role;
  const entry: AppNotification = {
    ...item,
    id: `nf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: "Just now",
    readBy: actorRole ? [actorRole] : [],
  };
  return [entry, ...prev.notifications].slice(0, 60);
}

function deriveHotelChalanPrefix(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/^(the|hotel|by|of|and)$/i.test(w));
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  if (words.length === 1 && words[0].length >= 2) return words[0].slice(0, 2).toUpperCase();
  return "HT";
}

const defaultState: AppState = {
  role: null,
  activeHotelId: "hillock",
  activeHotelStaffId: "hs-1",
  activeStaffId: "ls-1",
  adminPhone: "+91 98250 00001",
  adminLoginCode: "cnc_admin",
  laundryLoginCode: "cnc_plant",
  adminPin: "1234",
  adminPassword: "cnc@2026",
  hotelOwnerUnlocked: false,
  theme: "light",
  hideMoney: false,
  isOnline: true,
  syncQueue: [
    {
      id: "sq-1",
      action: "Chalan #HL-242 synced",
      detail: "The Hillock Ahmedabad · All Categories",
      createdAt: "2 mins ago",
      status: "synced",
    },
  ],
  hotels: INITIAL_HOTELS,
  garments: INITIAL_GARMENTS,
  chalans: INITIAL_CHALANS,
  editRequests: INITIAL_EDIT_REQUESTS,
  tickets: INITIAL_TICKETS,
  laundryStaff: INITIAL_LAUNDRY_STAFF,
  expenses: INITIAL_EXPENSES,
  notifications: INITIAL_NOTIFICATIONS,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(defaultState);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qRole = params.get("role") as UserRole | null;
      const qTheme = params.get("theme") as ThemeMode | null;
      const qHotel = params.get("hotel");
      const qQr = params.get("qr");
      const qPortal = params.get("portal");
      if (qPortal === "admin") {
        const saved = localStorage.getItem(STORAGE_KEY);
        const parsed = saved ? (JSON.parse(saved) as Partial<AppState>) : {};
        setState((prev) => {
          const base = { ...prev, ...parsed };
          return {
            ...base,
            role: base.role === "admin" ? "admin" : null,
            qrLockedHotelId: null,
          };
        });
      } else if (qQr === "1" && qHotel) {
        const saved = localStorage.getItem(STORAGE_KEY);
        const parsed = saved ? (JSON.parse(saved) as Partial<AppState>) : {};
        setState((prev) => {
          const base = { ...prev, ...parsed };
          const matchedHotel =
            base.hotels.find((h) => h.id === qHotel || h.code === qHotel) ?? base.hotels[0];
          return {
            ...base,
            role: null,
            theme: qTheme ?? base.theme,
            qrLockedHotelId: matchedHotel?.id ?? base.activeHotelId,
            activeHotelId: matchedHotel?.id ?? base.activeHotelId,
          };
        });
      } else if (qRole || qTheme || qHotel) {
        setState((prev) => {
          const matchedHotel =
            prev.hotels.find((h) => h.id === qHotel || h.code === qHotel) ?? prev.hotels[0];
          return {
            ...prev,
            role: qRole ?? prev.role,
            theme: qTheme ?? prev.theme,
            activeHotelId: matchedHotel?.id ?? prev.activeHotelId,
            activeHotelStaffId: matchedHotel?.staffList[0]?.id ?? prev.activeHotelStaffId,
          };
        });
      } else {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<AppState>;
          setState((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // Ignore corrupt storage and fall back to seed
    }
    setHydrated(true);
  }, []);

  // Real-time connectivity listener + 45s auto-sync flush for queued offline entries
  useEffect(() => {
    if (!hydrated || !state.isOnline) return;
    const hasQueued = state.syncQueue.some((i) => i.status === "queued");
    if (!hasQueued) return;
    const timer = setTimeout(() => {
      setState((prev) =>
        prev.isOnline
          ? {
              ...prev,
              syncQueue: prev.syncQueue.map((item) =>
                item.status === "queued" ? { ...item, status: "synced", createdAt: "Auto-synced" } : item
              ),
            }
          : prev
      );
    }, 1500);
    return () => clearTimeout(timer);
  }, [hydrated, state.isOnline, state.syncQueue]);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.setAttribute("data-theme", state.theme);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state, hydrated]);

  const queueOffline = (prev: AppState, action: string, detail: string): OfflineSyncItem[] => {
    const entry: OfflineSyncItem = {
      id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      action,
      detail,
      createdAt: prev.isOnline ? "Just now" : "Saved offline",
      status: prev.isOnline ? "synced" : "queued",
    };
    return [entry, ...prev.syncQueue].slice(0, 20);
  };

  const loginAs = (
    role: UserRole,
    hotelId?: string,
    staffId?: string,
    hotelStaffId?: string,
    ownerUnlocked = false
  ) => {
    setState((prev) => {
      const targetHotelId = hotelId ?? prev.activeHotelId;
      const h = prev.hotels.find((x) => x.id === targetHotelId);
      const nextHotelStaffId = hotelStaffId ?? h?.staffList[0]?.id ?? prev.activeHotelStaffId;
      return {
        ...prev,
        role,
        activeHotelId: targetHotelId,
        activeStaffId: staffId ?? prev.activeStaffId,
        activeHotelStaffId: nextHotelStaffId,
        hotelOwnerUnlocked: ownerUnlocked,
      };
    });
  };

  const setHotelStaffPin = (hotelId: string, staffId: string, pin: string, phone?: string) => {
    setState((prev) => ({
      ...prev,
      hotels: prev.hotels.map((h) =>
        h.id !== hotelId
          ? h
          : {
              ...h,
              staffList: h.staffList.map((s) =>
                s.id === staffId ? { ...s, pin, phone: phone ?? s.phone } : s
              ),
            }
      ),
    }));
  };

  const updateHotelOwnerPin = (hotelId: string, pin: string) => {
    setState((prev) => ({
      ...prev,
      hotels: prev.hotels.map((h) => (h.id === hotelId ? { ...h, ownerPin: pin } : h)),
    }));
  };

  const updateHotelOwnerPhones = (hotelId: string, phones: string[]) => {
    setState((prev) => ({
      ...prev,
      hotels: prev.hotels.map((h) => (h.id === hotelId ? { ...h, ownerPhones: phones } : h)),
    }));
  };

  const updateHotelPhone = (hotelId: string, phone: string) => {
    setState((prev) => ({
      ...prev,
      hotels: prev.hotels.map((h) => (h.id === hotelId ? { ...h, phone } : h)),
    }));
  };

  const updateHotelLogo = (hotelId: string, logoUrl: string | undefined) => {
    setState((prev) => {
      const target = prev.hotels.find((h) => h.id === hotelId);
      return {
        ...prev,
        hotels: prev.hotels.map((h) => (h.id === hotelId ? { ...h, logoUrl } : h)),
        notifications: target
          ? pushNotification(prev, {
              audience: "admin",
              hotelId,
              category: "hotel",
              title: logoUrl ? `Logo uploaded · ${target.shortName}` : `Logo removed · ${target.shortName}`,
              message: `${target.name} updated its profile logo.`,
              targetTab: "hotels",
            })
          : prev.notifications,
      };
    });
  };

  const addHotelStaff = (hotelId: string, staff: Omit<HotelStaffMember, "id">): HotelStaffMember => {
    const created: HotelStaffMember = { ...staff, id: `hs-${Date.now()}` };
    setState((prev) => {
      const target = prev.hotels.find((h) => h.id === hotelId);
      return {
        ...prev,
        hotels: prev.hotels.map((h) =>
          h.id === hotelId ? { ...h, staffList: [...h.staffList, created] } : h
        ),
        notifications: target
          ? pushNotification(prev, {
              audience: "admin",
              hotelId,
              category: "account",
              title: `New staff joined · ${target.shortName}`,
              message: `${created.name} (${created.phone}) registered via hotel portal.`,
              targetTab: "hotels",
            })
          : prev.notifications,
      };
    });
    return created;
  };

  const removeHotelStaff = (hotelId: string, staffId: string) => {
    setState((prev) => {
      const target = prev.hotels.find((h) => h.id === hotelId);
      if (!target) return prev;
      const nextList = target.staffList.filter((s) => s.id !== staffId);
      const nextActiveStaffId =
        prev.activeHotelId === hotelId && prev.activeHotelStaffId === staffId
          ? nextList[0]?.id ?? ""
          : prev.activeHotelStaffId;
      return {
        ...prev,
        activeHotelStaffId: nextActiveStaffId,
        hotels: prev.hotels.map((h) =>
          h.id === hotelId ? { ...h, staffList: nextList } : h
        ),
      };
    });
  };

  const logout = () => {
    setState((prev) => ({ ...prev, role: null, hotelOwnerUnlocked: false }));
  };

  const setTheme = (theme: ThemeMode) => setState((prev) => ({ ...prev, theme }));
  const toggleHideMoney = () => setState((prev) => ({ ...prev, hideMoney: !prev.hideMoney }));

  const unlockHotelOwner = (pin: string) => {
    const hotel = state.hotels.find((h) => h.id === state.activeHotelId);
    if (hotel && hotel.ownerPin === pin) {
      setState((prev) => ({ ...prev, hotelOwnerUnlocked: true }));
      return true;
    }
    return false;
  };

  const lockHotelOwner = () => setState((prev) => ({ ...prev, hotelOwnerUnlocked: false }));

  const toggleOnline = () => setState((prev) => ({ ...prev, isOnline: !prev.isOnline }));

  const syncNow = () => {
    setState((prev) => ({
      ...prev,
      isOnline: true,
      syncQueue: prev.syncQueue.map((item) => ({ ...item, status: "synced" })),
    }));
  };

  const updateChalanLineQty: AppContextValue["updateChalanLineQty"] = (
    chalanId,
    lineId,
    field,
    newQty,
    extra
  ) => {
    setState((prev) => {
      const editorRole = prev.role ?? "admin";
      const editColor =
        editorRole === "laundry" ? "red" : editorRole === "hotel" ? "blue" : "black";

      const chalans = prev.chalans.map((c) => {
        if (c.id !== chalanId) return c;
        return {
          ...c,
          lines: c.lines.map((l) => {
            if (l.id !== lineId) return l;
            if (field === "soiled") {
              const changed = newQty !== l.soiledOriginalQty;
              return {
                ...l,
                soiledIssuedQty: newQty,
                soiledEditColor: changed ? (editColor === "black" ? l.soiledEditColor : editColor) : "black",
                widthFt: extra?.widthFt ?? l.widthFt,
                heightFt: extra?.heightFt ?? l.heightFt,
                weightKg: extra?.weightKg ?? l.weightKg,
                remarks: extra?.remarks ?? l.remarks,
              };
            }
            const changed = newQty !== l.freshOriginalQty;
            return {
              ...l,
              freshReceivedQty: newQty,
              freshEditColor: changed ? (editColor === "black" ? l.freshEditColor : editColor) : "black",
              widthFt: extra?.widthFt ?? l.widthFt,
              heightFt: extra?.heightFt ?? l.heightFt,
              weightKg: extra?.weightKg ?? l.weightKg,
              remarks: extra?.remarks ?? l.remarks,
            };
          }),
        };
      });

      return {
        ...prev,
        chalans,
        syncQueue: queueOffline(prev, `Updated ${field} count`, `Chalan ${chalanId}`),
      };
    });
  };

  const addCustomLineToChalan: AppContextValue["addCustomLineToChalan"] = (chalanId, payload) => {
    setState((prev) => {
      const displayLabel =
        payload.unit === "sqft" && payload.widthFt && payload.heightFt
          ? `${payload.itemName} (${payload.widthFt}ft × ${payload.heightFt}ft)`
          : payload.itemName;

      const newLine: ChalanLine = {
        id: `l-${Date.now()}`,
        itemName: displayLabel,
        section: payload.section || "PARTICULARS",
        unit: payload.unit,
        widthFt: payload.widthFt,
        heightFt: payload.heightFt,
        weightKg: payload.weightKg,
        bfQty: 0,
        soiledIssuedQty: payload.qty,
        soiledOriginalQty: payload.qty,
        soiledEditColor: "black",
        freshReceivedQty: 0,
        freshOriginalQty: 0,
        freshEditColor: "black",
        damageLostQty: 0,
        rewashQty: 0,
        remarks: payload.remarks ?? "",
      };

      return {
        ...prev,
        chalans: prev.chalans.map((c) =>
          c.id === chalanId ? { ...c, lines: [...c.lines, newLine] } : c
        ),
        syncQueue: queueOffline(prev, `Added ${displayLabel}`, `${payload.qty} pcs`),
      };
    });
  };

  const submitEditRequest: AppContextValue["submitEditRequest"] = (req) => {
    setState((prev) => {
      const next: EditRequest = {
        ...req,
        id: `er-${Date.now()}`,
        requestedAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
        status: "pending",
      };
      return {
        ...prev,
        editRequests: [next, ...prev.editRequests],
        syncQueue: queueOffline(prev, "Edit request sent", `${req.itemName}: ${req.previousQty} → ${req.requestedQty}`),
        notifications: pushNotification(prev, {
          audience: "admin",
          hotelId: req.hotelId,
          category: "chalan",
          title: `Edit request · #${req.chalanNo}`,
          message: `${req.requestedBy} requested ${req.itemName} ${req.field}: ${req.previousQty} → ${req.requestedQty}.`,
          chalanId: req.chalanId,
        }),
      };
    });
  };

  const reviewEditRequest: AppContextValue["reviewEditRequest"] = (
    requestId,
    decision,
    reviewerName
  ) => {
    setState((prev) => {
      const target = prev.editRequests.find((r) => r.id === requestId);
      if (!target || target.status !== "pending") return prev;

      const editRequests = prev.editRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: decision,
              reviewedBy: reviewerName,
              reviewedAt: "Just now",
            }
          : r
      );

      let chalans = prev.chalans;
      if (decision === "approved") {
        chalans = prev.chalans.map((c) => {
          if (c.id !== target.chalanId) return c;
          return {
            ...c,
            lines: c.lines.map((l) => {
              if (l.id !== target.lineId) return l;
              if (target.field === "soiled") {
                return {
                  ...l,
                  soiledIssuedQty: target.requestedQty,
                  soiledEditColor: "blue",
                };
              }
              return {
                ...l,
                freshReceivedQty: target.requestedQty,
                freshEditColor: "blue",
              };
            }),
          };
        });
      }

      return {
        ...prev,
        editRequests,
        chalans,
        syncQueue: queueOffline(prev, `Edit ${decision}`, `${target.itemName} #${target.chalanNo}`),
        notifications: pushNotification(prev, {
          audience: "hotel",
          hotelId: target.hotelId,
          category: "chalan",
          title: `Edit ${decision} · #${target.chalanNo}`,
          message: `${reviewerName} ${decision} ${target.itemName} (${target.previousQty} → ${target.requestedQty}).`,
          chalanId: target.chalanId,
        }),
      };
    });
  };

  const signChalanStage: AppContextValue["signChalanStage"] = (chalanId, signature) => {
    const target = state.chalans.find((c) => c.id === chalanId);
    if (target && signature.stage === "fresh_hotel_receiver") {
      const check = canCloseChalan(target);
      if (!check.allowed) {
        return { ok: false, error: check.reason };
      }
    }

    setState((prev) => {
      const chalans = prev.chalans.map((c) => {
        if (c.id !== chalanId) return c;
        const nextSigs: Partial<Record<SignStage, ChalanSignature>> = {
          ...c.signatures,
          [signature.stage]: signature,
        };
        const soiledSigned = Boolean(
          nextSigs.soiled_laundry_collector || nextSigs.soiled_hotel_issuer
        );
        const freshSigned = Boolean(nextSigs.fresh_hotel_receiver);
        return {
          ...c,
          signatures: nextSigs,
          soiledLockedForHotel: c.soiledLockedForHotel || signature.stage === "soiled_laundry_collector" || soiledSigned,
          freshLockedForHotel: c.freshLockedForHotel || freshSigned,
          washStatus: freshSigned ? "done" : c.washStatus,
        };
      });

      return {
        ...prev,
        chalans,
        syncQueue: queueOffline(prev, `Signed ${signature.stage}`, `${signature.signerName} (${signature.method})`),
        notifications: pushNotification(prev, {
          audience: "all",
          hotelId: target?.hotelId,
          category: "handover",
          title: `Handover signed · #${target?.chalanNo ?? ""}`,
          message: `${signature.signerName} signed ${signature.stage.replace(/_/g, " ")}.`,
          chalanId,
        }),
      };
    });
    return { ok: true };
  };

  const updateWashStatus: AppContextValue["updateWashStatus"] = (chalanId, washStatus) => {
    const target = state.chalans.find((c) => c.id === chalanId);
    if (target && washStatus === "done") {
      const check = canCloseChalan(target);
      if (!check.allowed) {
        return { ok: false, error: check.reason };
      }
    }
    setState((prev) => ({
      ...prev,
      chalans: prev.chalans.map((c) => (c.id === chalanId ? { ...c, washStatus } : c)),
      syncQueue: queueOffline(prev, `Status → ${washStatus}`, chalanId),
      notifications: target
        ? pushNotification(prev, {
            audience: "all",
            hotelId: target.hotelId,
            category: "chalan",
            title: `Chalan #${target.chalanNo} → ${washStatus}`,
            message: `Wash status updated to ${washStatus}.`,
            chalanId,
          })
        : prev.notifications,
    }));
    return { ok: true };
  };

  const recordLineIssue: AppContextValue["recordLineIssue"] = (
    chalanId,
    lineId,
    action,
    qty,
    remarks,
    sourceRef
  ) => {
    const cleanQty = Math.max(1, qty);
    setState((prev) => ({
      ...prev,
      chalans: prev.chalans.map((c) => {
        if (c.id !== chalanId) return c;
        let reopenForRewash = false;
        const nextLines = c.lines.map((l) => {
          if (l.id !== lineId) return l;
          const total = l.bfQty + l.soiledIssuedQty;
          if (action === "rewash_send") {
            reopenForRewash = true;
            // Subtract returned pieces from Fresh if already counted as fresh so B/C reflects rewash with zero double-billing
            const deductedFresh = Math.min(l.freshReceivedQty, cleanQty);
            const nextFresh = l.freshReceivedQty - deductedFresh;
            const maxAddRewash = Math.max(0, total - nextFresh - l.damageLostQty - l.rewashQty);
            const addedRewash = Math.min(cleanQty, Math.max(maxAddRewash, deductedFresh));
            return {
              ...l,
              freshReceivedQty: nextFresh,
              rewashQty: l.rewashQty + addedRewash,
              sourceRewashRef: sourceRef ?? `CH-${c.chalanNo} (${c.date})`,
              remarks: remarks || l.remarks || `${addedRewash} sent for re-wash`,
            };
          }
          if (action === "rewash_back_fresh") {
            const resolved = Math.min(l.rewashQty, cleanQty);
            const nextFresh = Math.min(total - l.damageLostQty, l.freshReceivedQty + resolved);
            return {
              ...l,
              rewashQty: l.rewashQty - resolved,
              freshReceivedQty: nextFresh,
              remarks: remarks || l.remarks,
            };
          }
          if (action === "rewash_back_damaged") {
            const resolved = Math.min(l.rewashQty, cleanQty);
            return {
              ...l,
              rewashQty: l.rewashQty - resolved,
              damageLostQty: l.damageLostQty + resolved,
              remarks: remarks || `Re-wash unrecoverable (${resolved} dmg/lost)`,
            };
          }
          // Combined damage_lost
          const availRoom = Math.max(0, total - l.freshReceivedQty - l.damageLostQty);
          const addDmg = Math.min(cleanQty, availRoom);
          return {
            ...l,
            damageLostQty: l.damageLostQty + addDmg,
            remarks: remarks || `Damaged / Lost: ${addDmg}`,
          };
        });

        const nextSigs = { ...c.signatures };
        if (reopenForRewash) {
          delete nextSigs.fresh_hotel_receiver;
        }
        return {
          ...c,
          washStatus: reopenForRewash ? "washing" : c.washStatus,
          freshLockedForHotel: reopenForRewash ? false : c.freshLockedForHotel,
          signatures: nextSigs,
          lines: nextLines,
        };
      }),
      syncQueue: queueOffline(prev, `Issue: ${action.replace(/_/g, " ")}`, `${cleanQty} pcs`),
    }));
  };

  const createChalan = (hotelId: string, department: string, date: string): Chalan => {
    const existingForHotel = state.chalans.filter((c) => c.hotelId === hotelId);
    const allHotelGarments = state.garments.filter((g) => g.hotelId === hotelId);
    const hotelGarments =
      department === "All Categories" || department === "Default"
        ? allHotelGarments
        : allHotelGarments.filter((g) => g.department === department);
    const prevLatest = existingForHotel[0];

    const buildLines = (list: typeof state.garments): ChalanLine[] =>
      list.map((g, i) => {
        const prevLine = prevLatest?.lines.find((pl) => pl.itemName === g.name);
        const carryBf = prevLine
          ? Math.max(0, prevLine.bfQty + prevLine.soiledIssuedQty - prevLine.freshReceivedQty - prevLine.damageLostQty)
          : 0;
        const unit = g.rates[0]?.unit ?? "piece";
        return {
          id: `l-${Date.now()}-${i}`,
          garmentItemId: g.id,
          itemName: g.name,
          section: g.section,
          unit,
          bfQty: carryBf,
          soiledIssuedQty: 0,
          soiledOriginalQty: 0,
          soiledEditColor: "black",
          freshReceivedQty: 0,
          freshOriginalQty: 0,
          freshEditColor: "black",
          damageLostQty: 0,
          rewashQty: 0,
          remarks: "",
        };
      });

    // Option A: Auto-merge into today's existing open chalan for the same hotel & date
    const existingSameDay = state.chalans.find(
      (c) => c.hotelId === hotelId && c.date === date && c.washStatus !== "done"
    );

    if (existingSameDay) {
      const existingNames = new Set(existingSameDay.lines.map((l) => l.itemName.toLowerCase()));
      const missingGarments = hotelGarments.filter((g) => !existingNames.has(g.name.toLowerCase()));
      const appendedLines = buildLines(missingGarments);
      const mergedDept =
        existingSameDay.department === department ? existingSameDay.department : "All Categories";

      const mergedChalan: Chalan = {
        ...existingSameDay,
        department: mergedDept,
        lines: [...existingSameDay.lines, ...appendedLines],
      };

      setState((prev) => ({
        ...prev,
        chalans: prev.chalans.map((c) => {
          if (c.id !== existingSameDay.id) return c;
          const curNames = new Set(c.lines.map((l) => l.itemName.toLowerCase()));
          const safeAppend = appendedLines.filter((l) => !curNames.has(l.itemName.toLowerCase()));
          return {
            ...c,
            department: mergedDept,
            lines: [...c.lines, ...safeAppend],
          };
        }),
        syncQueue: queueOffline(
          prev,
          `Merged ${department} into Chalan #${existingSameDay.chalanNo}`,
          `${appendedLines.length} new items (${date})`
        ),
      }));
      return mergedChalan;
    }

    const targetHotel = state.hotels.find((x) => x.id === hotelId);
    const prefix = (
      targetHotel?.chalanPrefix?.trim() ||
      deriveHotelChalanPrefix(targetHotel?.shortName || targetHotel?.name || "HT")
    ).toUpperCase();
    const maxExistingNo = existingForHotel.reduce((max, c) => {
      const m = c.chalanNo.match(/(\d+)$/);
      const parsed = m ? parseInt(m[1], 10) : 0;
      return parsed > max ? parsed : max;
    }, 0);
    const nextSeq = existingForHotel.length > 0 && maxExistingNo > 0 ? maxExistingNo + 1 : 101;
    const num = `${prefix}-${nextSeq}`;
    const sourceGarments = hotelGarments.length
      ? hotelGarments
      : state.garments.filter((g) => g.hotelId === "hillock").slice(0, 6);
    const lines = buildLines(sourceGarments);

    const chalan: Chalan = {
      id: `ch-${Date.now()}`,
      hotelId,
      chalanNo: num,
      department,
      date,
      washStatus: "pending",
      soiledLockedForHotel: false,
      freshLockedForHotel: false,
      signatures: {},
      lines,
    };

    setState((prev) => ({
      ...prev,
      chalans: [chalan, ...prev.chalans],
      syncQueue: queueOffline(prev, `Created Chalan #${num}`, `${department} (${date})`),
      notifications: pushNotification(prev, {
        audience: "all",
        hotelId,
        category: "chalan",
        title: `New chalan created · #${num}`,
        message: `${targetHotel?.name ?? "Hotel"} · ${department} (${date}).`,
        chalanId: chalan.id,
      }),
    }));
    return chalan;
  };

  const addHotel = (hotel: Omit<Hotel, "id">) => {
    const chalanPrefix =
      hotel.chalanPrefix?.trim().toUpperCase() ||
      deriveHotelChalanPrefix(hotel.shortName || hotel.name);
    const newHotel: Hotel = { ...hotel, chalanPrefix, id: `h-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      hotels: [...prev.hotels, newHotel],
      notifications: pushNotification(prev, {
        audience: "admin",
        hotelId: newHotel.id,
        category: "hotel",
        title: `Hotel added · ${newHotel.shortName}`,
        message: `${newHotel.name} (${newHotel.code}) is ready for chalans & QR login.`,
        targetTab: "hotels",
      }),
    }));
  };

  const deleteHotel: AppContextValue["deleteHotel"] = (hotelId) => {
    setState((prev) => {
      const target = prev.hotels.find((h) => h.id === hotelId);
      if (!target) return prev;
      const nextHotels = prev.hotels.filter((h) => h.id !== hotelId);
      const removedChalanIds = new Set(
        prev.chalans.filter((c) => c.hotelId === hotelId).map((c) => c.id)
      );
      const remainingNotifs = prev.notifications.filter((n) => n.hotelId !== hotelId);
      return {
        ...prev,
        hotels: nextHotels,
        activeHotelId:
          prev.activeHotelId === hotelId ? nextHotels[0]?.id ?? "" : prev.activeHotelId,
        garments: prev.garments.filter((g) => g.hotelId !== hotelId),
        chalans: prev.chalans.filter((c) => c.hotelId !== hotelId),
        editRequests: prev.editRequests.filter(
          (e) => e.hotelId !== hotelId && !removedChalanIds.has(e.chalanId)
        ),
        tickets: prev.tickets.filter((t) => t.hotelId !== hotelId),
        notifications: pushNotification(
          { ...prev, notifications: remainingNotifs },
          {
            audience: "admin",
            category: "hotel",
            title: `Hotel deleted · ${target.shortName}`,
            message: `${target.name} (${target.code}) was permanently removed.`,
            targetTab: "hotels",
          }
        ),
        syncQueue: queueOffline(prev, "Hotel deleted", target.name),
      };
    });
  };

  const updateHotelShortName: AppContextValue["updateHotelShortName"] = (hotelId, shortName) => {
    const trimmed = shortName.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      hotels: prev.hotels.map((h) => (h.id === hotelId ? { ...h, shortName: trimmed } : h)),
      syncQueue: queueOffline(prev, "Short name updated", trimmed),
    }));
  };

  const updateGarmentRate = (
    garmentId: string,
    unit: RateUnit,
    rate: number,
    effectiveFromMonth: string
  ) => {
    setState((prev) => ({
      ...prev,
      garments: prev.garments.map((g) => {
        if (g.id !== garmentId) return g;
        const filtered = g.rates.filter((r) => r.effectiveFromMonth !== effectiveFromMonth);
        return {
          ...g,
          rates: [
            ...filtered,
            { id: `rv-${Date.now()}`, unit, rate, effectiveFromMonth },
          ],
        };
      }),
    }));
  };

  const bulkApplyGarmentRates: AppContextValue["bulkApplyGarmentRates"] = (
    hotelId,
    effectiveFromMonth,
    rows
  ) => {
    let updated = 0;
    let created = 0;
    let removed = 0;
    setState((prev) => {
      const otherGarments = prev.garments.filter((g) => g.hotelId !== hotelId);
      const existingHotelGarments = prev.garments.filter((g) => g.hotelId === hotelId);
      const hotel = prev.hotels.find((x) => x.id === hotelId);
      const seenKeys = new Set<string>();
      const nextHotelGarments: GarmentItem[] = [];

      rows.forEach((row, idx) => {
        const key = row.itemName.trim().toLowerCase();
        if (!key || seenKeys.has(key)) return;
        seenKeys.add(key);

        const match = existingHotelGarments.find((g) => g.name.toLowerCase() === key);
        if (match) {
          const priorHistory = match.rates.filter((r) => r.effectiveFromMonth !== effectiveFromMonth);
          nextHotelGarments.push({
            ...match,
            section: row.section || match.section || "PARTICULARS",
            sortOrder: idx + 1,
            rates: [
              ...priorHistory,
              { id: `rv-${Date.now()}-${idx}`, unit: row.unit, rate: row.rate, effectiveFromMonth },
            ],
          });
          updated += 1;
        } else {
          nextHotelGarments.push({
            id: `g-${Date.now()}-${idx + 1}`,
            hotelId,
            section: row.section || "PARTICULARS",
            department: hotel?.departments[0] ?? "Default",
            name: row.itemName.trim(),
            sortOrder: idx + 1,
            rates: [{ id: `rv-${Date.now()}-${idx}`, unit: row.unit, rate: row.rate, effectiveFromMonth }],
          });
          created += 1;
        }
      });

      removed = Math.max(0, existingHotelGarments.length - updated);

      return {
        ...prev,
        garments: [...otherGarments, ...nextHotelGarments],
        syncQueue: queueOffline(
          prev,
          `Rate Excel replaced (${effectiveFromMonth})`,
          `${nextHotelGarments.length} items (${removed} removed)`
        ),
      };
    });
    return { updated, created, removed };
  };

  const addGarmentItem = (item: Omit<GarmentItem, "id">) => {
    setState((prev) => ({
      ...prev,
      garments: [...prev.garments, { ...item, id: `g-${Date.now()}` }],
    }));
  };

  const addTicket: AppContextValue["addTicket"] = (ticket) => {
    const next: ServiceTicket = {
      ...ticket,
      id: `tk-${Date.now()}`,
      createdAt: "Just now",
      status: "open",
    };
    setState((prev) => ({
      ...prev,
      tickets: [next, ...prev.tickets],
      syncQueue: queueOffline(prev, "Ticket raised", ticket.title),
      notifications: pushNotification(prev, {
        audience: "admin",
        hotelId: ticket.hotelId,
        category: "ticket",
        title: ticket.chalanNo ? `New note · #${ticket.chalanNo}` : `New note · ${ticket.category}`,
        message: `${ticket.raisedByName}: ${ticket.title}`,
      }),
    }));
  };

  const toggleTicketStatus = (ticketId: string) => {
    setState((prev) => {
      const target = prev.tickets.find((t) => t.id === ticketId);
      const nextStatus = target?.status === "open" ? "resolved" : "open";
      return {
        ...prev,
        tickets: prev.tickets.map((t) =>
          t.id === ticketId ? { ...t, status: nextStatus } : t
        ),
        notifications: target
          ? pushNotification(prev, {
              audience: "hotel",
              hotelId: target.hotelId,
              category: "ticket",
              title: `Ticket ${nextStatus}`,
              message: target.title,
              targetTab: "tickets",
            })
          : prev.notifications,
      };
    });
  };

  const addLaundryStaff = (staff: Omit<LaundryStaffProfile, "id">): LaundryStaffProfile => {
    const created: LaundryStaffProfile = { ...staff, id: `ls-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      laundryStaff: [...prev.laundryStaff, created],
    }));
    return created;
  };

  const updateLaundryStaffPin = (staffId: string, pin: string, phone?: string) => {
    setState((prev) => ({
      ...prev,
      laundryStaff: prev.laundryStaff.map((s) =>
        s.id === staffId ? { ...s, pin, phone: phone ?? s.phone } : s
      ),
    }));
  };

  const addExpense: AppContextValue["addExpense"] = (expense) => {
    setState((prev) => ({
      ...prev,
      expenses: [{ ...expense, id: `exp-${Date.now()}` }, ...prev.expenses],
      syncQueue: queueOffline(prev, `Expense: ${expense.category}`, `₹${expense.amount}`),
      notifications: pushNotification(prev, {
        audience: "admin",
        category: "billing",
        title: `Expense logged · ₹${expense.amount.toLocaleString("en-IN")}`,
        message: `${expense.category}${expense.note ? `: ${expense.note}` : ""} (${expense.paid ? "Paid" : "Unpaid"})`,
        targetTab: "expenses",
      }),
    }));
  };

  const toggleExpensePaid = (expenseId: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === expenseId ? { ...e, paid: !e.paid } : e)),
    }));
  };

  const deleteExpense = (expenseId: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
    }));
  };

  const markNotificationRead = (notificationId: string) => {
    setState((prev) => {
      if (!prev.role) return prev;
      const r = prev.role;
      return {
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notificationId && !n.readBy.includes(r)
            ? { ...n, readBy: [...n.readBy, r] }
            : n
        ),
      };
    });
  };

  const markAllNotificationsRead = () => {
    setState((prev) => {
      if (!prev.role) return prev;
      const r = prev.role;
      return {
        ...prev,
        notifications: prev.notifications.map((n) => {
          const visible =
            (n.audience === "all" || n.audience === r) &&
            (r !== "hotel" || !n.hotelId || n.hotelId === prev.activeHotelId);
          return visible && !n.readBy.includes(r) ? { ...n, readBy: [...n.readBy, r] } : n;
        }),
      };
    });
  };

  const updateAccountSettings: AppContextValue["updateAccountSettings"] = ({
    phone,
    pin,
    password,
    adminLoginCode,
    laundryLoginCode,
  }) => {
    setState((prev) => {
      if (prev.role === "hotel") {
        return {
          ...prev,
          hotels: prev.hotels.map((h) =>
            h.id !== prev.activeHotelId
              ? h
              : {
                  ...h,
                  staffList: h.staffList.map((s) =>
                    s.id === prev.activeHotelStaffId
                      ? { ...s, phone: phone ?? s.phone, pin: pin ?? s.pin }
                      : s
                  ),
                }
          ),
        };
      }
      if (prev.role === "laundry") {
        return {
          ...prev,
          laundryStaff: prev.laundryStaff.map((s) =>
            s.id === prev.activeStaffId
              ? { ...s, phone: phone ?? s.phone, pin: pin ?? s.pin }
              : s
          ),
        };
      }
      return {
        ...prev,
        adminPhone: phone ?? prev.adminPhone,
        adminPin: pin ?? prev.adminPin,
        adminPassword: password ?? prev.adminPassword,
        adminLoginCode: adminLoginCode ?? prev.adminLoginCode,
        laundryLoginCode: laundryLoginCode ?? prev.laundryLoginCode,
      };
    });
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(defaultState);
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        loginAs,
        logout,
        setTheme,
        toggleHideMoney,
        unlockHotelOwner,
        lockHotelOwner,
        toggleOnline,
        syncNow,
        setHotelStaffPin,
        updateHotelOwnerPin,
        updateHotelOwnerPhones,
        updateHotelPhone,
        updateHotelLogo,
        updateHotelShortName,
        addHotelStaff,
        removeHotelStaff,
        updateChalanLineQty,
        addCustomLineToChalan,
        submitEditRequest,
        reviewEditRequest,
        signChalanStage,
        updateWashStatus,
        recordLineIssue,
        createChalan,
        addHotel,
        deleteHotel,
        updateGarmentRate,
        bulkApplyGarmentRates,
        addGarmentItem,
        addTicket,
        toggleTicketStatus,
        addLaundryStaff,
        updateLaundryStaffPin,
        addExpense,
        toggleExpensePaid,
        deleteExpense,
        markNotificationRead,
        markAllNotificationsRead,
        updateAccountSettings,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
