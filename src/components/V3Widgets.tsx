"use client";

import React, { useState } from "react";
import { Sparkles, ChevronRight } from "lucide-react";

/**
 * Centered editorial hero KPI matching FinovAi & Mobile App Ui V3 references.
 */
export function EditorialHeroKPI({
  subtitle,
  value,
  rightAdornment,
  secondaryLine,
  onSecondaryClick,
  pillText,
  onPillClick,
}: {
  subtitle: string;
  value: string;
  rightAdornment?: React.ReactNode;
  secondaryLine?: string;
  onSecondaryClick?: () => void;
  pillText: React.ReactNode;
  onPillClick?: () => void;
}) {
  return (
    <div className="flex flex-col items-center text-center pt-1 pb-1">
      <div className="text-xs font-medium tracking-wide" style={{ color: "var(--ink-secondary)" }}>
        {subtitle}
      </div>
      <div className="inline-flex items-center justify-center gap-2 mt-1.5">
        <div
          className="text-[40px] sm:text-[44px] font-bold tracking-tight tnum leading-none"
          style={{ color: "var(--ink-primary)" }}
        >
          {value}
        </div>
        {rightAdornment}
      </div>
      {secondaryLine &&
        (onSecondaryClick ? (
          <button
            type="button"
            onClick={onSecondaryClick}
            className="mt-1.5 text-[11px] font-medium tnum cursor-pointer hover:opacity-80 transition-opacity"
            style={{ color: "var(--ink-secondary)" }}
          >
            {secondaryLine}
          </button>
        ) : (
          <div
            className="mt-1.5 text-[11px] font-medium tnum"
            style={{ color: "var(--ink-secondary)" }}
          >
            {secondaryLine}
          </div>
        ))}
      <button
        type="button"
        onClick={onPillClick}
        className={`${secondaryLine ? "mt-2.5" : "mt-3"} px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer backdrop-blur-sm transition-transform active:scale-[0.98]`}
        style={{
          background: "var(--blue-tint)",
          color: "var(--blue-text)",
          border: "1px solid var(--border-hairline)",
        }}
      >
        <span>{pillText}</span>
        {onPillClick && <ChevronRight size={12} />}
      </button>
    </div>
  );
}

/**
 * 4-up compact squircle/circle quick-action dock under the centered Hero KPI.
 */
export interface DockActionItem {
  label: string;
  icon: React.ReactNode;
  tone: "dark" | "sky" | "frost";
  onClick: () => void;
}

