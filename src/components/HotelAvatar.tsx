"use client";

import React from "react";
import { Hotel } from "@/types/laundry";

interface HotelAvatarProps {
  hotel: Pick<Hotel, "shortName" | "name" | "logoUrl">;
  size?: "sm" | "md" | "circle" | "lg";
  highlighted?: boolean;
  tone?: "blue" | "dark";
}

const SIZE_CLASSES: Record<NonNullable<HotelAvatarProps["size"]>, string> = {
  sm: "w-8 h-8 text-[11px]",
  md: "w-10 h-10 text-xs",
  circle: "w-12 h-12 text-sm",
  lg: "w-16 h-16 text-lg",
};

/**
 * Displays a hotel's uploaded logo or clean two-letter initials fallback.
 */
export function HotelAvatar({ hotel, size = "md", highlighted = false, tone = "blue" }: HotelAvatarProps) {
  const initials = hotel.shortName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (hotel.logoUrl) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden shrink-0 bg-white flex items-center justify-center`}
        style={{
          border: "1px solid var(--border-hairline)",
          boxShadow: "var(--card-float-shadow)",
        }}
      >
        <img
          src={hotel.logoUrl}
          alt={`${hotel.name} logo`}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const activeBg = tone === "dark" ? "var(--mono-cta-bg)" : "var(--blue-primary)";
  const activeInk = tone === "dark" ? "var(--mono-cta-ink)" : "#FFFFFF";

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full flex items-center justify-center shrink-0 font-bold`}
      style={{
        background: highlighted ? activeBg : "var(--bg-subtle)",
        color: highlighted ? activeInk : "var(--ink-primary)",
        border: highlighted ? "none" : "1px solid var(--border-hairline)",
      }}
    >
      {initials}
    </div>
  );
}

/**
 * Resizes and compresses an uploaded image file to a crisp square Data URL
 * suitable for local state / backend multipart upload preview.
 */
export async function compressLogoFile(file: File, maxSize = 256): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Invalid image"));
    el.src = dataUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, maxSize, maxSize);

  const scale = Math.min(maxSize / img.width, maxSize / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const dx = (maxSize - drawW) / 2;
  const dy = (maxSize - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);

  return canvas.toDataURL("image/png", 0.9);
}
