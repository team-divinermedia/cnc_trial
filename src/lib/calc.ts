import { Chalan, ChalanLine, GarmentItem, MonthlyMatrixRow, RateUnit, RateVersion } from "@/types/laundry";

export function lineTotal(line: ChalanLine): number {
  return line.bfQty + line.soiledIssuedQty;
}

export function lineBc(line: ChalanLine): number {
  return Math.max(0, lineTotal(line) - line.freshReceivedQty - line.damageLostQty);
}

export const REFERENCE_TODAY_ISO = "2026-12-07";

export function todayLocalIso(): string {
  return new Date().toLocaleDateString("en-CA");
}

export function chalanAgeDays(isoDate: string, refIsoDate = REFERENCE_TODAY_ISO): number {
  if (!isoDate) return 0;
  const start = new Date(`${isoDate}T00:00:00`).getTime();
  const end = new Date(`${refIsoDate}T00:00:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, Math.floor((end - start) / 86400000));
}

export function isChalanOver3Days(chalan: Chalan): boolean {
  const totals = chalanTotals(chalan);
  const age = chalanAgeDays(chalan.date);
  return age > 3 && (chalan.washStatus !== "done" || totals.bc > 0 || totals.rewash > 0);
}

export function canCloseChalan(chalan: Chalan): { allowed: boolean; reason?: string } {
  const totals = chalanTotals(chalan);
  if (totals.rewash > 0) {
    return {
      allowed: false,
      reason: `${totals.rewash} pcs are still out for re-wash. Resolve as Fresh or Damaged/Lost first.`,
    };
  }
  const invalidLine = chalan.lines.find(
    (l) => l.freshReceivedQty + l.damageLostQty > lineTotal(l)
  );
  if (invalidLine) {
    return {
      allowed: false,
      reason: `${invalidLine.itemName}: Fresh + Damaged/Lost exceeds Total (${lineTotal(invalidLine)}).`,
    };
  }
  return { allowed: true };
}

export function chalanTotals(chalan: Chalan) {
  return chalan.lines.reduce(
    (acc, l) => {
      const t = lineTotal(l);
      const bc = lineBc(l);
      return {
        bf: acc.bf + l.bfQty,
        soiled: acc.soiled + l.soiledIssuedQty,
        total: acc.total + t,
        fresh: acc.fresh + l.freshReceivedQty,
        dmgLost: acc.dmgLost + l.damageLostQty,
        bc: acc.bc + bc,
        rewash: acc.rewash + l.rewashQty,
      };
    },
    { bf: 0, soiled: 0, total: 0, fresh: 0, dmgLost: 0, bc: 0, rewash: 0 }
  );
}

export function resolveRateForMonth(rates: RateVersion[], month: string): RateVersion | undefined {
  if (!rates.length) return undefined;
  const sorted = [...rates].sort((a, b) => a.effectiveFromMonth.localeCompare(b.effectiveFromMonth));
  let chosen = sorted[0];
  for (const r of sorted) {
    if (r.effectiveFromMonth <= month) {
      chosen = r;
    }
  }
  return chosen;
}

export function lineBillableMultiplier(line: ChalanLine): number {
  const qty = line.freshReceivedQty;
  if (line.unit === "sqft" && line.widthFt && line.heightFt) {
    return line.widthFt * line.heightFt * qty;
  }
  if (line.unit === "kg" && line.weightKg !== undefined) {
    return line.weightKg;
  }
  return qty;
}

export function formatINR(amount: number, decimals = 2): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function formatRate(rate: number): string {
  // Preserve up to 3 decimals as seen in Binori sheet (e.g., 32.571)
  return Number.isInteger(rate) ? String(rate) : String(Number(rate.toFixed(3)));
}

export function unitLabel(unit: RateUnit): string {
  if (unit === "kg") return "Per kg";
  if (unit === "sqft") return "Per sq. ft.";
  return "Per piece";
}

export function getMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleString("en-IN", { month: "long", year: "numeric" });
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return "";
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatChalanDateRange(dates: string[]): string {
  const unique = Array.from(new Set(dates.filter(Boolean))).sort();
  if (unique.length === 0) return "";
  if (unique.length === 1) return formatShortDate(unique[0]);
  const first = unique[0];
  const last = unique[unique.length - 1];
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  const firstLabel = sameYear
    ? new Date(`${first}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
    : formatShortDate(first);
  return `${firstLabel} – ${formatShortDate(last)}`;
}

export function findGarmentRate(
  garments: GarmentItem[],
  hotelId: string,
  itemName: string,
  month: string
): { rate: number; unit: RateUnit } {
  const match = garments.find(
    (g) => g.hotelId === hotelId && g.name.toLowerCase() === itemName.toLowerCase()
  );
  if (!match) return { rate: 0, unit: "piece" };
  const resolved = resolveRateForMonth(match.rates, month);
  return { rate: resolved?.rate ?? 0, unit: resolved?.unit ?? "piece" };
}

export function findMissingRateRows(rows: MonthlyMatrixRow[]): MonthlyMatrixRow[] {
  return rows.filter((r) => {
    const total = r.dailyCounts.reduce((a, b) => a + b, 0);
    return total > 0 && r.rate <= 0;
  });
}

export function hotelLateMetrics(hotelId: string, chalans: Chalan[]) {
  const list = chalans.filter((c) => c.hotelId === hotelId);
  let over3Chalans = 0;
  let over3Pieces = 0;
  let rewashPending = 0;
  for (const c of list) {
    const t = chalanTotals(c);
    rewashPending += t.rewash;
    if (isChalanOver3Days(c)) {
      over3Chalans += 1;
      over3Pieces += t.bc;
    }
  }
  return { over3Chalans, over3Pieces, rewashPending };
}
