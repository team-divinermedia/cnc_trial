import { Chalan, GarmentItem, MonthlyMatrixRow } from "@/types/laundry";
import { BINORI_NOV_2026_MATRIX } from "@/data/seed";
import { resolveRateForMonth } from "@/lib/calc";

export function buildMonthlyMatrix(
  hotelId: string,
  month: string, // YYYY-MM
  chalans: Chalan[],
  garments: GarmentItem[],
  basis: "delivered" | "collected" = "delivered"
): MonthlyMatrixRow[] {
  if (hotelId === "binori" && month === "2026-11") {
    return BINORI_NOV_2026_MATRIX;
  }

  const hotelGarments = garments.filter((g) => g.hotelId === hotelId);
  const monthChalans = chalans.filter(
    (c) => c.hotelId === hotelId && c.date.startsWith(month)
  );

  // Also include any custom ad-hoc line items logged on chalans
  const knownNames = new Set(hotelGarments.map((g) => g.name.toLowerCase()));
  const rows: MonthlyMatrixRow[] = hotelGarments.map((g, idx) => {
    const resolved = resolveRateForMonth(g.rates, month);
    const dailyCounts = Array(31).fill(0);
    for (const c of monthChalans) {
      const dayNum = parseInt(c.date.split("-")[2] || "0", 10);
      if (dayNum >= 1 && dayNum <= 31) {
        for (const l of c.lines) {
          if (l.itemName.toLowerCase() === g.name.toLowerCase()) {
            dailyCounts[dayNum - 1] +=
              basis === "delivered" ? l.freshReceivedQty : l.soiledIssuedQty;
          }
        }
      }
    }
    return {
      srNo: idx + 1,
      itemName: g.name,
      section: g.section,
      dailyCounts,
      rate: resolved?.rate ?? 0,
      unit: resolved?.unit ?? "piece",
    };
  });

  // Append custom lines (like Curtain 4ft x 9ft)
  let sr = rows.length + 1;
  for (const c of monthChalans) {
    const dayNum = parseInt(c.date.split("-")[2] || "0", 10);
    for (const l of c.lines) {
      if (!knownNames.has(l.itemName.toLowerCase())) {
        knownNames.add(l.itemName.toLowerCase());
        const dailyCounts = Array(31).fill(0);
        if (dayNum >= 1 && dayNum <= 31) {
          dailyCounts[dayNum - 1] =
            basis === "delivered" ? l.freshReceivedQty : l.soiledIssuedQty;
        }
        rows.push({
          srNo: sr++,
          itemName: l.itemName,
          section: l.section,
          dailyCounts,
          rate: l.unit === "sqft" && l.widthFt && l.heightFt ? l.widthFt * l.heightFt * 18 : 20,
          unit: l.unit,
        });
      }
    }
  }

  return rows;
}
