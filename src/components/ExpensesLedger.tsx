"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Droplet,
  FileSpreadsheet,
  Flame,
  Fuel,
  Home,
  MoreHorizontal,
  Plus,
  Printer,
  SprayCan,
  Trash2,
  User,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ExpenseCategory, ExpenseItem } from "@/types/laundry";
import { formatChalanDateRange, formatINR, formatShortDate, getMonthLabel } from "@/lib/calc";
import { exportExpensesCSV, exportExpensesExcel } from "@/lib/export";

const EXPENSE_CATEGORY_ITEMS: { id: ExpenseCategory; Icon: typeof Fuel }[] = [
  { id: "Petrol/Diesel", Icon: Fuel },
  { id: "Gas", Icon: Flame },
  { id: "Electricity", Icon: Zap },
  { id: "Detergent", Icon: SprayCan },
  { id: "Water", Icon: Droplet },
  { id: "Salary", Icon: User },
  { id: "Repair", Icon: Wrench },
  { id: "Rent", Icon: Home },
  { id: "Other", Icon: MoreHorizontal },
];

const EXPENSE_ICON_MAP = Object.fromEntries(
  EXPENSE_CATEGORY_ITEMS.map((item) => [item.id, item.Icon])
) as Record<ExpenseCategory, typeof Fuel>;

const EXPENSE_CATEGORIES: ExpenseCategory[] = EXPENSE_CATEGORY_ITEMS.map((i) => i.id);

interface ExpensesLedgerProps {
  addedByName: string;
  canDelete?: boolean;
  openAddSignal?: number;
  onClose?: () => void;
}

/**
 * Plant & driver expense tracker accessible cleanly from Admin & Laundry roles.
 */