export function FourUpActionDock({ actions }: { actions: DockActionItem[] }) {
  const isTwoUp = actions.length <= 2;
  return (
    <div
      className={`grid mx-auto w-full ${isTwoUp ? "gap-4 max-w-[272px]" : "gap-2.5 sm:gap-3 max-w-md"}`}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, actions.length)}, minmax(0, 1fr))` }}
    >
      {actions.map((a) => {
        const bg =
          a.tone === "dark"
            ? "var(--action-dark-bg)"
            : a.tone === "sky"
              ? "var(--action-sky-bg)"
              : "var(--bg-elevated)";
        const ink =
          a.tone === "dark"
            ? "var(--action-dark-ink)"
            : a.tone === "sky"
              ? "var(--action-sky-ink)"
              : "var(--ink-primary)";
        return (
          <button
            key={a.label}
            type="button"
            onClick={a.onClick}
            className="flex flex-col items-center gap-1.5 cursor-pointer group active:scale-[0.96] transition-transform"
          >
            <div
              className={`w-full ${isTwoUp ? "h-[54px] rounded-full" : "h-[58px] rounded-[20px]"} flex items-center justify-center backdrop-blur-sm`}
              style={{
                background: bg,
                color: ink,
                border: a.tone === "frost" ? "1px solid var(--border-hairline)" : "none",
                boxShadow: "var(--card-float-shadow)",
              }}
            >
              {a.icon}
            </div>
            <span
              className="text-[11px] font-semibold leading-tight text-center truncate max-w-full"
              style={{ color: "var(--ink-primary)" }}
            >
              {a.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Smart editorial insight / action banner mirroring FinovAi's report pill card.
 */
export function InsightPromptBanner({
  message,
  ctaLabel,
  onClick,
}: {
  message: string;
  ctaLabel: string;
  onClick: () => void;
}) {
  return (
    <div
      className="rounded-[22px] p-3.5 pl-4 flex items-center justify-between gap-3 backdrop-blur-md"
      style={{
        background: "var(--bg-elevated)",
        border: "1px solid var(--border-hairline)",
        boxShadow: "var(--card-float-shadow)",
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: "var(--blue-tint)", color: "var(--blue-text)" }}
        >
          <Sparkles size={15} />
        </div>
        <div className="text-xs font-medium leading-snug line-clamp-2" style={{ color: "var(--ink-secondary)" }}>
          {message}
        </div>
      </div>
      <button
        type="button"
        onClick={onClick}
        className="h-9 px-3.5 rounded-full text-xs font-bold shrink-0 cursor-pointer active:scale-[0.97]"
        style={{
          background: "var(--mono-cta-bg)",
          color: "var(--mono-cta-ink)",
        }}
      >
        {ctaLabel}
      </button>
    </div>
  );
}

/**
 * Smooth editorial bar trend chart highlighting peak / tapped period.
 */
export function BarTrendChart({
  data,
}: {
  data: { label: string; value: number }[];
}) {
  let maxVal = 1;
  let peakIdx = 0;
  for (let i = 0; i < data.length; i++) {
    if (data[i].value > maxVal) {
      maxVal = data[i].value;
      peakIdx = i;
    }
  }
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const activeIdx = selectedIdx !== null && selectedIdx < data.length ? selectedIdx : peakIdx;
  const scrollable = data.length > 8;

  return (
    <div className={`w-full pt-3 ${scrollable ? "overflow-x-auto pb-1" : ""}`}>
      <div
        className="flex items-end justify-between gap-2 h-[132px] px-1"
        style={scrollable ? { minWidth: `${data.length * 44}px` } : undefined}
      >
        {data.map((d, idx) => {
          const isActive = idx === activeIdx;
          const pct = d.value === 0 ? 4 : Math.max(10, Math.round((d.value / maxVal) * 100));
          return (
            <button
              key={d.label}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer group focus:outline-none min-w-[34px]"
            >
              <span
                className={`text-[10px] font-bold tnum px-1.5 py-0.5 rounded-full leading-none transition-colors ${
                  isActive ? "text-white" : ""
                }`}
                style={{
                  background: isActive ? "var(--blue-primary)" : "transparent",
                  color: isActive ? "#FFFFFF" : "var(--ink-muted)",
                }}
              >
                {d.value.toLocaleString("en-IN")}
              </span>
              <div className="w-full flex-1 flex items-end justify-center px-0.5">
                <div
                  className="w-full max-w-[30px] rounded-t-xl rounded-b-md transition-all duration-200 group-hover:opacity-90"
                  style={{
                    height: `${pct}%`,
                    background: isActive ? "var(--blue-primary)" : "var(--blue-tint)",
                    border: isActive ? "none" : "1px solid var(--border-hairline)",
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
      <div
        className="flex items-center justify-between gap-2 px-1 pt-2 text-[10px] font-semibold"
        style={{
          color: "var(--ink-secondary)",
          ...(scrollable ? { minWidth: `${data.length * 44}px` } : {}),
        }}
      >
        {data.map((d, idx) => (
          <span
            key={d.label}
            className="flex-1 text-center truncate min-w-[34px]"
            style={{ color: idx === activeIdx ? "var(--blue-text)" : "var(--ink-secondary)" }}
          >
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Smooth spline SVG area trend chart matching FinovAi's Analytics view.
 */
export function SmoothAreaTrendChart({
  data,
}: {
  data: { label: string; value: number }[];
}) {
  const w = 360;
  const h = 112;
  const padX = 14;
  const padTop = 16;
  const padBot = 10;
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  const pts = data.map((d, i) => {
    const x = data.length === 1 ? w / 2 : padX + (i / (data.length - 1)) * (w - padX * 2);
    const y = padTop + (1 - d.value / maxVal) * (h - padTop - padBot);
    return { x, y, ...d };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath =
    pts.length > 0
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${h} L ${pts[0].x.toFixed(1)} ${h} Z`
      : "";

  const peakPt = pts.reduce((best, cur) => (cur.value > best.value ? cur : best), pts[0]);

  return (
    <div className="w-full pt-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[115px] overflow-visible">
        <defs>
          <linearGradient id="v3AreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--blue-primary)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--blue-primary)" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {/* Subtle horizontal baseline grid */}
        <line x1={padX} y1={h * 0.33} x2={w - padX} y2={h * 0.33} stroke="var(--border-hairline)" strokeDasharray="3 3" />
        <line x1={padX} y1={h * 0.66} x2={w - padX} y2={h * 0.66} stroke="var(--border-hairline)" strokeDasharray="3 3" />
        {areaPath && <path d={areaPath} fill="url(#v3AreaFill)" />}
        {linePath && <path d={linePath} fill="none" stroke="var(--blue-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
        {pts.map((p) => (
          <circle
            key={p.label}
            cx={p.x}
            cy={p.y}
            r={p.label === peakPt?.label ? 4.5 : 2.5}
            fill={p.label === peakPt?.label ? "var(--blue-primary)" : "var(--bg-elevated)"}
            stroke="var(--blue-primary)"
            strokeWidth="2"
          />
        ))}
      </svg>
      <div className="flex items-center justify-between px-2 pt-1 text-[10px] font-semibold" style={{ color: "var(--ink-secondary)" }}>
        {pts.map((p) => (
          <span key={p.label} className="truncate">
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}
