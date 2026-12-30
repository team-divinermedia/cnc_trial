"use client";

import React, { useRef, useState } from "react";
import { Check, Fingerprint, KeyRound, PenTool, Sparkles, X } from "lucide-react";
import { ChalanSignature, SignMethod, SignStage } from "@/types/laundry";

interface SignatureModalProps {
  stage: SignStage;
  stageTitle: string;
  summaryLine: string;
  suggestedPeople: { name: string; phone: string; pin: string; savedSignature: string }[];
  onClose: () => void;
  onConfirm: (sig: ChalanSignature) => void;
}

export function SignatureModal({
  stage,
  stageTitle,
  summaryLine,
  suggestedPeople,
  onClose,
  onConfirm,
}: SignatureModalProps) {
  const [selectedPersonIdx, setSelectedPersonIdx] = useState(0);
  const [customName, setCustomName] = useState("");
  const [customPhone, setCustomPhone] = useState("");
  const [method, setMethod] = useState<SignMethod>("pin");
  const [pinInput, setPinInput] = useState("");
  const [biometricVerified, setBiometricVerified] = useState(false);
  const [drawnData, setDrawnData] = useState<string>("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const person = suggestedPeople[selectedPersonIdx];
  const signerName = customName.trim() || person?.name || "Staff Member";
  const signerPhone = customPhone.trim() || person?.phone || "";

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = "#0076D1";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    drawingRef.current = true;
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
    if (canvasRef.current) {
      setDrawnData(canvasRef.current.toDataURL());
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setDrawnData("");
  };

  const canConfirm =
    method === "tap" ||
    (method === "pin" && pinInput.length >= 4) ||
    (method === "fingerprint" && biometricVerified) ||
    (method === "draw" && Boolean(drawnData));

  const handleConfirm = () => {
    const now = new Date();
    const stamp = `${now.toLocaleDateString("en-GB")} · ${now.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
    onConfirm({
      stage,
      signerName,
      signerPhone,
      method,
      signatureData:
        method === "draw"
          ? drawnData
          : method === "tap"
          ? person?.savedSignature ?? signerName
          : undefined,
      signedAt: stamp,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] h-[100dvh] bg-black/55 flex items-center justify-center px-4 pt-4 pb-8 sm:p-6"
      onClick={onClose}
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
            <h3 className="text-base font-bold m-0">{stageTitle}</h3>
            <p className="text-xs mt-0.5 m-0" style={{ color: "var(--ink-secondary)" }}>
              {summaryLine}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
            style={{ background: "var(--bg-subtle)" }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Person selector */}
        {suggestedPeople.length > 0 && (
          <div className="mb-3">
            <div className="text-xs font-semibold mb-1.5" style={{ color: "var(--ink-secondary)" }}>
              Who is signing?
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suggestedPeople.map((p, idx) => {
                const active = selectedPersonIdx === idx && !customName;
                return (
                  <button
                    key={p.name}
                    onClick={() => {
                      setSelectedPersonIdx(idx);
                      setCustomName("");
                    }}
                    className="h-9 px-3 rounded-full text-xs font-semibold cursor-pointer"
                    style={{
                      background: active ? "var(--mono-cta-bg)" : "var(--bg-subtle)",
                      color: active ? "var(--mono-cta-ink)" : "var(--ink-primary)",
                      border: "1px solid var(--border-hairline)",
                    }}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 mb-4">
          <input
            type="text"
            placeholder="Or enter signer name"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="h-10 px-3 rounded-xl text-xs outline-none"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          />
          <input
            type="tel"
            placeholder="Phone (optional)"
            value={customPhone}
            onChange={(e) => setCustomPhone(e.target.value)}
            className="h-10 px-3 rounded-xl text-xs outline-none"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          />
        </div>

        {/* 4 Method Tabs */}
        <div className="grid grid-cols-4 gap-1.5 mb-4">
          {(
            [
              { id: "pin", label: "PIN", Icon: KeyRound },
              { id: "fingerprint", label: "Biometric", Icon: Fingerprint },
              { id: "tap", label: "Tap sign", Icon: Sparkles },
              { id: "draw", label: "Draw", Icon: PenTool },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = method === id;
            return (
              <button
                key={id}
                onClick={() => setMethod(id)}
                className="h-14 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer"
                style={{
                  background: active ? "var(--blue-tint)" : "var(--bg-subtle)",
                  color: active ? "var(--blue-text)" : "var(--ink-secondary)",
                  border: active ? "1px solid var(--blue-text)" : "1px solid var(--border-hairline)",
                }}
              >
                <Icon size={16} strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Method body */}
        {method === "pin" && (
          <div className="mb-4">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter 4-digit staff PIN (any 4 digits for demo)"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              className="w-full h-12 px-4 rounded-xl text-center text-lg font-bold tracking-widest tnum outline-none"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-strong)" }}
            />
          </div>
        )}

        {method === "fingerprint" && (
          <div
            className="p-5 rounded-xl flex flex-col items-center gap-3 mb-4"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            <button
              onClick={() => setBiometricVerified(true)}
              className="w-16 h-16 rounded-full flex items-center justify-center cursor-pointer"
              style={{
                background: biometricVerified ? "var(--blue-primary)" : "var(--bg-elevated)",
                color: biometricVerified ? "#FFFFFF" : "var(--blue-text)",
                border: "1px solid var(--blue-text)",
              }}
            >
              {biometricVerified ? <Check size={28} /> : <Fingerprint size={28} />}
            </button>
            <div className="text-xs font-semibold">
              {biometricVerified
                ? `Biometric verified for ${signerName}`
                : "Tap sensor icon to verify device fingerprint"}
            </div>
          </div>
        )}

        {method === "tap" && (
          <div
            className="p-4 rounded-xl text-center mb-4"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border-hairline)" }}
          >
            <div className="text-xs mb-1" style={{ color: "var(--ink-secondary)" }}>
              Saved authority signature on file
            </div>
            <div className="text-2xl font-bold italic" style={{ color: "var(--blue-text)" }}>
              {person?.savedSignature ?? signerName}
            </div>
          </div>
        )}

        {method === "draw" && (
          <div className="mb-4">
            <canvas
              ref={canvasRef}
              width={360}
              height={130}
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerLeave={endDraw}
              className="w-full h-[130px] rounded-xl touch-none cursor-crosshair"
              style={{ background: "var(--bg-subtle)", border: "1px dashed var(--border-strong)" }}
            />
            <div className="flex justify-between items-center mt-1.5">
              <span className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                Sign with finger or stylus above
              </span>
              <button
                onClick={clearCanvas}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: "var(--blue-text)" }}
              >
                Clear pad
              </button>
            </div>
          </div>
        )}

        <button
          disabled={!canConfirm}
          onClick={handleConfirm}
          className="w-full h-[50px] rounded-full text-sm font-bold text-white cursor-pointer disabled:opacity-40"
          style={{ background: "var(--blue-primary)" }}
        >
          Confirm &amp; sign chalan
        </button>
      </div>
    </div>
  );
}
