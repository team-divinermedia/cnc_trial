import * as XLSX from "xlsx";
import JSZip from "jszip";
import { Chalan, ExpenseItem, Hotel, MonthlyMatrixRow, RateUnit } from "@/types/laundry";
import { chalanTotals, findMissingRateRows, lineBc, lineTotal } from "@/lib/calc";

function buildChalanWorkbook(chalan: Chalan, hotel: Hotel) {
  const header = [
    ["CNC COMMERCIAL LAUNDRY - GATE PASS"],
    [hotel.name, "", "", "", "Chalan No:", chalan.chalanNo, "Date:", chalan.date],
    [hotel.address, "", "", "", "Dept:", chalan.department],
    [],
    ["S.R NO", "ITEM", "UNIT", "B/F", "SOILED ISSUED", "TOTAL", "FRESH RECEIVED", "DMG / LOST", "B/C (PENDING)", "REMARKS"],
  ];

  const rows = chalan.lines.map((l, idx) => [
    idx + 1,
    l.itemName,
    l.unit,
    l.bfQty,
    l.soiledIssuedQty,
    lineTotal(l),
    l.freshReceivedQty,
    l.damageLostQty,
    lineBc(l),
    l.remarks,
  ]);

  const totals = chalanTotals(chalan);
  rows.push([
    "",
    "TOTAL",
    "",
    totals.bf,
    totals.soiled,
    totals.total,
    totals.fresh,
    totals.dmgLost,
    totals.bc,
    "",
  ]);

  rows.push([]);
  rows.push(["HANDOVER & SIGNATURES"]);
  rows.push(["Issued By (Hotel)", chalan.signatures.soiled_hotel_issuer?.signerName ?? "Pending", chalan.signatures.soiled_hotel_issuer?.signedAt ?? ""]);
  rows.push(["Collected By (Laundry)", chalan.signatures.soiled_laundry_collector?.signerName ?? "Pending", chalan.signatures.soiled_laundry_collector?.signedAt ?? ""]);
  rows.push(["Delivered By (Laundry)", chalan.signatures.fresh_laundry_deliverer?.signerName ?? "Pending", chalan.signatures.fresh_laundry_deliverer?.signedAt ?? ""]);
  rows.push(["Received By (Hotel)", chalan.signatures.fresh_hotel_receiver?.signerName ?? "Pending", chalan.signatures.fresh_hotel_receiver?.signedAt ?? ""]);
  if (chalan.signatures.security_gate) {
    rows.push(["Security Gate", chalan.signatures.security_gate.signerName, chalan.signatures.security_gate.signedAt]);
  }

  const ws = XLSX.utils.aoa_to_sheet([...header, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Chalan ${chalan.chalanNo}`.slice(0, 31));
  return wb;
}

export function exportChalanExcel(chalan: Chalan, hotel: Hotel) {
  const wb = buildChalanWorkbook(chalan, hotel);
  XLSX.writeFile(wb, `${hotel.shortName}_Chalan_${chalan.chalanNo}_${chalan.date}.xlsx`);
}

function pdfAscii(raw: string): string {
  return raw
    .replace(/×/g, "x")
    .replace(/[—–]/g, "-")
    .replace(/·/g, "|")
    .replace(/₹/g, "Rs.")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function fitText(raw: string, maxChars: number): string {
  const clean = raw.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 3))}...`;
}

function compilePdfPages(pageStreams: string[]): Uint8Array {
  // Object map: 1 = Catalog, 2 = Pages, 3 = F1 Helvetica, 4 = F2 Helvetica-Bold, then (Page + Stream) pairs
  const objects: string[] = [];
  const pageObjNums: number[] = [];

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(""); // Placeholder for Pages (2 0 obj)
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n");

  let nextId = 5;
  for (const stream of pageStreams) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageObjNums.push(pageId);
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageObjNums.length} >>\nendobj\n`;

  const header = "%PDF-1.4\n";
  let body = "";
  const offsets: number[] = [0];
  let cursor = header.length;

  for (const obj of objects) {
    offsets.push(cursor);
    body += obj;
    cursor += obj.length;
  }

  const xrefStart = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  const fullStr = header + body + xref + trailer;
  const bytes = new Uint8Array(fullStr.length);
  for (let i = 0; i < fullStr.length; i++) {
    bytes[i] = fullStr.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function buildChalanPdfBlob(chalan: Chalan, hotel: Hotel): Blob {
  const totals = chalanTotals(chalan);
  const pageStreams: string[] = [];

  const txt = (x: number, y: number, font: "F1" | "F2", size: number, value: string, rgb = "0.08 0.09 0.12") =>
    `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${pdfAscii(value)}) Tj ET\n`;
  const rTxt = (rightX: number, y: number, font: "F1" | "F2", size: number, value: string, rgb = "0.08 0.09 0.12") => {
    const clean = String(value);
    const estW = clean.length * size * 0.52;
    return txt(Math.max(36, Math.round(rightX - estW)), y, font, size, clean, rgb);
  };
  const hLine = (x1: number, x2: number, y: number, gray = "0.85", lw = 0.6) =>
    `${lw} w ${gray} G ${x1} ${y} m ${x2} ${y} l S\n`;
  const fillRect = (x: number, y: number, w: number, h: number, rgb: string) =>
    `${rgb} rg ${x} ${y} ${w} ${h} re f\n`;

  let s = "";
  let y = 800;

  const drawHeader = (continued: boolean) => {
    s += fillRect(36, y - 6, 523, 22, "0.94 0.96 0.99");
    s += txt(44, y + 1, "F2", 10, "CONCEPT N CONTACT", "0.00 0.44 0.82");
    s += rTxt(551, y + 1, "F2", 9, continued ? `CHALAN #${chalan.chalanNo} (CONT.)` : "LAUNDRY CHALAN / GATE PASS", "0.28 0.31 0.38");
    y -= 26;

    s += txt(36, y, "F2", 13, fitText(hotel.name, 46));
    s += rTxt(559, y, "F2", 11, `#${chalan.chalanNo}`, "0.00 0.44 0.82");
    y -= 14;
    if (!continued) {
      s += txt(36, y, "F1", 8, fitText(hotel.address, 88), "0.35 0.38 0.44");
      y -= 13;
      s += txt(36, y, "F1", 8.5, `Dept: ${chalan.department}   |   Date: ${chalan.date}   |   Status: ${chalan.washStatus.toUpperCase()}`, "0.20 0.22 0.28");
      y -= 18;
      s += fillRect(36, y - 5, 523, 20, "0.96 0.97 0.99");
      s += txt(
        44,
        y + 1,
        "F2",
        8.5,
        `B/F: ${totals.bf}   |   Soiled: ${totals.soiled}   |   Total: ${totals.total}   |   Fresh: ${totals.fresh}   |   Dmg/Lost: ${totals.dmgLost}   |   B/C Pending: ${totals.bc}`
      );
      y -= 20;
    } else {
      y -= 6;
    }
  };

  const drawTableHead = () => {
    s += fillRect(36, y - 5, 523, 18, "0.10 0.12 0.16");
    const hr = "1 1 1";
    s += txt(42, y + 1, "F2", 7.5, "SR", hr);
    s += txt(64, y + 1, "F2", 7.5, "ITEM", hr);
    s += txt(238, y + 1, "F2", 7.5, "UNIT", hr);
    s += rTxt(304, y + 1, "F2", 7.5, "B/F", hr);
    s += rTxt(346, y + 1, "F2", 7.5, "SOILED", hr);
    s += rTxt(388, y + 1, "F2", 7.5, "TOTAL", hr);
    s += rTxt(430, y + 1, "F2", 7.5, "FRESH", hr);
    s += rTxt(466, y + 1, "F2", 7.5, "DMG", hr);
    s += rTxt(502, y + 1, "F2", 7.5, "B/C", hr);
    s += txt(510, y + 1, "F2", 7.5, "REMARKS", hr);
    y -= 18;
  };

  drawHeader(false);
  drawTableHead();

  chalan.lines.forEach((l, idx) => {
    if (y < 92) {
      pageStreams.push(s);
      s = "";
      y = 800;
      drawHeader(true);
      drawTableHead();
    }
    if (idx % 2 === 1) {
      s += fillRect(36, y - 4, 523, 15, "0.98 0.985 0.995");
    }
    s += txt(42, y, "F1", 8, String(idx + 1), "0.45 0.48 0.54");
    s += txt(64, y, "F2", 8, fitText(l.itemName, 31));
    s += txt(238, y, "F1", 7.5, l.unit, "0.35 0.38 0.44");
    s += rTxt(304, y, "F1", 8, String(l.bfQty));
    s += rTxt(346, y, "F2", 8, String(l.soiledIssuedQty));
    s += rTxt(388, y, "F1", 8, String(lineTotal(l)));
    s += rTxt(430, y, "F2", 8, String(l.freshReceivedQty), "0.08 0.55 0.25");
    s += rTxt(466, y, "F1", 8, String(l.damageLostQty), l.damageLostQty > 0 ? "0.82 0.14 0.14" : "0.45 0.48 0.54");
    const bc = lineBc(l);
    s += rTxt(502, y, "F2", 8, String(bc), bc > 0 ? "0.00 0.44 0.82" : "0.08 0.09 0.12");
    s += txt(510, y, "F1", 7, fitText(l.remarks || "-", 12), "0.40 0.43 0.49");
    s += hLine(36, 559, y - 4, "0.90", 0.4);
    y -= 15;
  });

  if (y < 140) {
    pageStreams.push(s);
    s = "";
    y = 800;
    drawHeader(true);
  }

  s += fillRect(36, y - 4, 523, 17, "0.92 0.95 0.99");
  s += txt(64, y + 1, "F2", 8.5, "TOTAL");
  s += rTxt(304, y + 1, "F2", 8.5, String(totals.bf));
  s += rTxt(346, y + 1, "F2", 8.5, String(totals.soiled));
  s += rTxt(388, y + 1, "F2", 8.5, String(totals.total));
  s += rTxt(430, y + 1, "F2", 8.5, String(totals.fresh), "0.08 0.55 0.25");
  s += rTxt(466, y + 1, "F2", 8.5, String(totals.dmgLost));
  s += rTxt(502, y + 1, "F2", 8.5, String(totals.bc), "0.00 0.44 0.82");
  y -= 28;

  s += txt(36, y, "F2", 9.5, "HANDOVER & SIGNATURES", "0.20 0.22 0.28");
  y -= 14;
  const sigEntries: [string, { signerName: string; method: string; signedAt: string } | undefined][] = [
    ["1. Soiled Issued (Hotel)", chalan.signatures.soiled_hotel_issuer],
    ["2. Soiled Collected (Laundry)", chalan.signatures.soiled_laundry_collector],
    ["3. Fresh Delivered (Laundry)", chalan.signatures.fresh_laundry_deliverer],
    ["4. Fresh Received (Hotel)", chalan.signatures.fresh_hotel_receiver],
    ...(chalan.signatures.security_gate ? ([["5. Security Gate", chalan.signatures.security_gate]] as [string, { signerName: string; method: string; signedAt: string }][]) : []),
  ];
  for (const [label, sig] of sigEntries) {
    s += txt(36, y, "F2", 8, label, "0.35 0.38 0.44");
    s += txt(210, y, sig ? "F2" : "F1", 8, sig ? `${sig.signerName} (${sig.method.toUpperCase()} | ${sig.signedAt})` : "Pending signature", sig ? "0.08 0.09 0.12" : "0.55 0.58 0.65");
    y -= 13;
  }

  pageStreams.push(s);
  const bytes = compilePdfPages(pageStreams);
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportChalanPdf(chalan: Chalan, hotel: Hotel) {
  const blob = buildChalanPdfBlob(chalan, hotel);
  triggerBlobDownload(blob, `${hotel.shortName}_Chalan_${chalan.chalanNo}_${chalan.date}.pdf`);
}

