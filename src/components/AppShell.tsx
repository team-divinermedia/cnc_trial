"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Building2,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileText,
  Home,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  Ticket,
  Trash2,
  TrendingUp,
  UserCheck,
  UserPlus,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { BinoriMatrix } from "@/components/BinoriMatrix";
import { HotelAvatar } from "@/components/HotelAvatar";
import { HotelProfilePage } from "@/components/HotelProfilePage";
import { HotelQRModal } from "@/components/HotelQRModal";
import { formatRate, getMonthLabel, resolveRateForMonth, unitLabel } from "@/lib/calc";
import { buildMonthlyMatrix } from "@/lib/matrixBuilder";
import { UserRole } from "@/types/laundry";

export interface NavTab {
  id: string;
  label: string;
  badge?: number;
  icon: "home" | "chalans" | "hotels" | "summary" | "more" | "tickets" | "owner" | "issues" | "expenses" | "profile";
}

function TabIcon({ name, active }: { name: NavTab["icon"]; active: boolean }) {
  const sw = active ? 2.1 : 1.75;
  const sz = 20;
  switch (name) {
    case "home":
      return <Home size={sz} strokeWidth={sw} />;
    case "chalans":
      return <FileText size={sz} strokeWidth={sw} />;
    case "hotels":
      return <Building2 size={sz} strokeWidth={sw} />;
    case "summary":
      return <TrendingUp size={sz} strokeWidth={sw} />;
    case "tickets":
      return <Ticket size={sz} strokeWidth={sw} />;
    case "owner":
      return <Lock size={sz} strokeWidth={sw} />;
    case "profile":
      return <UserCheck size={sz} strokeWidth={sw} />;
    case "issues":
      return <AlertCircle size={sz} strokeWidth={sw} />;
    case "expenses":
      return <Wallet size={sz} strokeWidth={sw} />;
    case "more":
    default:
      return <LayoutGrid size={sz} strokeWidth={sw} />;
  }
}