export function ExpensesLedger({ addedByName, canDelete = false, openAddSignal = 0, onClose }: ExpensesLedgerProps) {
  const { expenses, addExpense, toggleExpensePaid, deleteExpense } = useApp();
  const [periodMode, setPeriodMode] = useState<"all" | "month" | "custom">("all");
  const [selectedMonth, setSelectedMonth] = useState("2026-12");
  const [fromDate, setFromDate] = useState("2026-12-01");
  const [toDate, setToDate] = useState("2026-12-07");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DUE">("ALL");
  const [catFilter, setCatFilter] = useState<"ALL" | ExpenseCategory>("ALL");
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  useEffect(() => {
    if (openAddSignal > 0) setAddOpen(true);
  }, [openAddSignal]);

  const [category, setCategory] = useState<ExpenseCategory>("Petrol/Diesel");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState("2026-12-07");
  const [paid, setPaid] = useState(true);

  const safeFrom = fromDate <= toDate ? fromDate : toDate;
  const safeTo = toDate >= fromDate ? toDate : fromDate;

  const periodExpenses = expenses.filter((e) => {
    if (periodMode === "month") return e.date.startsWith(selectedMonth);
    if (periodMode === "custom") return e.date >= safeFrom && e.date <= safeTo;
    return true;
  });

  const filtered = periodExpenses.filter((e) => {
    if (statusFilter === "DUE" && e.paid) return false;
    if (catFilter !== "ALL" && e.category !== catFilter) return false;
    return true;
  });

  const displayPeriodLabel =
    periodMode === "month"
      ? getMonthLabel(selectedMonth)
      : periodMode === "custom"
        ? formatChalanDateRange([safeFrom, safeTo])
        : "All time";
  const exportPeriodLabel =
    periodMode === "all" ? "All_Time" : displayPeriodLabel;

  const selectedExpense: ExpenseItem | undefined = expenses.find((e) => e.id === selectedExpenseId);

  const totalMonth = periodExpenses.reduce((s, e) => s + e.amount, 0);
  const dueTotal = periodExpenses.filter((e) => !e.paid).reduce((s, e) => s + e.amount, 0);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Header Row: Title + Subtitle + Compact Export Menu + Primary Add CTA */}
      <div className="flex items-center justify-between gap-2 no-print">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold tracking-tight m-0 truncate">Expenses</h1>
          <p className="text-xs m-0 mt-0.5 truncate tnum" style={{ color: "var(--ink-secondary)" }}>
            {filtered.length} {filtered.length === 1 ? "entry" : "entries"} · {formatINR(dueTotal)} due
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              aria-expanded={exportMenuOpen}
              aria-label="Export expenses"
              className="h-9 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
              style={{
                background: "var(--bg-elevated)",
                color: "var(--ink-primary)",
                border: "1px solid var(--border-hairline)",
                boxShadow: "var(--card-float-shadow)",
              }}
            >
              <Download size={13} strokeWidth={2} />
              <span>Export</span>
              <ChevronDown size={12} style={{ color: "var(--ink-muted)" }} />
            </button>

            {exportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setExportMenuOpen(false)}
                />
                <div
                  className="absolute right-0 mt-2 w-48 rounded-2xl p-1.5 z-40 flex flex-col gap-0.5 backdrop-blur-xl"
                  style={{
                    background: "var(--dock-bg)",
                    border: "1px solid var(--border-strong)",
                    boxShadow: "var(--dock-shadow)",
                  }}
                >
                  <div
                    className="px-2.5 py-1.5 text-[10px] font-semibold truncate"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {displayPeriodLabel} · {filtered.length}{" "}
                    {filtered.length === 1 ? "entry" : "entries"}
                  </div>
                  <button
                    type="button"
                    disabled={filtered.length === 0}
                    onClick={() => {
                      setExportMenuOpen(false);
                      window.print();
                    }}
                    className="h-9 px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-left cursor-pointer disabled:opacity-40 hover:bg-black/5"
                  >
                    <Printer size={14} style={{ color: "var(--ink-secondary)" }} />
                    <span>PDF Statement</span>
                  </button>
                  <button
                    type="button"
                    disabled={filtered.length === 0}
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportExpensesExcel(filtered, exportPeriodLabel);
                    }}
                    className="h-9 px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-left cursor-pointer disabled:opacity-40 hover:bg-black/5"
                  >
                    <FileSpreadsheet size={14} style={{ color: "var(--status-green)" }} />
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    disabled={filtered.length === 0}
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportExpensesCSV(filtered, exportPeriodLabel);
                    }}
                    className="h-9 px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-left cursor-pointer disabled:opacity-40 hover:bg-black/5"
                  >
                    <Download size={14} style={{ color: "var(--blue-text)" }} />
                    <span>CSV (.csv)</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            onClick={() => setAddOpen((v) => !v)}
            className="h-9 px-3.5 rounded-full text-xs font-bold text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
            style={{ background: "var(--blue-primary)" }}
          >
            <Plus size={14} strokeWidth={2.3} />
            <span>Add</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
              style={{ background: "var(--bg-subtle)" }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Unified Frosted Hero Card: Period Selector + Inline Scope + Total / Due */}
      <div
        className="rounded-[22px] p-4 flex flex-col gap-3.5 backdrop-blur-md no-print"
        style={{
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-hairline)",
          boxShadow: "var(--card-float-shadow)",
        }}
      >
        {/* Period Pill Switch */}
        <div
          className="grid grid-cols-3 p-1 rounded-full gap-1"
          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
        >
          {(
            [
              { id: "all", label: "All time" },
              { id: "month", label: "Month" },
              { id: "custom", label: "Custom" },
            ] as const
          ).map((p) => {
            const active = periodMode === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodMode(p.id)}
                className="h-8 px-3 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                style={{
                  background: active ? "var(--mono-cta-bg)" : "transparent",
                  color: active ? "var(--mono-cta-ink)" : "var(--ink-secondary)",
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Single Non-Redundant Scope Bar */}
        {periodMode === "all" && (
          <div className="flex items-center justify-between text-xs px-0.5">
            <span className="font-medium" style={{ color: "var(--ink-secondary)" }}>
              All recorded dates
            </span>
            <span
              className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full tnum"
              style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
            >
              {periodExpenses.length} {periodExpenses.length === 1 ? "entry" : "entries"}
            </span>
          </div>
        )}

        {periodMode === "month" && (
          <div className="flex items-center justify-between gap-2">
            <label
              className="relative h-9 px-3 rounded-xl inline-flex items-center gap-2 text-xs font-semibold cursor-pointer"
              style={{
                background: "var(--bg-subtle)",
                border: "1px solid var(--border-hairline)",
                color: "var(--ink-primary)",
              }}
            >
              <Calendar size={14} style={{ color: "var(--blue-text)" }} />
              <span>{getMonthLabel(selectedMonth)}</span>
              <ChevronDown size={13} style={{ color: "var(--ink-muted)" }} />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Expense month"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
            <span
              className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full tnum shrink-0"
              style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
            >
              {periodExpenses.length} {periodExpenses.length === 1 ? "entry" : "entries"}
            </span>
          </div>
        )}

        {periodMode === "custom" && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="Expense from date"
                className="h-9 px-2.5 rounded-xl text-xs font-semibold tnum outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="Expense to date"
                className="h-9 px-2.5 rounded-xl text-xs font-semibold tnum outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />
            </div>
            <div className="flex items-center justify-between text-xs px-0.5">
              <span className="font-medium truncate" style={{ color: "var(--ink-secondary)" }}>
                {displayPeriodLabel}
              </span>
              <span
                className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full tnum shrink-0"
                style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
              >
                {periodExpenses.length} {periodExpenses.length === 1 ? "entry" : "entries"}
              </span>
            </div>
          </div>
        )}

        <div className="h-px w-full" style={{ background: "var(--border-hairline)" }} />

        {/* Editorial Hero Figures */}
        <div className="flex items-end justify-between gap-4 tnum">
          <div>
            <div className="text-[11px] font-medium" style={{ color: "var(--ink-secondary)" }}>
              Total expenses
            </div>
            <div
              className="text-[30px] font-bold tracking-tight leading-none mt-1.5"
              style={{ color: "var(--ink-primary)" }}
            >
              {formatINR(totalMonth, 0)}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium" style={{ color: "var(--ink-secondary)" }}>
              Unpaid / Due
            </div>
            <div
              className="text-[22px] font-bold tracking-tight leading-none mt-1.5"
              style={{ color: dueTotal > 0 ? "var(--status-amber)" : "var(--status-green)" }}
            >
              {formatINR(dueTotal, 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Print-Only PDF Statement Table */}
      <div className="hidden print:block p-4 bg-white text-black">
        <h2 className="text-lg font-bold m-0">Concept N Contact Laundry — Expenses Report</h2>
        <p className="text-xs mt-1 mb-4">
          Period: {displayPeriodLabel} · Total: {formatINR(totalMonth, 0)} · Unpaid / Due: {formatINR(dueTotal, 0)}
        </p>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-gray-400">
              <th className="py-1.5 text-left">Date</th>
              <th className="py-1.5 text-left">Category</th>
              <th className="py-1.5 text-left">Description</th>
              <th className="py-1.5 text-left">Added by</th>
              <th className="py-1.5 text-left">Status</th>
              <th className="py-1.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((exp) => (
              <tr key={exp.id} className="border-b border-gray-200">
                <td className="py-1.5">{formatShortDate(exp.date)}</td>
                <td className="py-1.5 font-semibold">{exp.category}</td>
                <td className="py-1.5">{exp.note}</td>
                <td className="py-1.5">{exp.addedBy}</td>
                <td className="py-1.5">{exp.paid ? "Paid" : "Due"}</td>
                <td className="py-1.5 text-right font-bold">{formatINR(exp.amount, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {addOpen && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
          onClick={() => setAddOpen(false)}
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
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-lg font-bold m-0">Add expense</h3>
              <button
                onClick={() => setAddOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: "var(--bg-subtle)" }}
              >
                <X size={16} />
              </button>
            </div>

            {/* 3x3 1-Tap Category Icon Grid */}
            <div className="grid grid-cols-3 gap-2 mb-4">
              {EXPENSE_CATEGORY_ITEMS.map(({ id, Icon }) => {
                const active = category === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCategory(id)}
                    className="py-3 px-2 rounded-2xl flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.97]"
                    style={{
                      background: active ? "var(--blue-tint)" : "var(--bg-subtle)",
                      border: active ? "1.5px solid var(--blue-primary)" : "1px solid var(--border-hairline)",
                    }}
                  >
                    <Icon size={20} strokeWidth={1.85} style={{ color: "var(--blue-text)" }} />
                    <span
                      className="text-xs font-semibold leading-tight"
                      style={{ color: active ? "var(--blue-text)" : "var(--ink-primary)" }}
                    >
                      {id}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2.5">
              <input
                type="number"
                placeholder="Amount (₹)"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl text-sm font-bold tnum outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />

              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl text-sm font-semibold tnum outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />

              <input
                type="text"
                placeholder="Note (e.g., Van fuel, detergent drum)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl text-xs outline-none"
                style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
              />

              <div className="flex items-center justify-between gap-2 pt-2">
                <div
                  className="inline-grid grid-cols-2 p-1 rounded-full gap-0.5 shrink-0"
                  style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
                >
                  {(
                    [
                      { val: true, label: "Paid" },
                      { val: false, label: "Unpaid" },
                    ] as const
                  ).map((opt) => {
                    const active = paid === opt.val;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setPaid(opt.val)}
                        className="h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          background: active
                            ? opt.val
                              ? "rgba(22, 163, 74, 0.14)"
                              : "rgba(217, 119, 6, 0.16)"
                            : "transparent",
                          color: active
                            ? opt.val
                              ? "var(--status-green)"
                              : "var(--status-amber)"
                            : "var(--ink-secondary)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => {
                    const num = parseFloat(amount || "0");
                    if (!Number.isFinite(num) || num <= 0) return;
                    addExpense({
                      date,
                      category,
                      amount: Math.round(num),
                      note: note.trim() || category,
                      paid,
                      addedBy: addedByName,
                    });
                    setAmount("");
                    setNote("");
                    setAddOpen(false);
                  }}
                  className="h-10 px-6 rounded-full text-xs font-bold text-white cursor-pointer active:scale-[0.98]"
                  style={{ background: "var(--blue-primary)" }}
                >
                  Save expense
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact Pill Filter Strip */}
      <div className="flex items-center justify-between gap-2 no-print">
        <div
          className="inline-grid grid-cols-2 p-1 rounded-full gap-1 shrink-0"
          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
        >
          {(
            [
              { id: "ALL", label: "All" },
              { id: "DUE", label: "Due only" },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id)}
                className="h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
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

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as "ALL" | ExpenseCategory)}
          aria-label="Filter expense category"
          className="h-10 px-3 rounded-xl text-xs font-semibold outline-none max-w-[165px]"
          style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hairline)" }}
        >
          <option value="ALL">All categories</option>
          {EXPENSE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Unified Bank-Passbook Ledger Card */}
      <div className="no-print">
        {filtered.length === 0 ? (
          <div
            className="p-6 rounded-2xl text-center text-xs"
            style={{
              background: "var(--bg-elevated)",
              color: "var(--ink-secondary)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            No matching expenses recorded.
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
            {filtered.map((exp, idx) => {
              const CatIcon = EXPENSE_ICON_MAP[exp.category] ?? MoreHorizontal;
              const statusBg = exp.paid ? "rgba(22, 163, 74, 0.12)" : "rgba(217, 119, 6, 0.14)";
              const statusColor = exp.paid ? "var(--status-green)" : "var(--status-amber)";
              return (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    setSelectedExpenseId(exp.id);
                  }}
                  className="w-full px-3.5 py-3 flex items-center gap-3 text-left cursor-pointer active:bg-black/[0.02] transition-colors"
                  style={{
                    borderBottom: idx < filtered.length - 1 ? "1px solid var(--border-hairline)" : "none",
                  }}
                >
                  <div
                    className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0"
                    style={{ background: statusBg, color: statusColor }}
                  >
                    <CatIcon size={16} strokeWidth={2} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[13.5px] font-bold truncate">{exp.category}</span>
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                          style={{
                            background: exp.paid ? "rgba(22, 163, 74, 0.12)" : "rgba(217, 119, 6, 0.14)",
                            color: exp.paid ? "var(--status-green)" : "var(--status-amber)",
                          }}
                        >
                          {exp.paid ? "Paid" : "Due"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-sm font-bold tnum">{formatINR(exp.amount, 0)}</span>
                        <ChevronRight size={14} style={{ color: "var(--ink-muted)" }} />
                      </div>
                    </div>

                    <div className="text-[11.5px] truncate mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                      {formatShortDate(exp.date)} · {exp.note} · {exp.addedBy}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Expense Detail Modal */}
      {selectedExpense && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
          onClick={() => setSelectedExpenseId(null)}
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
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold m-0">{selectedExpense.category}</h3>
                  <span
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                    style={{
                      background: selectedExpense.paid ? "rgba(22, 163, 74, 0.12)" : "rgba(217, 119, 6, 0.14)",
                      color: selectedExpense.paid ? "var(--status-green)" : "var(--status-amber)",
                    }}
                  >
                    {selectedExpense.paid ? "Paid" : "Due"}
                  </span>
                </div>
                <div className="text-2xl font-bold tnum mt-1" style={{ color: "var(--blue-text)" }}>
                  {formatINR(selectedExpense.amount, 0)}
                </div>
              </div>

              <button
                onClick={() => setSelectedExpenseId(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: "var(--bg-subtle)" }}
              >
                <X size={16} />
              </button>
            </div>

            <div
              className="p-3.5 rounded-2xl flex flex-col gap-2.5 mb-4 text-xs"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5" style={{ color: "var(--ink-secondary)" }}>
                  <Calendar size={13} />
                  <span>Date added</span>
                </span>
                <span className="font-bold tnum">{formatShortDate(selectedExpense.date)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5" style={{ color: "var(--ink-secondary)" }}>
                  <User size={13} />
                  <span>Added by</span>
                </span>
                <span className="font-bold">{selectedExpense.addedBy}</span>
              </div>
              <div className="pt-2" style={{ borderTop: "1px solid var(--border-hairline)" }}>
                <div className="text-[11px] font-semibold mb-1" style={{ color: "var(--ink-secondary)" }}>
                  Full description
                </div>
                <div className="text-sm leading-relaxed" style={{ color: "var(--ink-primary)" }}>
                  {selectedExpense.note}
                </div>
              </div>
            </div>

            {confirmDelete ? (
              <div
                className="p-3.5 rounded-2xl flex flex-col gap-2.5"
                style={{
                  background: "rgba(220, 38, 38, 0.08)",
                  border: "1px solid rgba(220, 38, 38, 0.25)",
                }}
              >
                <div className="text-xs font-bold" style={{ color: "var(--edit-red)" }}>
                  Delete {selectedExpense.category} ({formatINR(selectedExpense.amount, 0)})? This cannot be undone.
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setConfirmDelete(false)}
                    className="h-10 rounded-full text-xs font-bold cursor-pointer"
                    style={{
                      background: "var(--bg-elevated)",
                      color: "var(--ink-primary)",
                      border: "1px solid var(--border-hairline)",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      deleteExpense(selectedExpense.id);
                      setConfirmDelete(false);
                      setSelectedExpenseId(null);
                    }}
                    className="h-10 rounded-full text-xs font-bold text-white cursor-pointer"
                    style={{ background: "var(--edit-red)" }}
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            ) : (
              <div className={`grid ${canDelete ? "grid-cols-2" : "grid-cols-1"} gap-2`}>
                <button
                  onClick={() => toggleExpensePaid(selectedExpense.id)}
                  className="h-11 rounded-full text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ background: "var(--blue-primary)" }}
                >
                  <CheckCircle2 size={15} />
                  <span>{selectedExpense.paid ? "Mark as Due" : "Mark as Paid"}</span>
                </button>
                {canDelete && (
                  <button
                    onClick={() => setConfirmDelete(true)}
                    className="h-11 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      background: "rgba(220, 38, 38, 0.12)",
                      color: "var(--edit-red)",
                    }}
                  >
                    <Trash2 size={14} />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
