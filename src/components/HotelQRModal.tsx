"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Download, Printer, QrCode, Share2, X } from "lucide-react";
import { Hotel } from "@/types/laundry";
import { shareWhatsAppText } from "@/lib/export";

interface HotelQRModalProps {
  hotel: Hotel;
  onClose: () => void;
}

/**
 * Printable & shareable hospitality QR placard for hotel staff onboarding.
 */
export function HotelQRModal({ hotel, onClose }: HotelQRModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const inviteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?role=hotel&hotel=${encodeURIComponent(hotel.code)}&qr=1`
      : `https://cnc.laundry/?role=hotel&hotel=${encodeURIComponent(hotel.code)}&qr=1`;

  useEffect(() => {
    QRCode.toDataURL(inviteUrl, {
      width: 420,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0F172A", light: "#FFFFFF" },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [inviteUrl]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePrint = () => {
    document.body.classList.add("printing-qr-card");
    const cleanup = () => {
      document.body.classList.remove("printing-qr-card");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1200);
  };

  /**
   * Renders a print-ready high-resolution placard PNG (brand header, hotel name,
   * corner-framed QR code, and Hotel login ID footer strip).
   */
  const handleDownloadPng = async () => {
    if (!qrDataUrl) return;
    const W = 900;
    const H = 1220;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const drawRoundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    // Card surface
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    // Outer hairline card border
    ctx.strokeStyle = "#DCE3EE";
    ctx.lineWidth = 4;
    drawRoundRect(24, 24, W - 48, H - 48, 36);
    ctx.stroke();

    // Deep slate top brand band
    ctx.save();
    drawRoundRect(24, 24, W - 48, 178, 36);
    ctx.clip();
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(24, 24, W - 48, 178);
    // Blue accent hairline along bottom of band
    ctx.fillStyle = "#0076D1";
    ctx.fillRect(24, 194, W - 48, 8);
    ctx.restore();

    // Square off bottom corners of header band cleanly
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(24, 150, W - 48, 44);
    ctx.fillStyle = "#0076D1";
    ctx.fillRect(24, 194, W - 48, 8);

    // Brand text in header
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.font = "700 30px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("CONCEPT N CONTACT", W / 2, 102);
    ctx.fillStyle = "#93C5FD";
    ctx.font = "600 22px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("Laundry Chalan Portal", W / 2, 148);

    // Hotel Name & Address
    ctx.fillStyle = "#0F172A";
    ctx.font = "800 40px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(hotel.name, W / 2, 276, W - 120);

    ctx.fillStyle = "#585C6A";
    ctx.font = "500 22px 'Segoe UI', Arial, sans-serif";
    const addr = hotel.address.length > 68 ? `${hotel.address.slice(0, 65)}...` : hotel.address;
    ctx.fillText(addr, W / 2, 320, W - 120);

    // QR frame + viewfinder brackets
    const qrBox = 450;
    const qrX = (W - qrBox) / 2;
    const qrY = 382;

    ctx.fillStyle = "#FFFFFF";
    drawRoundRect(qrX - 28, qrY - 28, qrBox + 56, qrBox + 56, 28);
    ctx.fill();
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Corner viewfinder strokes
    const cLen = 44;
    const pad = 28;
    ctx.strokeStyle = "#0076D1";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    // Top-left
    ctx.beginPath();
    ctx.moveTo(qrX - pad, qrY - pad + cLen);
    ctx.lineTo(qrX - pad, qrY - pad);
    ctx.lineTo(qrX - pad + cLen, qrY - pad);
    ctx.stroke();
    // Top-right
    ctx.beginPath();
    ctx.moveTo(qrX + qrBox + pad - cLen, qrY - pad);
    ctx.lineTo(qrX + qrBox + pad, qrY - pad);
    ctx.lineTo(qrX + qrBox + pad, qrY - pad + cLen);
    ctx.stroke();
    // Bottom-left
    ctx.beginPath();
    ctx.moveTo(qrX - pad, qrY + qrBox + pad - cLen);
    ctx.lineTo(qrX - pad, qrY + qrBox + pad);
    ctx.lineTo(qrX - pad + cLen, qrY + qrBox + pad);
    ctx.stroke();
    // Bottom-right
    ctx.beginPath();
    ctx.moveTo(qrX + qrBox + pad - cLen, qrY + qrBox + pad);
    ctx.lineTo(qrX + qrBox + pad, qrY + qrBox + pad);
    ctx.lineTo(qrX + qrBox + pad, qrY + qrBox + pad - cLen);
    ctx.stroke();

    const qrImg = new Image();
    qrImg.src = qrDataUrl;
    await new Promise<void>((res) => {
      qrImg.onload = () => res();
      qrImg.onerror = () => res();
    });
    ctx.drawImage(qrImg, qrX, qrY, qrBox, qrBox);

    // Scan callout
    ctx.fillStyle = "#0F172A";
    ctx.font = "700 25px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("Scan with phone camera to sign up or log in", W / 2, 922);

    // Bottom Login ID Strip
    ctx.fillStyle = "#F4F6FA";
    drawRoundRect(76, 976, W - 152, 168, 24);
    ctx.fill();
    ctx.strokeStyle = "#DCE3EE";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#585C6A";
    ctx.font = "600 22px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("Hotel login ID", W / 2, 1028);

    ctx.fillStyle = "#0F172A";
    ctx.font = "800 42px 'Consolas', 'Courier New', monospace";
    ctx.fillText(hotel.code, W / 2, 1094);

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${hotel.shortName.replace(/\s+/g, "_")}_QR_Placard.png`;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-10 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[24px] p-4 sm:p-5 animate-sheet max-h-[78dvh] sm:max-h-[86dvh] overflow-y-auto no-scrollbar"
        style={{
          background: "var(--modal-bg)",
          border: "1px solid var(--border-strong)",
          boxShadow: "var(--dock-shadow)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2.5 no-print">
          <div className="flex items-center gap-2">
            <QrCode size={18} style={{ color: "var(--blue-text)" }} />
            <h3 className="text-base font-bold m-0">Hotel QR placard</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
            style={{ background: "var(--bg-subtle)" }}
            aria-label="Close"
          >
            <X size={15} />
          </button>
        </div>

        {/* Printable Hospitality Placard */}
        <div
          id="hotel-qr-print-card"
          className="rounded-[20px] overflow-hidden mb-3"
          style={{
            background: "#FFFFFF",
            color: "#0F172A",
            border: "1px solid #DCE3EE",
          }}
        >
          {/* Header Band */}
          <div
            className="px-4 py-2.5 flex items-center justify-center gap-2.5"
            style={{
              background: "#0F172A",
              borderBottom: "3px solid #0076D1",
            }}
          >
            <img
              src="/cnc-logo.png"
              alt="Concept N Contact"
              className="w-6 h-6 object-contain rounded-full bg-white p-0.5"
            />
            <div className="text-left leading-tight">
              <div className="text-[11px] font-bold tracking-wide text-white">
                CONCEPT N CONTACT
              </div>
              <div className="text-[10px] font-medium" style={{ color: "#93C5FD" }}>
                Laundry Chalan Portal
              </div>
            </div>
          </div>

          {/* Card Body */}
          <div className="px-4 pt-3 pb-3.5 text-center">
            <h4 className="text-[15px] sm:text-base font-bold m-0 leading-snug" style={{ color: "#0F172A" }}>
              {hotel.name}
            </h4>
            <p className="text-[10.5px] sm:text-[11px] mt-0.5 mb-2.5 leading-snug break-words" style={{ color: "#585C6A" }}>
              {hotel.address}
            </p>

            {/* Precision Framed QR */}
            <div className="relative inline-flex p-2.5 rounded-2xl bg-white" style={{ border: "1px solid #E2E8F0" }}>
              {/* Corner accents */}
              <span className="absolute top-1.5 left-1.5 w-3 h-3 border-t-[2.5px] border-l-[2.5px] rounded-tl" style={{ borderColor: "#0076D1" }} />
              <span className="absolute top-1.5 right-1.5 w-3 h-3 border-t-[2.5px] border-r-[2.5px] rounded-tr" style={{ borderColor: "#0076D1" }} />
              <span className="absolute bottom-1.5 left-1.5 w-3 h-3 border-b-[2.5px] border-l-[2.5px] rounded-bl" style={{ borderColor: "#0076D1" }} />
              <span className="absolute bottom-1.5 right-1.5 w-3 h-3 border-b-[2.5px] border-r-[2.5px] rounded-br" style={{ borderColor: "#0076D1" }} />

              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`${hotel.shortName} QR`} className="w-32 h-32 sm:w-40 sm:h-40 block" />
              ) : (
                <div className="w-32 h-32 sm:w-40 sm:h-40 flex items-center justify-center text-xs text-slate-400">
                  Generating QR…
                </div>
              )}
            </div>

            <div className="mt-2 text-[11px] sm:text-xs font-semibold" style={{ color: "#0F172A" }}>
              Scan to sign up or log in
            </div>

            {/* Hotel Login ID Footer Strip */}
            <div
              className="mt-2.5 px-3 py-2 rounded-xl flex items-center justify-between gap-2"
              style={{
                background: "#F4F6FA",
                border: "1px solid #DCE3EE",
              }}
            >
              <span className="text-[11px] font-semibold" style={{ color: "#585C6A" }}>
                Hotel login ID
              </span>
              <span className="text-[13px] sm:text-sm font-bold tracking-wide font-mono" style={{ color: "#0F172A" }}>
                {hotel.code}
              </span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="grid grid-cols-2 gap-2 mb-2 no-print">
          <button
            onClick={handlePrint}
            className="h-9 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            <Printer size={14} />
            <span>Print QR Card</span>
          </button>
          <button
            onClick={handleDownloadPng}
            className="h-9 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            <Download size={14} />
            <span>Download PNG</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 no-print">
          <button
            onClick={handleCopy}
            className="h-9 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            <Copy size={14} />
            <span>{copied ? "Copied link" : "Copy link"}</span>
          </button>
          <button
            onClick={() =>
              shareWhatsAppText(
                `CONCEPT N CONTACT — ${hotel.name}\nHotel login ID: ${hotel.code}\nOpen portal with link:\n${inviteUrl}`
              )
            }
            className="h-9 rounded-full text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: "var(--blue-primary)" }}
          >
            <Share2 size={14} />
            <span>Send on WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
}