export async function shareChalanFile(
  chalan: Chalan,
  hotel: Hotel,
  format: "pdf" | "xlsx"
): Promise<"shared" | "downloaded" | "cancelled"> {
  const safeBase = `${hotel.shortName.replace(/[^a-zA-Z0-9_-]+/g, "_")}_Chalan_${chalan.chalanNo}_${chalan.date}`;
  let blob: Blob;
  let filename: string;

  if (format === "pdf") {
    blob = buildChalanPdfBlob(chalan, hotel);
    filename = `${safeBase}.pdf`;
  } else {
    const wb = buildChalanWorkbook(chalan, hotel);
    const arr = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    blob = new Blob([arr], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    filename = `${safeBase}.xlsx`;
  }

  const file = new File([blob], filename, { type: blob.type });
  const isMobileUa =
    typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (
    isMobileUa &&
    typeof navigator.share === "function" &&
    navigator.canShare?.({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `${hotel.name} · Chalan #${chalan.chalanNo}`,
        files: [file],
      });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  triggerBlobDownload(blob, filename);
  return "downloaded";
}

export function buildMatrixWorkbook(hotel: Hotel, monthLabel: string, rows: MonthlyMatrixRow[]) {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const aoa: (string | number)[][] = [
    [`${hotel.name.toUpperCase()} LINEN SUMMARY ${monthLabel.toUpperCase()}`],
    [],
    ["S.R NO", "PARTICULARS", ...days, "TOTAL", "RATE", "T.AMOUNT"],
  ];

  const sections = Array.from(new Set(rows.map((r) => r.section)));
  let grandQty = 0;
  let grandAmount = 0;

  for (const sec of sections) {
    if (sec !== "PARTICULARS") {
      aoa.push(["", sec, ...Array(31).fill(""), "", "", ""]);
    }
    const secRows = rows.filter((r) => r.section === sec);
    let secQty = 0;
    let secAmt = 0;
    const secDayTotals = Array(31).fill(0);

    for (const r of secRows) {
      const total = r.dailyCounts.reduce((a, b) => a + b, 0);
      const amt = Number((total * r.rate).toFixed(3));
      secQty += total;
      secAmt += amt;
      r.dailyCounts.forEach((v, idx) => (secDayTotals[idx] += v));
      aoa.push([r.srNo, r.itemName, ...r.dailyCounts, total, r.rate, amt]);
    }
    grandQty += secQty;
    grandAmount += secAmt;
    aoa.push(["", `TOTAL - ${sec}`, ...secDayTotals, secQty, "", Number(secAmt.toFixed(3))]);
  }

  aoa.push(["", "GRAND TOTAL", ...Array(31).fill(""), grandQty, "", Number(grandAmount.toFixed(3))]);

  const missing = findMissingRateRows(rows);
  if (missing.length > 0) {
    aoa.push([]);
    aoa.push(["WARNING: MISSING RATES (BILLED AT ₹0)", missing.map((m) => m.itemName).join(", ")]);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Monthly Summary");
  return wb;
}

export function exportMatrixExcel(hotel: Hotel, monthLabel: string, rows: MonthlyMatrixRow[]) {
  const wb = buildMatrixWorkbook(hotel, monthLabel, rows);
  XLSX.writeFile(wb, `${hotel.shortName}_Summary_${monthLabel.replace(/\s+/g, "_")}.xlsx`);
}

export function exportMatrixCSV(hotel: Hotel, monthLabel: string, rows: MonthlyMatrixRow[]) {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const lines = [["S.R NO", "SECTION", "PARTICULARS", ...days, "TOTAL", "RATE", "T.AMOUNT"].join(",")];
  for (const r of rows) {
    const total = r.dailyCounts.reduce((a, b) => a + b, 0);
    const amt = Number((total * r.rate).toFixed(3));
    lines.push([r.srNo, `"${r.section}"`, `"${r.itemName}"`, ...r.dailyCounts, total, r.rate, amt].join(","));
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${hotel.shortName}_Summary_${monthLabel.replace(/\s+/g, "_")}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function shareWhatsAppText(text: string) {
  if (typeof navigator !== "undefined" && navigator.share) {
    navigator.share({ title: "CNC Commercial Laundry", text }).catch(() => {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
    });
    return;
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
}

export async function exportAllBillsZip(
  hotels: Hotel[],
  monthLabel: string,
  getRowsForHotel: (hotelId: string) => MonthlyMatrixRow[]
) {
  const zip = new JSZip();
  const safeMonth = monthLabel.replace(/\s+/g, "_");
  const indexLines = ["Hotel,Short Name,Delivered Pcs,Total Amount (INR),Missing Rate Items"];

  for (const h of hotels) {
    const rows = getRowsForHotel(h.id);
    const wb = buildMatrixWorkbook(h, monthLabel, rows);
    const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    zip.file(`${h.shortName.replace(/[^a-zA-Z0-9_-]/g, "_")}_Bill_${safeMonth}.xlsx`, bytes);

    const qty = rows.reduce((s, r) => s + r.dailyCounts.reduce((a, b) => a + b, 0), 0);
    const amt = rows.reduce((s, r) => s + r.dailyCounts.reduce((a, b) => a + b, 0) * r.rate, 0);
    const missing = findMissingRateRows(rows).length;
    indexLines.push(`"${h.name}","${h.shortName}",${qty},${amt.toFixed(2)},${missing}`);
  }

  zip.file(`00_All_Hotels_Index_${safeMonth}.csv`, indexLines.join("\n"));
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `CNC_All_Hotels_Bills_${safeMonth}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRateTemplateExcel(hotel: Hotel, items: { name: string; section: string; unit: RateUnit; rate: number }[]) {
  const aoa: (string | number)[][] = [
    ["ITEM NAME", "SECTION", "UNIT", "RATE"],
    ...items.map((it) => [it.name, it.section, it.unit, it.rate]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Rate List");
  XLSX.writeFile(wb, `${hotel.shortName}_Rate_Template.xlsx`);
}

export interface ParsedRateRow {
  rowNum: number;
  itemName: string;
  section: string;
  unit: RateUnit;
  rate: number;
  error?: string;
}

function normalizeUnit(raw: string): RateUnit | null {
  const v = raw.trim().toLowerCase();
  if (!v || v === "piece" || v === "pcs" || v === "pc" || v === "per piece") return "piece";
  if (v === "kg" || v === "per kg" || v === "kgs") return "kg";
  if (v === "sqft" || v === "sq ft" || v === "sq. ft." || v === "per sq. ft.") return "sqft";
  return null;
}

export function parseRateSheetArray(rows: unknown[][]): { valid: ParsedRateRow[]; errors: ParsedRateRow[] } {
  const valid: ParsedRateRow[] = [];
  const errors: ParsedRateRow[] = [];
  if (!rows.length) return { valid, errors };

  const lastColRaw = String(rows[0][rows[0].length - 1] ?? "").replace(/[₹,\s]/g, "");
  const startIdx = lastColRaw === "" || !Number.isFinite(Number(lastColRaw)) ? 1 : 0;

  for (let i = startIdx; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.every((cell) => String(cell ?? "").trim() === "")) continue;
    const itemName = String(r[0] ?? "").trim();
    const has4Cols = r.length >= 4 && !Number.isFinite(Number(r[1]));
    const section = has4Cols ? String(r[1] ?? "PARTICULARS").trim() || "PARTICULARS" : "PARTICULARS";
    const unitRaw = has4Cols ? String(r[2] ?? "piece") : r.length >= 3 ? String(r[1] ?? "piece") : "piece";
    const rateRaw = has4Cols ? r[3] : r.length >= 3 ? r[2] : r[1];

    const unit = normalizeUnit(unitRaw);
    const rateNum = Number(String(rateRaw ?? "").replace(/[₹,\s]/g, ""));

    if (!itemName) {
      errors.push({ rowNum: i + 1, itemName: "(Blank)", section, unit: "piece", rate: 0, error: "Item name missing" });
    } else if (!unit) {
      errors.push({ rowNum: i + 1, itemName, section, unit: "piece", rate: 0, error: `Invalid unit "${unitRaw}"` });
    } else if (!Number.isFinite(rateNum) || rateNum < 0) {
      errors.push({ rowNum: i + 1, itemName, section, unit, rate: 0, error: `Invalid rate "${rateRaw}"` });
    } else {
      valid.push({ rowNum: i + 1, itemName, section, unit, rate: Number(rateNum.toFixed(3)) });
    }
  }
  return { valid, errors };
}

export async function parseRateUploadFile(file: File): Promise<{ valid: ParsedRateRow[]; errors: ParsedRateRow[] }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 });
  return parseRateSheetArray(rows);
}

export function parseRateCsvText(text: string): { valid: ParsedRateRow[]; errors: ParsedRateRow[] } {
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.split(",").map((c) => c.trim().replace(/^"|"$/g, "")));
  return parseRateSheetArray(rows);
}

export function exportExpensesExcel(expenses: ExpenseItem[], periodLabel: string) {
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const due = expenses.filter((e) => !e.paid).reduce((s, e) => s + e.amount, 0);
  const aoa: (string | number)[][] = [
    [`CNC COMMERCIAL LAUNDRY — EXPENSES (${periodLabel.toUpperCase()})`],
    [],
    ["DATE", "CATEGORY", "DESCRIPTION", "AMOUNT (INR)", "STATUS", "ADDED BY"],
    ...expenses.map((e) => [e.date, e.category, e.note, e.amount, e.paid ? "Paid" : "Due", e.addedBy]),
    [],
    ["", "", "TOTAL EXPENSES", total, "", ""],
    ["", "", "PAID", total - due, "", ""],
    ["", "", "UNPAID / DUE", due, "", ""],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Expenses");
  XLSX.writeFile(wb, `CNC_Expenses_${periodLabel.replace(/[^a-zA-Z0-9_-]+/g, "_")}.xlsx`);
}

export function exportExpensesCSV(expenses: ExpenseItem[], periodLabel: string) {
  const lines = [
    "DATE,CATEGORY,DESCRIPTION,AMOUNT (INR),STATUS,ADDED BY",
    ...expenses.map((e) =>
      [
        e.date,
        `"${e.category}"`,
        `"${e.note.replace(/"/g, '""')}"`,
        e.amount,
        e.paid ? "Paid" : "Due",
        `"${e.addedBy.replace(/"/g, '""')}"`,
      ].join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `CNC_Expenses_${periodLabel.replace(/[^a-zA-Z0-9_-]+/g, "_")}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