export function LoginScreen() {
  const {
    hotels,
    laundryStaff,
    adminPhone,
    adminPin,
    adminLoginCode,
    laundryLoginCode,
    qrLockedHotelId,
    loginAs,
    addHotelStaff,
    addLaundryStaff,
    addTicket,
    theme,
    setTheme,
  } = useApp();

  const [authTab, setAuthTab] = useState<"login" | "signup">("login");

  const [orgCode, setOrgCode] = useState<string>("");
  const [loginPhone, setLoginPhone] = useState<string>("");
  const [signupName, setSignupName] = useState<string>("");
  const [signupPhone, setSignupPhone] = useState<string>("");
  const [passcode, setPasscode] = useState<string>("");
  const [pinError, setPinError] = useState<string>("");

  const [adminFails, setAdminFails] = useState<number>(0);
  const [adminLockedUntil, setAdminLockedUntil] = useState<number>(0);

  const [forgotOpen, setForgotOpen] = useState<boolean>(false);
  const [forgotName, setForgotName] = useState<string>("");
  const [forgotPhone, setForgotPhone] = useState<string>("");
  const [forgotSent, setForgotSent] = useState<string>("");

  const normPhone = (val: string) => {
    const digits = val.replace(/\D/g, "");
    return digits.length > 10 ? digits.slice(-10) : digits;
  };

  const qrHotel = qrLockedHotelId ? hotels.find((h) => h.id === qrLockedHotelId) ?? null : null;

  const handleStaffAuth = () => {
    setPinError("");
    setForgotSent("");

    const effectiveCode = (qrHotel ? qrHotel.code : orgCode).trim().toLowerCase();
    if (!effectiveCode) {
      setPinError("Enter your organization login ID");
      return;
    }

    if (authTab === "signup") {
      if (effectiveCode === adminLoginCode.trim().toLowerCase()) {
        setPinError("Admin accounts cannot be created from staff sign-up");
        return;
      }
      const targetHotel = hotels.find((h) => h.code.toLowerCase() === effectiveCode);
      const isLaundryJoin = effectiveCode === laundryLoginCode.trim().toLowerCase();
      if (!targetHotel && !isLaundryJoin) {
        setPinError("Invalid organization login ID.");
        return;
      }
      if (signupName.trim().length < 2) {
        setPinError("Enter your full name");
        return;
      }
      const cleanPhone = normPhone(signupPhone);
      if (cleanPhone.length !== 10) {
        setPinError("Enter a valid 10-digit mobile number");
        return;
      }
      const phoneExistsInHotels = hotels.some((h) =>
        h.staffList.some((s) => normPhone(s.phone) === cleanPhone)
      );
      const phoneExistsInLaundry = laundryStaff.some((s) => normPhone(s.phone) === cleanPhone);
      if (phoneExistsInHotels || phoneExistsInLaundry) {
        setPinError("This phone number is already registered — switch to Log in");
        return;
      }
      if (!/^\d{4}$/.test(passcode.trim())) {
        setPinError("Create a 4-digit numeric PIN");
        return;
      }

      if (targetHotel) {
        const created = addHotelStaff(targetHotel.id, {
          name: signupName.trim(),
          phone: cleanPhone,
          pin: passcode.trim(),
          savedSignature: signupName.trim(),
        });
        loginAs("hotel", targetHotel.id, undefined, created.id);
        return;
      }

      const createdLaundry = addLaundryStaff({
        name: signupName.trim(),
        phone: cleanPhone,
        roleTitle: "Floor Staff",
        pin: passcode.trim(),
        savedSignature: signupName.trim(),
        biometricEnabled: true,
      });
      loginAs("laundry", undefined, createdLaundry.id);
      return;
    }

    // Unified Log in: Organization Login ID + Phone Number + 4-digit PIN
    const targetPhone = normPhone(loginPhone);
    if (targetPhone.length < 10) {
      setPinError("Enter your registered 10-digit phone number");
      return;
    }
    if (!/^\d{4}$/.test(passcode.trim())) {
      setPinError("Enter your 4-digit PIN");
      return;
    }

    // Admin login path (gated by Admin Login ID + Admin Phone + Admin PIN + 5-attempt lockout)
    if (!qrHotel && effectiveCode === adminLoginCode.trim().toLowerCase()) {
      if (adminLockedUntil > Date.now()) {
        setPinError("Too many failed attempts. Please wait 15 minutes before trying again.");
        return;
      }
      if (targetPhone !== normPhone(adminPhone) || passcode.trim() !== adminPin) {
        const nextFails = adminFails + 1;
        setAdminFails(nextFails);
        if (nextFails >= 5) {
          setAdminLockedUntil(Date.now() + 15 * 60 * 1000);
          setPinError("5 failed attempts — Admin sign-in locked for 15 minutes.");
        } else {
          setPinError(
            nextFails >= 2
              ? `Invalid Admin phone or PIN (${5 - nextFails} attempts remaining)`
              : "Invalid Admin phone or PIN"
          );
        }
        return;
      }
      setAdminFails(0);
      setAdminLockedUntil(0);
      loginAs("admin");
      return;
    }

    // Laundry plant login path
    if (!qrHotel && effectiveCode === laundryLoginCode.trim().toLowerCase()) {
      const laundryMatch = laundryStaff.find((s) => normPhone(s.phone) === targetPhone);
      if (!laundryMatch) {
        setPinError("Phone number not registered in this organization. Switch to Sign up.");
        return;
      }
      if (laundryMatch.pin !== passcode.trim()) {
        setPinError("Incorrect 4-digit PIN");
        return;
      }
      loginAs("laundry", undefined, laundryMatch.id);
      return;
    }

    // Hotel login path (checks Owner login phones first, then Staff phones)
    const targetHotel = qrHotel ?? hotels.find((h) => h.code.toLowerCase() === effectiveCode);
    if (!targetHotel) {
      setPinError("Invalid organization login ID.");
      return;
    }
    const ownerPhones =
      targetHotel.ownerPhones && targetHotel.ownerPhones.length > 0
        ? targetHotel.ownerPhones
        : targetHotel.phone
          ? [targetHotel.phone]
          : [];
    if (ownerPhones.some((p) => normPhone(p) === targetPhone)) {
      if (passcode.trim() !== targetHotel.ownerPin) {
        setPinError("Incorrect Owner 4-digit PIN");
        return;
      }
      loginAs("hotel", targetHotel.id, undefined, targetHotel.staffList[0]?.id, true);
      return;
    }
    const staffMatch = targetHotel.staffList.find((s) => normPhone(s.phone) === targetPhone);
    if (!staffMatch) {
      setPinError(`Number not registered at ${targetHotel.name}. Switch to Sign up.`);
      return;
    }
    if (staffMatch.pin !== passcode.trim()) {
      setPinError("Incorrect 4-digit PIN");
      return;
    }
    loginAs("hotel", targetHotel.id, undefined, staffMatch.id);
  };

  const handleForgotSubmit = () => {
    const clean = normPhone(forgotPhone || loginPhone);
    if (!forgotName.trim() || clean.length < 10) {
      setPinError("Enter your name and 10-digit phone number to send request");
      return;
    }
    const effectiveCode = (qrHotel ? qrHotel.code : orgCode).trim().toLowerCase();
    const matchedHotel =
      qrHotel ??
      hotels.find((h) => h.code.toLowerCase() === effectiveCode) ??
      hotels.find((h) => h.staffList.some((s) => normPhone(s.phone) === clean));
    const isLaundry =
      effectiveCode === laundryLoginCode.trim().toLowerCase() ||
      laundryStaff.some((s) => normPhone(s.phone) === clean);
    const targetHotel = matchedHotel ?? hotels[0];
    addTicket({
      hotelId: targetHotel.id,
      raisedByRole: isLaundry ? "laundry" : "hotel",
      raisedByName: forgotName.trim(),
      category: "PIN / Account help",
      title: `PIN reset · ${forgotName.trim()}`,
      message: `${
        isLaundry ? "Laundry staff" : `${targetHotel.name} hotel staff`
      } (${clean}) requested a PIN reset.`,
    });
    setPinError("");
    setForgotOpen(false);
    setForgotName("");
    setForgotPhone("");
    setForgotSent("Reset request sent to CNC Admin.");
  };

  return (
    <div
      className="min-h-screen flex flex-col justify-between px-4 py-6"
      style={{ background: "var(--hero-wash)" }}
    >
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/cnc-logo.png"
            alt="CNC Logo"
            className="w-9 h-9 rounded-full object-contain bg-white p-1"
            style={{ border: "1px solid var(--border-hairline)", boxShadow: "var(--card-float-shadow)" }}
          />
          <div>
            <div
              className="text-sm font-bold tracking-tight"
              style={{ color: "var(--ink-primary)" }}
            >
              Concept n Contact · V3
            </div>
            <div
              className="text-xs"
              style={{ color: "var(--ink-secondary)" }}
            >
              Commercial hotel laundry
            </div>
          </div>
        </div>

        <button
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          className="h-10 px-3.5 rounded-full flex items-center gap-1.5 text-xs font-semibold cursor-pointer backdrop-blur-md"
          style={{
            background: "var(--bg-elevated)",
            color: "var(--ink-primary)",
            border: "1px solid var(--border-hairline)",
            boxShadow: "var(--card-float-shadow)",
          }}
        >
          {theme === "light" ? <Moon size={15} strokeWidth={1.75} /> : <Sun size={15} strokeWidth={1.75} />}
          <span>{theme === "light" ? "Dark" : "Light"}</span>
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-6">
        <div
          className="rounded-[20px] p-6"
          style={{
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-hairline)",
            boxShadow: "var(--card-float-shadow)",
          }}
        >
          <h1 className="text-[22px] font-bold tracking-tight m-0" style={{ color: "var(--ink-primary)" }}>
            CNC Laundry
          </h1>
          <p className="text-sm mt-1 mb-4" style={{ color: "var(--ink-secondary)" }}>
            {qrHotel ? `Welcome to ${qrHotel.name}` : "Sign in or join your team with a Login ID"}
          </p>

          {/* Locked Hotel Identity Badge (Shown when QR was scanned) */}
          {qrHotel && (
            <div
              className="mb-4 px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Building2 size={15} style={{ color: "var(--blue-text)" }} />
                <span className="text-xs font-bold truncate">{qrHotel.name}</span>
              </div>
              <span
                className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
              >
                {qrHotel.code}
              </span>
            </div>
          )}

          {/* Log in | Sign up Toggle at Top (No Role Tabs) */}
          <div
            className="grid grid-cols-2 p-1 rounded-full gap-1 mb-4"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            {(
              [
                { id: "login", label: "Log in" },
                { id: "signup", label: "Sign up" },
              ] as const
            ).map((m) => {
              const active = authTab === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setAuthTab(m.id);
                    setPinError("");
                    setForgotOpen(false);
                    setForgotSent("");
                    setPasscode("");
                  }}
                  className="h-9 rounded-full text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    background: active ? "var(--mono-cta-bg)" : "transparent",
                    color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {!qrHotel && (
            <div className="mb-3">
              <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                Login ID
              </label>
              <input
                type="text"
                placeholder="Organization login ID"
                value={orgCode}
                onChange={(e) => {
                  setOrgCode(e.target.value);
                  setPinError("");
                }}
                className="w-full h-11 px-3.5 rounded-xl text-sm font-medium outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
            </div>
          )}

          {authTab === "signup" ? (
            <div className="mb-3 flex flex-col gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                  Full name
                </label>
                <input
                  type="text"
                  placeholder="Enter your name"
                  value={signupName}
                  onChange={(e) => {
                    setSignupName(e.target.value);
                    setPinError("");
                  }}
                  className="w-full h-11 px-3.5 rounded-xl text-sm font-medium outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                  Mobile number
                </label>
                <input
                  type="tel"
                  placeholder="10-digit phone number"
                  value={signupPhone}
                  onChange={(e) => {
                    setSignupPhone(e.target.value);
                    setPinError("");
                  }}
                  className="w-full h-11 px-3.5 rounded-xl text-sm font-medium tnum outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                />
              </div>
            </div>
          ) : (
            <div className="mb-3">
              <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                Phone number
              </label>
              <input
                type="tel"
                placeholder="Enter registered 10-digit phone"
                value={loginPhone}
                onChange={(e) => {
                  setLoginPhone(e.target.value);
                  setPinError("");
                }}
                className="w-full h-11 px-3.5 rounded-xl text-sm font-medium tnum outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
            </div>
          )}

          <div className="mb-4">
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              {authTab === "signup" ? "Create 4-digit PIN" : "Enter 4-digit PIN"}
            </label>
            <input
              type="password"
              maxLength={4}
              placeholder="4-digit PIN"
              value={passcode}
              onChange={(e) => {
                setPasscode(e.target.value.replace(/\D/g, "").slice(0, 4));
                setPinError("");
              }}
              className="w-full h-11 px-3.5 rounded-xl text-sm font-semibold tnum outline-none"
              style={{
                background: "var(--bg-subtle)",
                color: "var(--ink-primary)",
                border: pinError ? "1px solid var(--edit-red)" : "1px solid var(--border-hairline)",
              }}
            />
            {pinError && (
              <p className="text-xs font-semibold mt-1.5 m-0" style={{ color: "var(--edit-red)" }}>
                {pinError}
              </p>
            )}
            {forgotSent && (
              <p className="text-xs font-semibold mt-1.5 m-0" style={{ color: "var(--status-green)" }}>
                {forgotSent}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleStaffAuth}
            className="w-full h-[48px] rounded-full text-sm font-bold text-white cursor-pointer transition-transform active:scale-[0.98]"
            style={{ background: "var(--blue-primary)" }}
          >
            {authTab === "signup" ? "Create account & Sign in" : "Log in"}
          </button>

          {authTab === "login" && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => {
                  setForgotOpen((v) => !v);
                  setPinError("");
                }}
                className="w-full text-center text-xs font-semibold cursor-pointer py-1"
                style={{ color: "var(--blue-text)" }}
              >
                {forgotOpen ? "Close reset request" : "Forgot PIN? Raise Ticket."}
              </button>

              {forgotOpen && (
                <div
                  className="mt-2 p-3.5 rounded-2xl flex flex-col gap-2"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                >
                  <div className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                    Send a PIN reset request to CNC Admin:
                  </div>
                  <input
                    type="text"
                    placeholder="Your full name"
                    value={forgotName}
                    onChange={(e) => setForgotName(e.target.value)}
                    className="h-9 px-3 rounded-xl text-xs outline-none"
                    style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                  />
                  <input
                    type="tel"
                    placeholder="Registered 10-digit phone"
                    value={forgotPhone}
                    onChange={(e) => setForgotPhone(e.target.value)}
                    className="h-9 px-3 rounded-xl text-xs tnum outline-none"
                    style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                  />
                  <button
                    type="button"
                    onClick={handleForgotSubmit}
                    className="h-9 rounded-full text-xs font-bold cursor-pointer"
                    style={{ background: "var(--mono-cta-bg)", color: "var(--mono-cta-ink)" }}
                  >
                    Submit ticket to Admin
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-md w-full mx-auto text-center text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
        <div>Works offline with local auto-sync</div>
        <div>Optimized for mobile &amp; desktop</div>
      </div>
    </div>
  );
}

export interface NotificationNavigateTarget {
  chalanId?: string;
  tab?: string;
  hotelId?: string;
}

export function AppShell({
  tabs,
  activeTab,
  onTabChange,
  identityLabel,
  identitySub,
  showHomePill = false,
  onAvatarClick,
  onNotificationNavigate,
  heroContent,
  children,
}: {
  tabs: NavTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  identityLabel: string;
  identitySub: string;
  showHomePill?: boolean;
  onAvatarClick?: () => void;
  onNotificationNavigate?: (target: NotificationNavigateTarget) => void;
  heroContent?: React.ReactNode;
  children: React.ReactNode;
}) {
  const {
    theme,
    setTheme,
    isOnline,
    syncQueue,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    toggleOnline,
    syncNow,
    logout,
    role,
    hotels,
    activeHotelId,
    activeHotelStaffId,
    laundryStaff,
    activeStaffId,
    adminPhone,
    adminLoginCode,
    laundryLoginCode,
    adminPin,
    chalans,
    garments,
    editRequests,
    tickets,
    hotelOwnerUnlocked,
    unlockHotelOwner,
    lockHotelOwner,
    updateHotelLogo,
    updateHotelPhone,
    deleteHotel,
    updateAccountSettings,
    addLaundryStaff,
    updateLaundryStaffPin,
    addHotelStaff,
    removeHotelStaff,
    setHotelStaffPin,
    updateHotelOwnerPin,
    updateHotelOwnerPhones,
  } = useApp();
  const [syncOpen, setSyncOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  type AccountSection =
    | "menu"
    | "my_security"
    | "hotel_profile"
    | "hotel_owner"
    | "laundry_staff"
    | "hotel_pins"
    | "delete_hotel";
  const [accountSection, setAccountSection] = useState<AccountSection>("menu");
  const [adminVaultUnlocked, setAdminVaultUnlocked] = useState(false);
  const [vaultPendingSection, setVaultPendingSection] = useState<AccountSection | null>(null);
  const [vaultPinEntry, setVaultPinEntry] = useState("");
  const [vaultPinError, setVaultPinError] = useState("");
  const [hotelOwnerMonth, setHotelOwnerMonth] = useState("2026-12");
  const [hotelOwnerSubTab, setHotelOwnerSubTab] = useState<"statement" | "rates" | "pin">("statement");
  const [hotelOwnerRateSearch, setHotelOwnerRateSearch] = useState("");
  const [hotelQROpen, setHotelQROpen] = useState(false);
  const [ownerCurPin, setOwnerCurPin] = useState("");
  const [ownerNewPin, setOwnerNewPin] = useState("");
  const [ownerConfirmPin, setOwnerConfirmPin] = useState("");
  const [ownerPinMsg, setOwnerPinMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [hotelPinSearch, setHotelPinSearch] = useState("");
  const [deleteTargetHotelId, setDeleteTargetHotelId] = useState("");
  const [deleteConfirmCode, setDeleteConfirmCode] = useState("");
  const [deleteConfirmPin, setDeleteConfirmPin] = useState("");
  const [deleteAck, setDeleteAck] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffPhone, setNewStaffPhone] = useState("");
  const [newStaffRole, setNewStaffRole] = useState("Pickup Driver");
  const [pinSavedToast, setPinSavedToast] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const readScrollY = () =>
      Math.max(
        window.scrollY || 0,
        document.documentElement?.scrollTop || 0,
        document.body?.scrollTop || 0
      );
    const onScroll = () => setScrolled(readScrollY() > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  const activeHotelObj = role === "hotel" ? hotels.find((h) => h.id === activeHotelId) : undefined;
  const brandLogoSrc = activeHotelObj?.logoUrl || "/cnc-logo.png";
  const curHotelStaff = hotels
    .find((h) => h.id === activeHotelId)
    ?.staffList.find((s) => s.id === activeHotelStaffId);
  const curLaundryStaff = laundryStaff.find((s) => s.id === activeStaffId);
  const currentPhone =
    role === "hotel"
      ? curHotelStaff?.phone ?? ""
      : role === "laundry"
        ? curLaundryStaff?.phone ?? ""
        : adminPhone;
  const currentPin =
    role === "hotel"
      ? curHotelStaff?.pin ?? "1111"
      : role === "laundry"
        ? curLaundryStaff?.pin ?? "4321"
        : adminPin;

  const [acctPhone, setAcctPhone] = useState(currentPhone);
  const [acctPin, setAcctPin] = useState(currentPin);
  const [acctConfirmPin, setAcctConfirmPin] = useState(currentPin);
  const [acctAdminCode, setAcctAdminCode] = useState(adminLoginCode);
  const [acctLaundryCode, setAcctLaundryCode] = useState(laundryLoginCode);
  const [acctOwnerPhones, setAcctOwnerPhones] = useState<string[]>([""]);
  const [acctSaved, setAcctSaved] = useState(false);

  useEffect(() => {
    if (accountOpen) return;
    setAccountSection("menu");
    setAdminVaultUnlocked(false);
    if (role === "hotel" && hotelOwnerUnlocked) {
      lockHotelOwner();
    }
    setVaultPendingSection(null);
    setVaultPinEntry("");
    setVaultPinError("");
    setHotelOwnerSubTab("statement");
    setHotelOwnerRateSearch("");
    setHotelQROpen(false);
    setOwnerCurPin("");
    setOwnerNewPin("");
    setOwnerConfirmPin("");
    setOwnerPinMsg(null);
    setHotelPinSearch("");
    setDeleteTargetHotelId("");
    setDeleteConfirmCode("");
    setDeleteConfirmPin("");
    setDeleteAck(false);
    setDeleteError("");
  }, [accountOpen, role, hotelOwnerUnlocked, lockHotelOwner]);

  useEffect(() => {
    const onOpenAccount = (e: Event) => {
      const detail = (e as CustomEvent<{ section?: AccountSection; search?: string }>).detail;
      setAcctPhone(currentPhone);
      setAcctPin(currentPin);
      setAcctConfirmPin(currentPin);
      setAcctSaved(false);
      setSecurityTarget(null);
      setAccountOpen(true);
      if (detail?.search) {
        setHotelPinSearch(detail.search);
      }
      if (detail?.section && detail.section !== "menu") {
        if (role === "admin" && !adminVaultUnlocked) {
          setVaultPendingSection(detail.section);
          setVaultPinEntry("");
          setVaultPinError("");
          setAccountSection("menu");
        } else {
          setAccountSection(detail.section);
        }
      } else {
        setAccountSection("menu");
      }
    };
    window.addEventListener("cnc:open-account", onOpenAccount);
    return () => window.removeEventListener("cnc:open-account", onOpenAccount);
  }, [role, adminVaultUnlocked, currentPhone, currentPin]);

  const openSensitiveSection = (section: AccountSection) => {
    if (role === "admin" && !adminVaultUnlocked) {
      setVaultPendingSection(section);
      setVaultPinEntry("");
      setVaultPinError("");
      return;
    }
    if (role === "hotel" && section === "hotel_owner" && !hotelOwnerUnlocked) {
      setVaultPendingSection(section);
      setVaultPinEntry("");
      setVaultPinError("");
      return;
    }
    if (section === "hotel_owner" && activeHotelObj) {
      setHotelOwnerMonth(activeHotelObj.id === "binori" ? "2026-11" : "2026-12");
    }
    setAccountSection(section);
  };

  const submitVaultPin = () => {
    if (!vaultPendingSection || vaultPinEntry.length !== 4) return;
    if (role === "hotel") {
      const ok = unlockHotelOwner(vaultPinEntry);
      if (!ok) {
        setVaultPinError("Incorrect Hotel Owner 4-digit PIN (demo: 1234).");
        return;
      }
      const target = vaultPendingSection;
      if (target === "hotel_owner" && activeHotelObj) {
        setHotelOwnerMonth(activeHotelObj.id === "binori" ? "2026-11" : "2026-12");
      }
      setVaultPendingSection(null);
      setVaultPinEntry("");
      setVaultPinError("");
      setAccountSection(target);
      return;
    }
    if (vaultPinEntry !== adminPin) {
      setVaultPinError("Incorrect Admin 4-digit Owner PIN.");
      return;
    }
    const target = vaultPendingSection;
    setAdminVaultUnlocked(true);
    setVaultPendingSection(null);
    setVaultPinEntry("");
    setVaultPinError("");
    setAccountSection(target);
  };

  type SecurityTarget =
    | { kind: "self"; label: string }
    | { kind: "laundry"; staffId: string; name: string; currentPhone: string; currentStaffPin: string }
    | { kind: "hotel_owner"; hotelId: string; name: string; currentPhones: string[]; currentOwnerPin: string }
    | { kind: "hotel_staff"; hotelId: string; staffId: string; name: string; currentPhone: string; currentStaffPin: string };
  const [securityTarget, setSecurityTarget] = useState<SecurityTarget | null>(null);
  const [verifyCurrentPin, setVerifyCurrentPin] = useState("");
  const [securityError, setSecurityError] = useState("");

  const openSecurityModal = (target: SecurityTarget) => {
    setSecurityTarget(target);
    setVerifyCurrentPin("");
    setSecurityError("");
    setAcctPin("");
    setAcctConfirmPin("");
    if (target.kind === "self") {
      setAcctPhone(currentPhone);
      setAcctAdminCode(adminLoginCode);
      setAcctLaundryCode(laundryLoginCode);
    } else if (target.kind === "laundry" || target.kind === "hotel_staff") {
      setAcctPhone(target.currentPhone);
    } else if (target.kind === "hotel_owner") {
      setAcctOwnerPhones(
        target.currentPhones.length > 0 ? [...target.currentPhones] : [""]
      );
    }
  };

  const openAccountModal = () => {
    setAcctPhone(currentPhone);
    setAcctPin(currentPin);
    setAcctConfirmPin(currentPin);
    setAcctSaved(false);
    setSecurityTarget(null);
    setAccountSection("menu");
    setAdminVaultUnlocked(false);
    setVaultPendingSection(null);
    setAccountOpen(true);
  };

  const queuedCount = syncQueue.filter((s) => s.status === "queued").length;

  const visibleNotifications = notifications.filter(
    (n) =>
      role !== null &&
      (n.audience === "all" || n.audience === role) &&
      (role !== "hotel" || !n.hotelId || n.hotelId === activeHotelId)
  );
  const unreadNotifCount = visibleNotifications.filter(
    (n) => role !== null && !n.readBy.includes(role)
  ).length;

  return (
    <>
      <div className="min-h-screen w-full flex flex-col lg:flex-row" style={{ background: "var(--bg-canvas)" }}>
      {/* Frosted Editorial Desktop Sidebar (V3) */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen p-5 justify-between backdrop-blur-md no-print"
        style={{
          background: "var(--bg-elevated)",
          borderRight: "1px solid var(--border-hairline)",
        }}
      >
        <div>
          <div className="flex items-center justify-between gap-2 px-1.5 py-2 mb-7">
            <button
              type="button"
              onClick={() => {
                setAccountOpen(false);
                window.scrollTo({ top: 0, behavior: "smooth" });
                onAvatarClick?.();
              }}
              aria-label={showHomePill || accountOpen ? "Go to Home" : identityLabel}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <div
                className="w-9 h-9 rounded-full bg-white overflow-hidden flex items-center justify-center shrink-0"
                style={{ border: "1px solid var(--border-hairline)", boxShadow: "var(--card-float-shadow)" }}
              >
                <img
                  src={brandLogoSrc}
                  alt={activeHotelObj ? `${activeHotelObj.name} Logo` : "CNC Logo"}
                  className={activeHotelObj?.logoUrl ? "w-full h-full object-cover" : "w-full h-full object-contain p-1"}
                />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate" style={{ color: "var(--ink-primary)" }}>
                  CNC Laundry
                </div>
                <div className="text-[11px] truncate" style={{ color: "var(--ink-secondary)" }}>
                  {identityLabel}
                </div>
              </div>
            </button>
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
              style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
            >
              V3
            </span>
          </div>

          <nav className="flex flex-col gap-1.5">
            {tabs.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setAccountOpen(false);
                    onTabChange(tab.id);
                  }}
                  className="h-11 px-4 rounded-full flex items-center justify-between text-sm font-semibold cursor-pointer transition-all"
                  style={{
                    background: active ? "var(--mono-cta-bg)" : "transparent",
                    color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                    boxShadow: active ? "var(--card-float-shadow)" : "none",
                  }}
                >
                  <span className="flex items-center gap-3">
                    <TabIcon name={tab.icon} active={active} />
                    <span>{tab.label}</span>
                  </span>
                  {tab.badge ? (
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full tnum"
                      style={{
                        background: active ? "var(--blue-primary)" : "var(--blue-tint)",
                        color: active ? "#FFFFFF" : "var(--blue-text)",
                      }}
                    >
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4" style={{ borderTop: "1px solid var(--border-hairline)" }}>
          <button
            onClick={() => setConfirmLogout(true)}
            className="w-full h-10 px-4 rounded-full flex items-center gap-2 text-xs font-semibold cursor-pointer"
            style={{ background: "var(--bg-subtle)", color: "var(--ink-primary)", border: "1px solid var(--border-hairline)" }}
          >
            <LogOut size={15} strokeWidth={1.75} />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Editorial Frost Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 lg:pb-10">
        <header
          className={`sticky top-0 z-30 w-full no-print transition-colors duration-200 ${
            scrolled ? "backdrop-blur-xl" : ""
          }`}
          style={
            scrolled
              ? {
                  background: "var(--dock-bg)",
                  borderBottom: "1px solid var(--border-hairline)",
                }
              : undefined
          }
        >
          <div
            className={`px-3.5 sm:px-4 lg:px-8 flex items-center justify-between gap-2 max-w-[1280px] w-full mx-auto transition-all duration-200 ${
              scrolled ? "py-2.5" : "pt-5 pb-2"
            }`}
          >
          <button
            onClick={() => {
              setAccountOpen(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
              onAvatarClick?.();
            }}
            aria-label={showHomePill || accountOpen ? "Go to Home" : identityLabel}
            className="flex items-center gap-2 min-w-0 cursor-pointer text-left group"
          >
            <div
              className="relative w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 transition-transform group-active:scale-95"
              style={{
                border:
                  showHomePill || accountOpen
                    ? "1.5px solid var(--blue-primary)"
                    : "1px solid var(--border-hairline)",
                boxShadow: "var(--card-float-shadow)",
              }}
            >
              {role === "hotel" && activeHotelObj ? (
                <HotelAvatar hotel={activeHotelObj} size="md" highlighted />
              ) : (
                <img
                  src={brandLogoSrc}
                  alt="CNC"
                  className="w-full h-full object-contain p-1.5"
                />
              )}
              {(showHomePill || accountOpen) && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center text-white ring-2 ring-white shadow-sm"
                  style={{ background: "var(--blue-primary)" }}
                >
                  <Home size={9} strokeWidth={2.5} />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium truncate" style={{ color: "var(--ink-secondary)" }}>
                {identitySub}
              </div>
              <div className="text-[14.5px] sm:text-base font-bold leading-tight line-clamp-2" style={{ color: "var(--ink-primary)" }}>
                {identityLabel}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setSyncOpen(true)}
              className="w-9 h-9 px-0 sm:w-auto sm:px-3 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer backdrop-blur-md"
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-hairline)",
                color: isOnline ? "var(--status-green)" : "var(--status-amber)",
                boxShadow: "var(--card-float-shadow)",
              }}
            >
              {isOnline ? <Wifi size={14} strokeWidth={2} /> : <WifiOff size={14} strokeWidth={2} />}
              <span className="hidden sm:inline" style={{ color: "var(--ink-primary)" }}>
                {isOnline ? (queuedCount ? `${queuedCount} pending` : "Synced") : `Offline (${queuedCount})`}
              </span>
            </button>

            <button
              onClick={() => setNotifOpen(true)}
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer backdrop-blur-md"
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-hairline)",
                color: "var(--ink-primary)",
                boxShadow: "var(--card-float-shadow)",
              }}
            >
              <Bell size={15} strokeWidth={1.75} />
              {unreadNotifCount > 0 && (
                <span
                  className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center text-white tnum"
                  style={{ background: "var(--blue-primary)" }}
                >
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <button
              onClick={openAccountModal}
              aria-label="Account & settings"
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer backdrop-blur-md outline-none transition-colors"
              style={{
                background: accountOpen ? "var(--blue-tint)" : "var(--bg-elevated)",
                border: accountOpen ? "1px solid var(--blue-primary)" : "1px solid var(--border-hairline)",
                color: accountOpen ? "var(--blue-text)" : "var(--ink-primary)",
                boxShadow: "var(--card-float-shadow)",
              }}
            >
              <UserCheck size={15} strokeWidth={1.75} />
            </button>
          </div>
          </div>
        </header>

        {heroContent && !accountOpen && (
          <div className="max-w-[1280px] w-full mx-auto px-5 lg:px-8 pt-2 pb-4 no-print">
            {heroContent}
          </div>
        )}

        <main className={`flex-1 w-full min-w-0 max-w-[1280px] mx-auto px-5 lg:px-8 ${heroContent && !accountOpen ? "pt-1" : "pt-3"}`}>
          {accountOpen ? (
            <div className="flex flex-col gap-4 pb-8">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (accountSection !== "menu") {
                        setAccountSection("menu");
                      } else {
                        setAccountOpen(false);
                      }
                    }}
                    aria-label={accountSection === "menu" ? "Close Account & access" : "Back to Account & access"}
                    className="w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer shrink-0 mt-0.5"
                    style={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-hairline)",
                      boxShadow: "var(--card-float-shadow)",
                    }}
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <div className="min-w-0">
                    <h1 className="text-[22px] font-bold tracking-tight m-0 leading-tight">
                      {accountSection === "menu"
                        ? "Account & access"
                        : accountSection === "my_security"
                          ? "Login & PINs"
                          : accountSection === "hotel_profile"
                            ? "Property profile"
                            : accountSection === "hotel_owner"
                              ? "Owner billing & rates"
                              : accountSection === "laundry_staff"
                                ? "Laundry plant staff"
                                : accountSection === "hotel_pins"
                                  ? "Hotel PINs & numbers"
                                  : "Delete hotel profile"}
                    </h1>
                    <p className="text-xs m-0 mt-0.5 leading-snug" style={{ color: "var(--ink-secondary)" }}>
                      {accountSection === "menu"
                        ? role === "admin"
                          ? adminVaultUnlocked
                            ? "Security vault unlocked · Auto-locks when you leave"
                            : "Sensitive controls are locked with your Admin Owner PIN"
                          : role === "hotel"
                            ? `${identityLabel} · Property, team & billing`
                            : `${identityLabel} · Credentials & display settings`
                        : accountSection === "hotel_profile"
                          ? "Logo, QR card, primary phone & staff team"
                          : accountSection === "hotel_owner"
                            ? "Monthly ₹ statement, contracted rates & Owner PIN"
                            : accountSection === "my_security"
                              ? role === "admin"
                                ? "Your sign-in phone, login IDs & 4-digit PIN"
                                : "Your registered phone & 4-digit PIN"
                              : accountSection === "laundry_staff"
                                ? "Floor team directory & PIN resets"
                                : accountSection === "hotel_pins"
                                  ? "Manage hotel owner numbers & staff PINs"
                                  : "Permanent property removal"}
                    </p>
                  </div>
                </div>
                {((role === "admin" && adminVaultUnlocked) || (role === "hotel" && hotelOwnerUnlocked)) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (role === "hotel") {
                        lockHotelOwner();
                      } else {
                        setAdminVaultUnlocked(false);
                      }
                      if (accountSection !== "menu" && accountSection !== "hotel_profile" && accountSection !== "my_security") {
                        setAccountSection("menu");
                      }
                    }}
                    aria-label="Lock unlocked controls"
                    className="h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 mt-0.5"
                    style={{
                      background: "rgba(22,163,74,0.12)",
                      border: "1px solid rgba(22,163,74,0.28)",
                      color: "var(--status-green)",
                    }}
                  >
                    <Lock size={12} />
                    <span>Lock</span>
                  </button>
                )}
              </div>

              {pinSavedToast && (
                <div
                  className="px-4 py-2.5 rounded-2xl text-xs font-bold"
                  style={{ background: "rgba(22,163,74,0.14)", color: "var(--status-green)" }}
                >
                  {pinSavedToast}
                </div>
              )}

              {/* MAIN MENU: CLEAN V3 FROST OPTIONS LIST */}
              {accountSection === "menu" && (
                <div className="flex flex-col gap-3.5">
                  {/* Minimal Profile Strip (Admin vault status) */}
                  {role === "admin" && (
                    <div
                      className="p-3.5 rounded-[22px] backdrop-blur-md flex items-center justify-between gap-3"
                      style={{
                        background: "var(--bg-elevated)",
                        border: "1px solid var(--border-hairline)",
                        boxShadow: "var(--card-float-shadow)",
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                          style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                        >
                          <ShieldCheck size={18} strokeWidth={2} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">{identityLabel}</div>
                          <div className="text-[11px] truncate" style={{ color: "var(--ink-secondary)" }}>
                            {identitySub}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!adminVaultUnlocked) {
                            openSensitiveSection("my_security");
                          } else {
                            setAdminVaultUnlocked(false);
                          }
                        }}
                        className="h-7 px-2.5 rounded-full text-[11px] font-semibold shrink-0 inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          background: adminVaultUnlocked ? "rgba(22,163,74,0.12)" : "var(--blue-tint)",
                          color: adminVaultUnlocked ? "var(--status-green)" : "var(--blue-text)",
                        }}
                      >
                        <Lock size={10} />
                        <span>{adminVaultUnlocked ? "Unlocked" : "PIN locked"}</span>
                      </button>
                    </div>
                  )}

                  {/* Security & Credentials Options */}
                  <section className="flex flex-col gap-1.5">
                    <div className="text-xs font-bold px-1" style={{ color: "var(--ink-secondary)" }}>
                      Security &amp; access
                    </div>
                    <div
                      className="rounded-[22px] backdrop-blur-md overflow-hidden flex flex-col"
                      style={{
                        background: "var(--bg-elevated)",
                        border: "1px solid var(--border-hairline)",
                        boxShadow: "var(--card-float-shadow)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => openSensitiveSection("my_security")}
                        className="p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                            style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                          >
                            <KeyRound size={16} strokeWidth={2} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold leading-snug">Login &amp; PINs</div>
                            <div className="text-[11px] leading-snug mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                              {role === "admin"
                                ? "Phone, 4-digit PIN & login IDs"
                                : "Your registered phone & 4-digit PIN"}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {role === "admin" && !adminVaultUnlocked && (
                            <Lock size={13} style={{ color: "var(--ink-muted)" }} />
                          )}
                          <ChevronRight size={16} style={{ color: "var(--ink-muted)" }} />
                        </div>
                      </button>

                      {role === "hotel" && activeHotelObj && (
                        <>
                          <button
                            type="button"
                            onClick={() => setAccountSection("hotel_profile")}
                            className="p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90"
                            style={{ borderTop: "1px solid var(--border-hairline)" }}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                                style={{ background: "var(--bg-subtle)", color: "var(--ink-primary)", border: "1px solid var(--border-hairline)" }}
                              >
                                <Building2 size={16} strokeWidth={2} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold leading-snug">Property profile, team &amp; QR</div>
                                <div className="text-[11px] leading-snug mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                                  Logo, QR login card, hotel phone &amp; staff PINs
                                </div>
                              </div>
                            </div>
                            <ChevronRight size={16} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
                          </button>

                          <button
                            type="button"
                            onClick={() => openSensitiveSection("hotel_owner")}
                            className="p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90"
                            style={{ borderTop: "1px solid var(--border-hairline)" }}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                                style={{ background: "var(--bg-subtle)", color: "var(--ink-primary)", border: "1px solid var(--border-hairline)" }}
                              >
                                <Wallet size={16} strokeWidth={2} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold leading-snug">Owner billing &amp; rates</div>
                                <div className="text-[11px] leading-snug mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                                  Monthly ₹ statement, contracted rates &amp; Owner PIN
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!hotelOwnerUnlocked && (
                                <Lock size={13} style={{ color: "var(--ink-muted)" }} />
                              )}
                              <ChevronRight size={16} style={{ color: "var(--ink-muted)" }} />
                            </div>
                          </button>
                        </>
                      )}

                      {role === "admin" && (
                        <>
                          <button
                            type="button"
                            onClick={() => openSensitiveSection("laundry_staff")}
                            className="p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90"
                            style={{ borderTop: "1px solid var(--border-hairline)" }}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                                style={{ background: "var(--bg-subtle)", color: "var(--ink-primary)", border: "1px solid var(--border-hairline)" }}
                              >
                                <UserPlus size={16} strokeWidth={2} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold leading-snug">Laundry plant staff</div>
                                <div className="text-[11px] leading-snug mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                                  {laundryStaff.length} staff · Add members or reset PINs
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!adminVaultUnlocked && (
                                <Lock size={13} style={{ color: "var(--ink-muted)" }} />
                              )}
                              <ChevronRight size={16} style={{ color: "var(--ink-muted)" }} />
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => openSensitiveSection("hotel_pins")}
                            className="p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90"
                            style={{ borderTop: "1px solid var(--border-hairline)" }}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                                style={{ background: "var(--bg-subtle)", color: "var(--ink-primary)", border: "1px solid var(--border-hairline)" }}
                              >
                                <Building2 size={16} strokeWidth={2} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold leading-snug">Hotel PINs &amp; owner numbers</div>
                                <div className="text-[11px] leading-snug mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                                  {hotels.length} hotels · Manage owner &amp; staff logins
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!adminVaultUnlocked && (
                                <Lock size={13} style={{ color: "var(--ink-muted)" }} />
                              )}
                              <ChevronRight size={16} style={{ color: "var(--ink-muted)" }} />
                            </div>
                          </button>
                        </>
                      )}
                    </div>
                  </section>

                  {/* Preferences */}
                  <section className="flex flex-col gap-1.5">
                    <div className="text-xs font-bold px-1" style={{ color: "var(--ink-secondary)" }}>
                      App preferences
                    </div>
                    <div
                      className="p-3.5 rounded-[22px] backdrop-blur-md flex items-center justify-between gap-3"
                      style={{
                        background: "var(--bg-elevated)",
                        border: "1px solid var(--border-hairline)",
                        boxShadow: "var(--card-float-shadow)",
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                        >
                          {theme === "light" ? <Sun size={16} /> : <Moon size={16} />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold">Appearance</div>
                          <div className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                            App display theme
                          </div>
                        </div>
                      </div>
                      <div
                        className="grid grid-cols-2 p-1 rounded-full gap-0.5 shrink-0"
                        style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                      >
                        {(["light", "dark"] as const).map((mode) => {
                          const active = theme === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setTheme(mode)}
                              className="h-7 px-3 rounded-full text-[11px] font-semibold capitalize cursor-pointer transition-colors"
                              style={{
                                background: active ? "var(--mono-cta-bg)" : "transparent",
                                color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                              }}
                            >
                              {mode}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* Danger Zone (Admin Only) */}
                  {role === "admin" && (
                    <section className="flex flex-col gap-1.5">
                      <div className="text-xs font-bold px-1" style={{ color: "var(--ink-secondary)" }}>
                        Hotel removal
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTargetHotelId("");
                          setDeleteConfirmCode("");
                          setDeleteConfirmPin("");
                          setDeleteAck(false);
                          setDeleteError("");
                          openSensitiveSection("delete_hotel");
                        }}
                        className="p-3.5 rounded-[22px] backdrop-blur-md flex items-center justify-between gap-3 text-left cursor-pointer"
                        style={{
                          background: "var(--bg-elevated)",
                          border: "1px solid var(--border-hairline)",
                          boxShadow: "var(--card-float-shadow)",
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                            style={{ background: "rgba(220,38,38,0.09)", color: "var(--edit-red)" }}
                          >
                            <Trash2 size={16} strokeWidth={2} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold leading-snug" style={{ color: "var(--edit-red)" }}>
                              Delete a hotel profile
                            </div>
                            <div className="text-[11px] leading-snug mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                              Permanent removal · Owner PIN required
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!adminVaultUnlocked && (
                            <Lock size={13} style={{ color: "var(--ink-muted)" }} />
                          )}
                          <ChevronRight size={16} style={{ color: "var(--ink-muted)" }} />
                        </div>
                      </button>
                    </section>
                  )}

                  <section className="pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmLogout(true)}
                      className="w-full h-11 px-4 rounded-2xl flex items-center justify-center gap-2 text-xs font-bold cursor-pointer"
                      style={{
                        background: "var(--bg-elevated)",
                        border: "1px solid rgba(220,38,38,0.22)",
                        color: "var(--edit-red)",
                        boxShadow: "var(--card-float-shadow)",
                      }}
                    >
                      <LogOut size={14} />
                      <span>
                        Sign out of{" "}
                        {role === "admin"
                          ? "Admin"
                          : role === "hotel"
                            ? activeHotelObj?.shortName ?? "Hotel"
                            : "CNC Laundry"}
                      </span>
                    </button>
                  </section>
                </div>
              )}

              {/* SUB-SCREEN 1: MY LOGIN, PASSWORD & PINS */}
              {accountSection === "my_security" && (
                <section
                  className="p-4 rounded-2xl flex flex-col gap-3"
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-hairline)",
                    boxShadow: "var(--card-float-shadow)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold m-0">My login &amp; security</h2>
                    <button
                      type="button"
                      onClick={() => openSecurityModal({ kind: "self", label: `${identityLabel} login & security` })}
                      className="h-8 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                    >
                      <Lock size={12} />
                      <span>Update</span>
                    </button>
                  </div>

                  <div
                    className="p-3 rounded-xl flex flex-col gap-2 text-xs"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  >
                    <div className="flex items-center justify-between">
                      <span style={{ color: "var(--ink-secondary)" }}>Phone number</span>
                      <span className="font-bold tnum">{currentPhone || "Not set"}</span>
                    </div>
                    {role === "admin" && (
                      <>
                        <div className="flex items-center justify-between">
                          <span style={{ color: "var(--ink-secondary)" }}>Admin login ID</span>
                          <span className="font-bold font-mono">{adminLoginCode}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span style={{ color: "var(--ink-secondary)" }}>Laundry login ID</span>
                          <span className="font-bold font-mono">{laundryLoginCode}</span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between">
                      <span style={{ color: "var(--ink-secondary)" }}>4-digit PIN</span>
                      <span className="font-bold tracking-widest">••••</span>
                    </div>
                    {role === "laundry" && curLaundryStaff && (
                      <>
                        <div
                          className="pt-2 flex items-center justify-between"
                          style={{ borderTop: "1px solid var(--border-hairline)" }}
                        >
                          <span style={{ color: "var(--ink-secondary)" }}>Tap-to-apply signature</span>
                          <span className="font-bold italic" style={{ color: "var(--blue-text)" }}>
                            {curLaundryStaff.savedSignature}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span style={{ color: "var(--ink-secondary)" }}>Device fingerprint</span>
                          <span className="font-bold inline-flex items-center gap-1" style={{ color: "var(--status-green)" }}>
                            <CheckCircle2 size={12} />
                            <span>{curLaundryStaff.biometricEnabled ? "Enabled" : "Disabled"}</span>
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {acctSaved && (
                    <div className="text-xs font-bold" style={{ color: "var(--status-green)" }}>
                      Saved account details.
                    </div>
                  )}
                </section>
              )}

              {/* UNIFIED PROPERTY PROFILE, TEAM & QR (HOTEL PORTAL) */}
              {accountSection === "hotel_profile" && role === "hotel" && activeHotelObj && (
                <HotelProfilePage
                  hotel={activeHotelObj}
                  mode="hotel"
                  settingsOnly
                  garments={garments}
                  chalans={chalans}
                  editRequests={editRequests}
                  tickets={tickets}
                  hideFinancials={!hotelOwnerUnlocked}
                  activeStaffId={activeHotelStaffId}
                  ownerUnlocked={hotelOwnerUnlocked}
                  onRequestOwnerUnlock={() => {
                    setVaultPendingSection("hotel_profile");
                    setVaultPinEntry("");
                    setVaultPinError("");
                  }}
                  onOpenChalan={() => setAccountOpen(false)}
                  onOpenQR={() => setHotelQROpen(true)}
                  onOpenOwner={() => openSensitiveSection("hotel_owner")}
                  onUpdateLogo={(logoUrl) => updateHotelLogo(activeHotelObj.id, logoUrl)}
                  onUpdatePhone={(phone) => {
                    updateHotelPhone(activeHotelObj.id, phone);
                    setPinSavedToast("Updated primary hotel phone");
                    setTimeout(() => setPinSavedToast(null), 2200);
                  }}
                  onAddStaff={({ name, phone, pin }) => {
                    addHotelStaff(activeHotelObj.id, {
                      name,
                      phone,
                      pin,
                      savedSignature: name,
                    });
                    setPinSavedToast(`Added ${name} to staff`);
                    setTimeout(() => setPinSavedToast(null), 2200);
                  }}
                  onUpdateStaff={(staffId, pin, phone) => {
                    const target = activeHotelObj.staffList.find((x) => x.id === staffId);
                    setHotelStaffPin(activeHotelObj.id, staffId, pin, phone);
                    setPinSavedToast(
                      phone ? `Updated phone for ${target?.name ?? "staff"}` : `Reset PIN for ${target?.name ?? "staff"}`
                    );
                    setTimeout(() => setPinSavedToast(null), 2200);
                  }}
                  onRemoveStaff={(staffId) => {
                    const target = activeHotelObj.staffList.find((x) => x.id === staffId);
                    removeHotelStaff(activeHotelObj.id, staffId);
                    setPinSavedToast(`Removed ${target?.name ?? "staff member"}`);
                    setTimeout(() => setPinSavedToast(null), 2200);
                  }}
                />
              )}

              {/* HOTEL OWNER BILLING, RATES & OWNER PIN (PIN-LOCKED IN ACCOUNT DRAWER) */}
              {accountSection === "hotel_owner" && role === "hotel" && hotelOwnerUnlocked && activeHotelObj && (() => {
                const ownerGarments = garments.filter((g) => g.hotelId === activeHotelObj.id);
                const ownerMatrixRows = buildMonthlyMatrix(
                  activeHotelObj.id,
                  hotelOwnerMonth,
                  chalans,
                  garments,
                  activeHotelObj.billingBasis
                );
                return (
                  <div className="flex flex-col gap-3.5 pb-6">
                    <div
                      className="grid grid-cols-3 p-1 rounded-full gap-1"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    >
                      {(
                        [
                          { id: "statement", label: "Statement" },
                          { id: "rates", label: `Rates (${ownerGarments.length})` },
                          { id: "pin", label: "Owner PIN" },
                        ] as const
                      ).map((sub) => {
                        const active = hotelOwnerSubTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setHotelOwnerSubTab(sub.id)}
                            className="h-8 px-2 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                            style={{
                              background: active ? "var(--mono-cta-bg)" : "transparent",
                              color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                            }}
                          >
                            {sub.label}
                          </button>
                        );
                      })}
                    </div>

                    {hotelOwnerSubTab === "statement" && (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="month"
                            value={hotelOwnerMonth}
                            onChange={(e) => setHotelOwnerMonth(e.target.value)}
                            aria-label="Statement billing month"
                            className="h-10 px-3 rounded-xl text-xs font-semibold tnum outline-none"
                            style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                          />
                          <span className="text-[11px] font-medium text-right whitespace-nowrap shrink-0" style={{ color: "var(--ink-secondary)" }}>
                            Fresh · Locked rates
                          </span>
                        </div>
                        <BinoriMatrix
                          hotel={activeHotelObj}
                          monthLabel={getMonthLabel(hotelOwnerMonth)}
                          rows={ownerMatrixRows}
                          useFullName
                        />
                      </>
                    )}

                    {hotelOwnerSubTab === "rates" && (
                      <section className="flex flex-col gap-3">
                        <div
                          className="h-10 px-3.5 rounded-xl flex items-center gap-2"
                          style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                        >
                          <Search size={15} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
                          <input
                            type="text"
                            placeholder="Search contracted garment rate"
                            value={hotelOwnerRateSearch}
                            onChange={(e) => setHotelOwnerRateSearch(e.target.value)}
                            className="w-full bg-transparent text-xs font-medium outline-none"
                          />
                          {hotelOwnerRateSearch && (
                            <button
                              type="button"
                              onClick={() => setHotelOwnerRateSearch("")}
                              aria-label="Clear rate search"
                              className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                              style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wide px-1" style={{ color: "var(--ink-secondary)" }}>
                            Contracted rate card ({ownerGarments.length} · Read-only)
                          </div>
                          <div
                            className="rounded-2xl overflow-hidden"
                            style={{
                              background: "var(--bg-elevated)",
                              border: "1px solid var(--border-hairline)",
                              boxShadow: "var(--card-float-shadow)",
                            }}
                          >
                            {ownerGarments
                              .filter((g) => !hotelOwnerRateSearch.trim() || g.name.toLowerCase().includes(hotelOwnerRateSearch.toLowerCase()))
                              .map((g, idx, arr) => {
                                const r = resolveRateForMonth(g.rates, hotelOwnerMonth);
                                return (
                                  <div
                                    key={g.id}
                                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                                    style={{
                                      borderBottom: idx < arr.length - 1 ? "1px solid var(--border-hairline)" : "none",
                                    }}
                                  >
                                    <span className="font-semibold truncate">{g.name}</span>
                                    <span className="font-bold tnum shrink-0">
                                      ₹{formatRate(r?.rate ?? 0)} / {unitLabel(r?.unit ?? "piece").replace("Per ", "")}
                                    </span>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      </section>
                    )}

                    {hotelOwnerSubTab === "pin" && (
                      <section className="flex flex-col gap-3">
                        <div
                          className="p-4 rounded-2xl flex flex-col gap-3"
                          style={{
                            background: "var(--bg-elevated)",
                            border: "1px solid var(--border-hairline)",
                            boxShadow: "var(--card-float-shadow)",
                          }}
                        >
                          <div>
                            <div className="text-sm font-bold">Change Hotel Owner PIN</div>
                            <div className="text-[11px] mt-0.5 leading-snug" style={{ color: "var(--ink-secondary)" }}>
                              Updates the 4-digit PIN used to unlock ₹ billing, hotel phone &amp; staff management
                            </div>
                          </div>
                          <div className="flex flex-col gap-2">
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              placeholder="Current 4-digit PIN"
                              value={ownerCurPin}
                              onChange={(e) => {
                                setOwnerCurPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                                setOwnerPinMsg(null);
                              }}
                              className="w-full h-10 px-3 rounded-xl text-xs font-bold tnum outline-none"
                              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="password"
                                inputMode="numeric"
                                maxLength={4}
                                placeholder="New PIN"
                                value={ownerNewPin}
                                onChange={(e) => {
                                  setOwnerNewPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                                  setOwnerPinMsg(null);
                                }}
                                className="w-full min-w-0 h-10 px-3 rounded-xl text-xs font-bold tnum outline-none"
                                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                              />
                              <input
                                type="password"
                                inputMode="numeric"
                                maxLength={4}
                                placeholder="Confirm PIN"
                                value={ownerConfirmPin}
                                onChange={(e) => {
                                  setOwnerConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                                  setOwnerPinMsg(null);
                                }}
                                className="w-full min-w-0 h-10 px-3 rounded-xl text-xs font-bold tnum outline-none"
                                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                              />
                            </div>
                          </div>
                          {ownerPinMsg && (
                            <div
                              className="text-[11px] font-semibold"
                              style={{ color: ownerPinMsg.ok ? "var(--status-green)" : "var(--edit-red)" }}
                            >
                              {ownerPinMsg.text}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (ownerCurPin !== activeHotelObj.ownerPin) {
                                setOwnerPinMsg({ ok: false, text: "Current Owner PIN is incorrect." });
                                return;
                              }
                              if (!/^\d{4}$/.test(ownerNewPin)) {
                                setOwnerPinMsg({ ok: false, text: "Enter a 4-digit numeric PIN." });
                                return;
                              }
                              if (ownerNewPin !== ownerConfirmPin) {
                                setOwnerPinMsg({ ok: false, text: "New PINs do not match." });
                                return;
                              }
                              updateHotelOwnerPin(activeHotelObj.id, ownerNewPin);
                              setOwnerCurPin("");
                              setOwnerNewPin("");
                              setOwnerConfirmPin("");
                              setOwnerPinMsg({ ok: true, text: "Hotel Owner PIN updated." });
                            }}
                            className="h-10 rounded-full text-xs font-bold text-white cursor-pointer"
                            style={{ background: "var(--blue-primary)" }}
                          >
                            Update Owner PIN
                          </button>
                        </div>
                      </section>
                    )}
                  </div>
                );
              })()}

              {/* SUB-SCREEN 2: LAUNDRY PLANT STAFF */}
              {accountSection === "laundry_staff" && role === "admin" && (
                <section
                  className="p-4 rounded-2xl flex flex-col gap-3"
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-hairline)",
                    boxShadow: "var(--card-float-shadow)",
                  }}
                >
                  <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                    Laundry floor staff have counts-only access (no ₹ billing screens).
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      placeholder="Staff name"
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                      className="h-10 px-3 rounded-xl text-xs outline-none"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    />
                    <input
                      type="tel"
                      placeholder="Phone"
                      value={newStaffPhone}
                      onChange={(e) => setNewStaffPhone(e.target.value)}
                      className="h-10 px-3 rounded-xl text-xs outline-none"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    />
                    <input
                      type="text"
                      placeholder="Role (e.g., Pickup Driver)"
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value)}
                      className="h-10 px-3 rounded-xl text-xs outline-none"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    />
                    <button
                      onClick={() => {
                        if (!newStaffName.trim()) return;
                        addLaundryStaff({
                          name: newStaffName.trim(),
                          phone: newStaffPhone.trim(),
                          roleTitle: newStaffRole.trim() || "Floor Staff",
                          pin: "1234",
                          savedSignature: newStaffName.trim(),
                          biometricEnabled: true,
                        });
                        setNewStaffName("");
                        setNewStaffPhone("");
                        setPinSavedToast("Added laundry staff member (PIN: 1234)");
                        setTimeout(() => setPinSavedToast(null), 2200);
                      }}
                      className="h-10 px-4 rounded-full text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{ background: "var(--blue-primary)" }}
                    >
                      <UserPlus size={14} />
                      <span>Add staff</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-2">
                    {laundryStaff.map((s) => (
                      <div
                        key={s.id}
                        className="px-3.5 py-3 rounded-[18px] flex items-center justify-between gap-2.5"
                        style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold truncate">{s.name}</div>
                          <div className="text-xs tnum truncate mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                            {s.roleTitle} · {s.phone || "No phone"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openSecurityModal({
                              kind: "laundry",
                              staffId: s.id,
                              name: s.name,
                              currentPhone: s.phone,
                              currentStaffPin: s.pin,
                            })
                          }
                          aria-label={`Edit PIN and phone for ${s.name}`}
                          className="h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                        >
                          <Lock size={10} />
                          <span>Edit</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* SUB-SCREEN 3: HOTEL PINS & OWNER NUMBERS */}
              {accountSection === "hotel_pins" && role === "admin" && (
                <section
                  className="p-4 rounded-[22px] backdrop-blur-md flex flex-col gap-3"
                  style={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-hairline)",
                    boxShadow: "var(--card-float-shadow)",
                  }}
                >
                  <div
                    className="h-10 px-3.5 rounded-xl flex items-center gap-2"
                    style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                  >
                    <Search size={14} className="shrink-0" style={{ color: "var(--ink-muted)" }} />
                    <input
                      type="text"
                      placeholder="Filter by hotel name or login ID"
                      value={hotelPinSearch}
                      onChange={(e) => setHotelPinSearch(e.target.value)}
                      className="w-full bg-transparent text-xs font-medium outline-none"
                    />
                    {hotelPinSearch && (
                      <button
                        type="button"
                        onClick={() => setHotelPinSearch("")}
                        aria-label="Clear hotel PIN search"
                        className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                        style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {hotels
                      .filter((h) => {
                        if (!hotelPinSearch.trim()) return true;
                        const q = hotelPinSearch.toLowerCase();
                        return (
                          h.name.toLowerCase().includes(q) ||
                          h.code.toLowerCase().includes(q) ||
                          h.shortName.toLowerCase().includes(q)
                        );
                      })
                      .map((h) => {
                        const ownerNums = h.ownerPhones?.length ? h.ownerPhones : h.phone ? [h.phone] : [];
                        return (
                          <div
                            key={h.id}
                            className="p-3.5 rounded-[20px] flex flex-col gap-2.5"
                            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                          >
                            {/* Hotel Name & Login ID */}
                            <div className="min-w-0">
                              <div className="text-sm font-bold leading-snug">{h.name}</div>
                              <div className="text-[11px] font-mono mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                                ID: {h.code}
                              </div>
                            </div>

                            {/* Owner Login Numbers + Lock Edit Button */}
                            <div className="pt-2 flex flex-col gap-1.5" style={{ borderTop: "1px solid var(--border-hairline)" }}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                                  Owner numbers ({ownerNums.length})
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSecurityModal({
                                      kind: "hotel_owner",
                                      hotelId: h.id,
                                      name: `${h.shortName} Owner`,
                                      currentPhones: ownerNums,
                                      currentOwnerPin: h.ownerPin,
                                    })
                                  }
                                  aria-label={`Edit Owner PIN and numbers for ${h.shortName}`}
                                  className="h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                  style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                                >
                                  <Lock size={11} />
                                  <span>Edit</span>
                                </button>
                              </div>

                              {ownerNums.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {ownerNums.map((ph) => (
                                    <span
                                      key={ph}
                                      className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tnum"
                                      style={{
                                        background: "var(--bg-elevated)",
                                        color: "var(--ink-primary)",
                                        border: "1px solid var(--border-hairline)",
                                      }}
                                    >
                                      {ph}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Authorized Staff Rows */}
                            {h.staffList.length > 0 && (
                              <div className="flex flex-col gap-1.5 pt-2" style={{ borderTop: "1px solid var(--border-hairline)" }}>
                                <span className="text-[11px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
                                  Staff ({h.staffList.length})
                                </span>
                                {h.staffList.map((st) => (
                                  <div key={st.id} className="flex items-center justify-between gap-2 text-xs">
                                    <div className="min-w-0 truncate">
                                      <span className="font-semibold">{st.name}</span>{" "}
                                      <span className="tnum" style={{ color: "var(--ink-secondary)" }}>
                                        ({st.phone})
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openSecurityModal({
                                          kind: "hotel_staff",
                                          hotelId: h.id,
                                          staffId: st.id,
                                          name: `${st.name} (${h.shortName})`,
                                          currentPhone: st.phone,
                                          currentStaffPin: st.pin,
                                        })
                                      }
                                      aria-label={`Edit PIN and phone for ${st.name}`}
                                      className="h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                      style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
                                    >
                                      <Lock size={10} />
                                      <span>Edit</span>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </section>
              )}

              {/* SUB-SCREEN 4: MULTI-BARRIER DELETE HOTEL PROFILE */}
              {accountSection === "delete_hotel" && role === "admin" && (() => {
                const targetDeleteHotel = hotels.find((h) => h.id === deleteTargetHotelId);
                const hChalans = targetDeleteHotel
                  ? chalans.filter((c) => c.hotelId === targetDeleteHotel.id)
                  : [];
                const hPendingBc = hChalans.reduce(
                  (sum, c) =>
                    sum +
                    c.lines.reduce(
                      (ls, l) =>
                        ls + Math.max(0, l.bfQty + l.soiledIssuedQty - l.freshReceivedQty - l.damageLostQty),
                      0
                    ),
                  0
                );
                const hRatesCount = targetDeleteHotel
                  ? garments.filter((g) => g.hotelId === targetDeleteHotel.id).length
                  : 0;
                const codeMatches = Boolean(
                  targetDeleteHotel &&
                    deleteConfirmCode.trim().toLowerCase() === targetDeleteHotel.code.toLowerCase()
                );
                const canAttemptDelete = Boolean(
                  targetDeleteHotel &&
                    codeMatches &&
                    deleteConfirmPin.length === 4 &&
                    deleteAck
                );

                return (
                  <section
                    className="p-4 rounded-2xl flex flex-col gap-3.5"
                    style={{
                      background: "var(--bg-elevated)",
                      border: "1px solid rgba(220,38,38,0.32)",
                      boxShadow: "var(--card-float-shadow)",
                    }}
                  >
                    <div
                      className="p-3 rounded-xl flex items-start gap-2.5 text-xs"
                      style={{ background: "rgba(220,38,38,0.08)", color: "var(--edit-red)" }}
                    >
                      <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                      <div className="leading-snug">
                        <strong>Permanent action:</strong> Removing a hotel deletes its profile, rate cards,
                        chalans, pending B/C records, tickets, and hotel logins.
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                        1. Choose hotel profile to remove
                      </label>
                      <select
                        value={deleteTargetHotelId}
                        onChange={(e) => {
                          setDeleteTargetHotelId(e.target.value);
                          setDeleteConfirmCode("");
                          setDeleteConfirmPin("");
                          setDeleteAck(false);
                          setDeleteError("");
                        }}
                        className="w-full h-11 px-3 rounded-xl text-xs font-semibold outline-none"
                        style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                      >
                        <option value="">Select a hotel profile...</option>
                        {hotels.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name} ({h.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    {targetDeleteHotel && (
                      <>
                        <div
                          className="p-3 rounded-xl flex flex-col gap-1.5 text-xs"
                          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                        >
                          <div className="font-bold text-sm">{targetDeleteHotel.name}</div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 tnum" style={{ color: "var(--ink-secondary)" }}>
                            <span>ID: <strong className="font-mono">{targetDeleteHotel.code}</strong></span>
                            <span>{hChalans.length} chalans</span>
                            <span>{hRatesCount} rate items</span>
                            <span>{targetDeleteHotel.staffList.length} staff</span>
                          </div>
                          {hPendingBc > 0 && (
                            <div className="text-[11px] font-bold mt-0.5 tnum" style={{ color: "var(--status-amber)" }}>
                              Warning: {hPendingBc} pcs are still pending (B/C) with laundry.
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                            2. Type the exact Hotel login ID (<span className="font-mono font-bold">{targetDeleteHotel.code}</span>)
                          </label>
                          <input
                            type="text"
                            placeholder={targetDeleteHotel.code}
                            value={deleteConfirmCode}
                            onChange={(e) => {
                              setDeleteConfirmCode(e.target.value);
                              setDeleteError("");
                            }}
                            className="w-full h-11 px-3 rounded-xl text-xs font-mono font-semibold outline-none"
                            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                            3. Re-enter Admin 4-digit Owner PIN
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            placeholder="4-digit Owner PIN"
                            value={deleteConfirmPin}
                            onChange={(e) => {
                              setDeleteConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                              setDeleteError("");
                            }}
                            className="w-full h-11 px-3 rounded-xl text-sm font-bold tnum outline-none"
                            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                          />
                        </div>

                        <label className="flex items-start gap-2.5 text-xs cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={deleteAck}
                            onChange={(e) => {
                              setDeleteAck(e.target.checked);
                              setDeleteError("");
                            }}
                            className="mt-0.5 w-4 h-4 accent-red-600 cursor-pointer"
                          />
                          <span style={{ color: "var(--ink-primary)" }}>
                            I confirm <strong>{targetDeleteHotel.name}</strong> and all of its records should be permanently deleted.
                          </span>
                        </label>

                        {deleteError && (
                          <div className="text-xs font-bold" style={{ color: "var(--edit-red)" }}>
                            {deleteError}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={!canAttemptDelete}
                          onClick={() => {
                            if (hotels.length <= 1) {
                              setDeleteError("At least 1 hotel must remain in the app.");
                              return;
                            }
                            if (!codeMatches) {
                              setDeleteError(`Login ID does not match "${targetDeleteHotel.code}".`);
                              return;
                            }
                            if (deleteConfirmPin !== adminPin) {
                              setDeleteError("Admin 4-digit Owner PIN is incorrect.");
                              return;
                            }
                            const deletedName = targetDeleteHotel.name;
                            deleteHotel(targetDeleteHotel.id);
                            setDeleteTargetHotelId("");
                            setDeleteConfirmCode("");
                            setDeleteConfirmPin("");
                            setDeleteAck(false);
                            setDeleteError("");
                            setAccountSection("menu");
                            setPinSavedToast(`Deleted hotel profile: ${deletedName}`);
                            setTimeout(() => setPinSavedToast(null), 3000);
                          }}
                          className="h-11 rounded-full text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          style={{ background: "var(--edit-red)" }}
                        >
                          <Trash2 size={14} />
                          <span>Permanently delete hotel</span>
                        </button>
                      </>
                    )}
                  </section>
                );
              })()}
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      </div>

      {/* Fixed Bottom Navigation Bar (rendered outside any overflow clip) */}
      <nav
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 h-[64px] px-2 grid backdrop-blur-xl no-print"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
          background: "var(--dock-bg)",
          borderTop: "1px solid var(--border-hairline)",
          boxShadow: "0 -6px 24px rgba(18, 28, 58, 0.06)",
        }}
      >
        {tabs.map((tab) => {
          const active = !accountOpen && tab.id === activeTab;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setAccountOpen(false);
                if (tab.id === activeTab) {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else {
                  window.scrollTo({ top: 0 });
                }
                onTabChange(tab.id);
              }}
              className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer min-w-0"
              style={{ color: active ? "var(--blue-text)" : "var(--ink-muted)" }}
            >
              <div className="relative flex items-center justify-center">
                <TabIcon name={tab.icon} active={active} />
                {tab.badge ? (
                  <span
                    className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center text-white tnum"
                    style={{ background: "var(--blue-primary)" }}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </div>
              <span className="truncate max-w-full px-1 leading-none">{tab.label}</span>
              {active && (
                <span
                  className="w-1.5 h-1.5 rounded-full mt-0.5"
                  style={{ background: "var(--blue-primary)" }}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Notifications Activity Center Modal */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] p-5 animate-sheet max-h-[85dvh] flex flex-col"
            style={{
              background: "var(--modal-bg)",
              border: "1px solid var(--border-strong)",
              boxShadow: "var(--dock-shadow)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-3.5 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                >
                  <Bell size={16} strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold m-0 leading-tight">Notifications</h3>
                  <div className="text-[11px] tnum" style={{ color: "var(--ink-secondary)" }}>
                    {unreadNotifCount > 0 ? `${unreadNotifCount} unread updates` : "All caught up"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {unreadNotifCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="h-8 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer"
                    style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close notifications"
                  className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                  style={{ background: "var(--bg-subtle)" }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex flex-col gap-2 pr-0.5">
              {visibleNotifications.length === 0 ? (
                <div
                  className="p-6 rounded-2xl text-center text-xs"
                  style={{
                    background: "var(--bg-subtle)",
                    color: "var(--ink-secondary)",
                    border: "1px solid var(--border-hairline)",
                  }}
                >
                  No activity notifications yet. Updates from chalans, handovers, and hotels will appear here.
                </div>
              ) : (
                visibleNotifications.map((n) => {
                  const isUnread = role !== null && !n.readBy.includes(role);
                  const icon =
                    n.category === "handover" ? (
                      <CheckCircle2 size={14} strokeWidth={2} />
                    ) : n.category === "hotel" ? (
                      <Building2 size={14} strokeWidth={2} />
                    ) : n.category === "billing" ? (
                      <Wallet size={14} strokeWidth={2} />
                    ) : n.category === "ticket" ? (
                      <Ticket size={14} strokeWidth={2} />
                    ) : n.category === "account" ? (
                      <UserPlus size={14} strokeWidth={2} />
                    ) : (
                      <FileText size={14} strokeWidth={2} />
                    );
                  const canNavigate = Boolean(n.chalanId || n.targetTab || n.hotelId);

                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        markNotificationRead(n.id);
                        if (canNavigate) {
                          setAccountOpen(false);
                          setNotifOpen(false);
                          onNotificationNavigate?.({
                            chalanId: n.chalanId,
                            tab: n.targetTab,
                            hotelId: n.hotelId,
                          });
                        }
                      }}
                      className="p-3 rounded-2xl flex items-start gap-2.5 text-left cursor-pointer transition-colors"
                      style={{
                        background: isUnread ? "var(--bg-elevated)" : "var(--bg-subtle)",
                        border: "1px solid var(--border-hairline)",
                      }}
                    >
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          background: isUnread ? "var(--blue-tint)" : "var(--bg-elevated)",
                          color: isUnread ? "var(--blue-text)" : "var(--ink-secondary)",
                        }}
                      >
                        {icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs truncate ${isUnread ? "font-bold" : "font-semibold"}`}
                            style={{ color: "var(--ink-primary)" }}
                          >
                            {n.title}
                          </span>
                          <span
                            className="text-[10px] shrink-0 tnum flex items-center gap-1"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            {n.createdAt}
                            {isUnread && (
                              <span
                                className="w-2 h-2 rounded-full inline-block"
                                style={{ background: "var(--blue-primary)" }}
                              />
                            )}
                          </span>
                        </div>
                        <div
                          className="text-[11px] mt-0.5 leading-snug"
                          style={{ color: "var(--ink-secondary)" }}
                        >
                          {n.message}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Screen 0.2 — Offline Sync Queue Drawer */}
      {syncOpen && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setSyncOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] p-5 animate-sheet max-h-[85dvh] overflow-y-auto"
            style={{
              background: "var(--modal-bg)",
              border: "1px solid var(--border-strong)",
              boxShadow: "var(--dock-shadow)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ClipboardList size={18} strokeWidth={1.75} style={{ color: "var(--blue-text)" }} />
                <h3 className="text-base font-bold m-0">Offline sync queue</h3>
              </div>
              <button
                onClick={() => setSyncOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: "var(--bg-subtle)" }}
              >
                <X size={16} />
              </button>
            </div>

            <div
              className="p-3.5 rounded-xl flex items-center justify-between mb-4"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <div className="flex items-center gap-2.5">
                {isOnline ? (
                  <CheckCircle2 size={18} style={{ color: "var(--status-green)" }} />
                ) : (
                  <WifiOff size={18} style={{ color: "var(--status-amber)" }} />
                )}
                <div>
                  <div className="text-sm font-semibold">
                    {isOnline ? "Online — auto-sync active" : "Offline mode — saving to device"}
                  </div>
                  <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                    {queuedCount} items waiting to upload
                  </div>
                </div>
              </div>
              <button
                onClick={toggleOnline}
                className="h-8 px-3 rounded-full text-xs font-semibold cursor-pointer"
                style={{
                  background: "var(--mono-cta-bg)",
                  color: "var(--mono-cta-ink)",
                }}
              >
                {isOnline ? "Test offline" : "Go online"}
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto flex flex-col gap-2 mb-4">
              {syncQueue.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl flex items-center justify-between text-xs"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                >
                  <div>
                    <div className="font-semibold">{item.action}</div>
                    <div style={{ color: "var(--ink-secondary)" }}>
                      {item.detail} · {item.createdAt}
                    </div>
                  </div>
                  <span
                    className="font-semibold px-2 py-0.5 rounded-full"
                    style={{
                      color: item.status === "synced" ? "var(--status-green)" : "var(--status-amber)",
                      background: "var(--bg-elevated)",
                    }}
                  >
                    {item.status === "synced" ? "Synced" : "Queued"}
                  </span>
                </div>
              ))}
            </div>

            <button
              onClick={syncNow}
              className="w-full h-11 rounded-full text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
              style={{ background: "var(--blue-primary)" }}
            >
              <RefreshCw size={15} strokeWidth={2} />
              <span>Sync now</span>
            </button>
          </div>
        </div>
      )}

      {/* Protected Security Confirmation Sheet (Requires Current PIN + Confirm PIN) */}
      {securityTarget && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setSecurityTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-[24px] p-5 animate-sheet max-h-[85dvh] overflow-y-auto"
            style={{
              background: "var(--modal-bg)",
              border: "1px solid var(--border-strong)",
              boxShadow: "var(--dock-shadow)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <h3 className="text-base font-bold m-0">
                  {securityTarget.kind === "self"
                    ? "Authorize account update"
                    : `Reset PIN · ${securityTarget.name}`}
                </h3>
                <p className="text-xs m-0 mt-0.5 leading-snug" style={{ color: "var(--ink-secondary)" }}>
                  {role === "hotel"
                    ? "Ask your Hotel Owner to authorize changes"
                    : role === "laundry"
                      ? "Ask CNC Admin to authorize changes"
                      : securityTarget.kind === "self" && role === "admin"
                        ? "Verify your current Admin PIN before updating"
                        : "Verify your Admin Owner PIN before updating"}
                </p>
              </div>
              <button
                onClick={() => setSecurityTarget(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                style={{ background: "var(--bg-subtle)" }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: "var(--blue-text)" }}>
                  {role === "hotel"
                    ? "Hotel Owner 4-digit PIN"
                    : role === "laundry"
                      ? "CNC Admin 4-digit PIN"
                      : securityTarget.kind === "self" && role === "admin"
                        ? "Current Admin 4-digit PIN"
                        : "Admin Owner 4-digit PIN"}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder={securityTarget.kind === "self" && role === "admin" ? "Current 4-digit PIN" : "Enter 4-digit Owner PIN"}
                  value={verifyCurrentPin}
                  onChange={(e) => {
                    setVerifyCurrentPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                    setSecurityError("");
                  }}
                  className="w-full h-11 px-3.5 rounded-xl text-sm font-bold tnum outline-none"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
                />
              </div>

              {(securityTarget.kind === "self" ||
                securityTarget.kind === "laundry" ||
                securityTarget.kind === "hotel_staff") && (
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                    Phone number
                  </label>
                  <input
                    type="tel"
                    value={acctPhone}
                    onChange={(e) => {
                      setAcctPhone(e.target.value);
                      setSecurityError("");
                    }}
                    className="w-full h-11 px-3.5 rounded-xl text-sm font-semibold tnum outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>
              )}
              {securityTarget.kind === "hotel_owner" && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
                      Owner login phone numbers ({acctOwnerPhones.filter((p) => p.trim()).length})
                    </label>
                    <button
                      type="button"
                      onClick={() => setAcctOwnerPhones((prev) => [...prev, ""])}
                      className="h-7 px-2.5 rounded-full text-[11px] font-bold cursor-pointer"
                      style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
                    >
                      + Add number
                    </button>
                  </div>
                  <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-0.5">
                    {acctOwnerPhones.map((val, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="tel"
                          placeholder={idx === 0 ? "Primary owner phone (required)" : `Owner phone ${idx + 1}`}
                          value={val}
                          onChange={(e) => {
                            const next = [...acctOwnerPhones];
                            next[idx] = e.target.value;
                            setAcctOwnerPhones(next);
                            setSecurityError("");
                          }}
                          className="w-full h-10 px-3.5 rounded-xl text-sm font-semibold tnum outline-none flex-1 min-w-0"
                          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                        />
                        {acctOwnerPhones.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setAcctOwnerPhones((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove owner phone row ${idx + 1}`}
                            className="w-9 h-10 rounded-xl text-sm font-bold shrink-0 cursor-pointer"
                            style={{
                              background: "var(--bg-subtle)",
                              color: "var(--ink-secondary)",
                              border: "1px solid var(--border-hairline)",
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {securityTarget.kind === "self" && role === "admin" && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 whitespace-nowrap" style={{ color: "var(--ink-secondary)" }}>
                      Admin login ID
                    </label>
                    <input
                      type="text"
                      value={acctAdminCode}
                      onChange={(e) => {
                        setAcctAdminCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                        setSecurityError("");
                      }}
                      className="w-full h-11 px-3.5 rounded-xl text-sm font-mono font-semibold outline-none"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 whitespace-nowrap" style={{ color: "var(--ink-secondary)" }}>
                      Laundry login ID
                    </label>
                    <input
                      type="text"
                      value={acctLaundryCode}
                      onChange={(e) => {
                        setAcctLaundryCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                        setSecurityError("");
                      }}
                      className="w-full h-11 px-3.5 rounded-xl text-sm font-mono font-semibold outline-none"
                      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 items-end">
                <div>
                  <label className="block text-[11px] font-semibold mb-1 whitespace-nowrap" style={{ color: "var(--ink-secondary)" }}>
                    New PIN (optional)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="Keep current"
                    value={acctPin}
                    onChange={(e) => {
                      setAcctPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                      setSecurityError("");
                    }}
                    className="w-full h-11 px-3.5 rounded-xl text-sm font-bold tnum outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1 whitespace-nowrap" style={{ color: "var(--ink-secondary)" }}>
                    Confirm new PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="Repeat PIN"
                    value={acctConfirmPin}
                    onChange={(e) => {
                      setAcctConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                      setSecurityError("");
                    }}
                    className="w-full h-11 px-3 rounded-xl text-sm font-bold tnum outline-none"
                    style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                  />
                </div>
              </div>

              {securityError && (
                <div className="text-xs font-bold" style={{ color: "var(--edit-red)" }}>
                  {securityError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSecurityTarget(null)}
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
                  onClick={() => {
                    const orgOwnerPin =
                      role === "hotel"
                        ? hotels.find((h) => h.id === activeHotelId)?.ownerPin ?? adminPin
                        : adminPin;
                    if (verifyCurrentPin !== orgOwnerPin) {
                      setSecurityError(
                        securityTarget.kind === "self" && role === "admin"
                          ? "Current Admin 4-digit PIN is incorrect."
                          : "Organization Owner PIN is incorrect."
                      );
                      return;
                    }
                    const changingPin = Boolean(acctPin || acctConfirmPin);
                    if (changingPin && acctPin.length !== 4) {
                      setSecurityError("New PIN must be exactly 4 digits.");
                      return;
                    }
                    if (changingPin && acctPin !== acctConfirmPin) {
                      setSecurityError("New PIN and Confirm PIN do not match.");
                      return;
                    }

                    if (securityTarget.kind === "self") {
                      if (acctPhone.replace(/\D/g, "").length < 10) {
                        setSecurityError("Enter a valid 10-digit phone number.");
                        return;
                      }
                      if (role === "admin") {
                        const cleanAdminCode = acctAdminCode.trim().replace(/^_+|_+$/g, "");
                        const cleanLaundryCode = acctLaundryCode.trim().replace(/^_+|_+$/g, "");
                        if (cleanAdminCode.length < 3 || cleanLaundryCode.length < 3) {
                          setSecurityError("Admin and Laundry login IDs must be at least 3 characters.");
                          return;
                        }
                        if (cleanAdminCode === cleanLaundryCode) {
                          setSecurityError("Admin login ID and Laundry login ID must be different.");
                          return;
                        }
                        if (
                          hotels.some(
                            (h) =>
                              h.code.toLowerCase() === cleanAdminCode ||
                              h.code.toLowerCase() === cleanLaundryCode
                          )
                        ) {
                          setSecurityError("Login ID cannot match an existing hotel code.");
                          return;
                        }
                      }
                      updateAccountSettings({
                        phone: acctPhone.trim(),
                        pin: changingPin ? acctPin : undefined,
                        adminLoginCode:
                          role === "admin" ? acctAdminCode.trim().replace(/^_+|_+$/g, "") : undefined,
                        laundryLoginCode:
                          role === "admin" ? acctLaundryCode.trim().replace(/^_+|_+$/g, "") : undefined,
                      });
                      setAcctSaved(true);
                      setPinSavedToast(changingPin ? "Account PIN & credentials updated." : "Account details updated.");
                    } else if (securityTarget.kind === "laundry") {
                      if (acctPhone.replace(/\D/g, "").length < 10) {
                        setSecurityError("Enter a valid 10-digit phone number.");
                        return;
                      }
                      updateLaundryStaffPin(
                        securityTarget.staffId,
                        changingPin ? acctPin : securityTarget.currentStaffPin,
                        acctPhone.trim()
                      );
                      setPinSavedToast(changingPin ? `Reset PIN & phone for ${securityTarget.name}.` : `Updated phone for ${securityTarget.name}.`);
                    } else if (securityTarget.kind === "hotel_owner") {
                      const cleanPhones = acctOwnerPhones.map((p) => p.trim()).filter(Boolean);
                      if (cleanPhones.length === 0) {
                        setSecurityError("At least 1 primary owner phone is required.");
                        return;
                      }
                      if (cleanPhones.some((p) => p.replace(/\D/g, "").length < 10)) {
                        setSecurityError("Each owner phone number must have at least 10 digits.");
                        return;
                      }
                      if (changingPin) {
                        updateHotelOwnerPin(securityTarget.hotelId, acctPin);
                      }
                      updateHotelOwnerPhones(securityTarget.hotelId, cleanPhones);
                      setPinSavedToast(changingPin ? `Reset Owner PIN & phones for ${securityTarget.name}.` : `Updated owner phones for ${securityTarget.name}.`);
                    } else {
                      if (acctPhone.replace(/\D/g, "").length < 10) {
                        setSecurityError("Enter a valid 10-digit phone number.");
                        return;
                      }
                      setHotelStaffPin(
                        securityTarget.hotelId,
                        securityTarget.staffId,
                        changingPin ? acctPin : securityTarget.currentStaffPin,
                        acctPhone.trim()
                      );
                      setPinSavedToast(changingPin ? `Reset PIN & phone for ${securityTarget.name}.` : `Updated phone for ${securityTarget.name}.`);
                    }
                    setSecurityTarget(null);
                    setTimeout(() => setPinSavedToast(null), 2500);
                  }}
                  className="h-11 rounded-full text-xs font-bold text-white cursor-pointer"
                  style={{ background: "var(--blue-primary)" }}
                >
                  Confirm Update
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Security Vault PIN Unlock Modal */}
      {vaultPendingSection && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setVaultPendingSection(null)}
        >
          <div
            className="w-full max-w-sm rounded-[24px] p-5 animate-sheet flex flex-col gap-3.5 max-h-[85dvh] overflow-y-auto"
            style={{
              background: "var(--modal-bg)",
              border: "1px solid var(--border-strong)",
              boxShadow: "var(--dock-shadow)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    background:
                      vaultPendingSection === "delete_hotel"
                        ? "rgba(220,38,38,0.10)"
                        : "var(--blue-tint)",
                    color:
                      vaultPendingSection === "delete_hotel"
                        ? "var(--edit-red)"
                        : "var(--blue-text)",
                  }}
                >
                  <Lock size={16} strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold m-0 leading-tight">
                    {role === "hotel" ? "Verify Hotel Owner PIN" : "Verify Admin PIN"}
                  </h3>
                  <p className="text-[11px] m-0 mt-0.5 truncate" style={{ color: "var(--ink-secondary)" }}>
                    {vaultPendingSection === "hotel_owner"
                      ? "Unlock monthly ₹ statement & rates (demo: 1234)"
                      : vaultPendingSection === "my_security"
                        ? "Unlock Login & PINs"
                        : vaultPendingSection === "laundry_staff"
                          ? "Unlock Laundry plant staff"
                          : vaultPendingSection === "hotel_pins"
                            ? "Unlock Hotel PINs & numbers"
                            : "Unlock Delete hotel profile"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVaultPendingSection(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                style={{ background: "var(--bg-subtle)" }}
                aria-label="Close PIN prompt"
              >
                <X size={15} />
              </button>
            </div>

            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              placeholder="Enter 4-digit Owner PIN"
              value={vaultPinEntry}
              onChange={(e) => {
                setVaultPinEntry(e.target.value.replace(/\D/g, "").slice(0, 4));
                setVaultPinError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && vaultPinEntry.length === 4) {
                  submitVaultPin();
                }
              }}
              className="w-full h-11 px-3.5 rounded-xl text-sm font-bold tnum outline-none"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
            />

            {vaultPinError && (
              <div className="text-xs font-bold" style={{ color: "var(--edit-red)" }}>
                {vaultPinError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVaultPendingSection(null)}
                className="h-10 rounded-full text-xs font-bold cursor-pointer"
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
                disabled={vaultPinEntry.length !== 4}
                onClick={submitVaultPin}
                className="h-10 rounded-full text-xs font-bold text-white cursor-pointer disabled:opacity-45"
                style={{
                  background:
                    vaultPendingSection === "delete_hotel"
                      ? "var(--edit-red)"
                      : "var(--blue-primary)",
                }}
              >
                Unlock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {confirmLogout && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setConfirmLogout(false)}
        >
          <div
            className="w-full max-w-sm rounded-[24px] p-5 animate-sheet flex flex-col gap-4 max-h-[85dvh] overflow-y-auto"
            style={{
              background: "var(--modal-bg)",
              border: "1px solid var(--border-strong)",
              boxShadow: "var(--dock-shadow)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold m-0">Sign out of {identityLabel}?</h3>
              <p className="text-xs m-0 mt-1" style={{ color: "var(--ink-secondary)" }}>
                You will need your phone number and PIN (or Admin credentials) to sign back in.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmLogout(false)}
                className="h-10 rounded-full text-xs font-bold cursor-pointer"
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
                onClick={() => {
                  setConfirmLogout(false);
                  setAccountOpen(false);
                  logout();
                }}
                className="h-10 rounded-full text-xs font-bold text-white cursor-pointer"
                style={{ background: "var(--edit-red)" }}
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Hotel Onboarding QR Card Modal */}
      {hotelQROpen && activeHotelObj && (
        <HotelQRModal hotel={activeHotelObj} onClose={() => setHotelQROpen(false)} />
      )}
    </>
  );
}
