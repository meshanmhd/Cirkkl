"use client";

import { useEffect, useRef, useState } from "react";
import { Move, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { canvasToOptimizedFile, formatFileSize } from "@/lib/image-upload";

export interface ImageCropModalProps {
  open: boolean;
  sourceUrl: string | null;
  aspectRatio: number;
  targetWidth: number;
  targetHeight: number;
  baseFileName: string;
  circularGuide?: boolean;
  onCancel: () => void;
  onApply: (file: File, previewUrl: string) => void;
}

export function ImageCropModal({
  open,
  sourceUrl,
  aspectRatio,
  targetWidth,
  targetHeight,
  baseFileName,
  circularGuide = false,
  onCancel,
  onApply,
}: ImageCropModalProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 680, h: 340 });
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [applying, setApplying] = useState(false);
  const [cropError, setCropError] = useState("");
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  if (!open || !sourceUrl) return null;

  // Centered crop window inside the stage so cropped sides remain faintly visible through blurred bars
  const maxCropW = stageSize.w * (aspectRatio >= 2 ? 0.84 : 0.72);
  const maxCropH = stageSize.h * 0.78;
  let rawCropW = maxCropW;
  let rawCropH = rawCropW / aspectRatio;
  if (rawCropH > maxCropH) {
    rawCropH = maxCropH;
    rawCropW = rawCropH * aspectRatio;
  }

  const vpW = Math.max(80, Math.round(rawCropW));
  const vpH = Math.max(80, Math.round(rawCropH));
  const leftGap = Math.max(0, Math.round((stageSize.w - vpW) / 2));
  const topGap = Math.max(0, Math.round((stageSize.h - vpH) / 2));

  const getCoverScale = (naturalW: number, naturalH: number) =>
    Math.max(vpW / naturalW, vpH / naturalH);

  const clampOffset = (nextX: number, nextY: number, targetZoom: number) => {
    if (!imgSize) return { x: 0, y: 0 };
    const baseScale = getCoverScale(imgSize.w, imgSize.h);
    const drawnW = imgSize.w * baseScale * targetZoom;
    const drawnH = imgSize.h * baseScale * targetZoom;
    const maxX = Math.max(0, (drawnW - vpW) / 2);
    const maxY = Math.max(0, (drawnH - vpH) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nextX)),
      y: Math.min(maxY, Math.max(-maxY, nextY)),
    };
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, origX: offset.x, origY: offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy, zoom));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleApply = async () => {
    if (!imgSize) return;
    setApplying(true);
    setCropError("");
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        if (sourceUrl.startsWith("http")) {
          el.crossOrigin = "anonymous";
        }
        el.onload = () => resolve(el);
        el.onerror = () =>
          reject(new Error("Could not load this image for cropping. Please re-upload from your device."));
        el.src = sourceUrl;
      });

      const baseScale = getCoverScale(img.naturalWidth, img.naturalHeight);
      const totalScale = baseScale * zoom;
      const drawnW = img.naturalWidth * totalScale;
      const drawnH = img.naturalHeight * totalScale;

      // Top-left of the image relative to the centered crop aperture (leftGap, topGap)
      const leftInAperture = (vpW - drawnW) / 2 + offset.x;
      const topInAperture = (vpH - drawnH) / 2 + offset.y;

      const sx = Math.max(0, -leftInAperture / totalScale);
      const sy = Math.max(0, -topInAperture / totalScale);
      const sWidth = Math.min(img.naturalWidth - sx, vpW / totalScale);
      const sHeight = Math.min(img.naturalHeight - sy, vpH / totalScale);

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context is unavailable.");

      ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, targetWidth, targetHeight);
      const croppedFile = await canvasToOptimizedFile(canvas, baseFileName, 0.85);
      const previewUrl = URL.createObjectURL(croppedFile);
      onApply(croppedFile, previewUrl);
    } catch (err) {
      setCropError(
        err instanceof Error
          ? err.message
          : "Unable to process this image. Please try uploading it from your device."
      );
    } finally {
      setApplying(false);
    }
  };

  const baseScale = imgSize ? getCoverScale(imgSize.w, imgSize.h) : 1;
  const renderedWidth = imgSize ? imgSize.w * baseScale * zoom : undefined;
  const renderedHeight = imgSize ? imgSize.h * baseScale * zoom : undefined;
  const isHttpSource = sourceUrl.startsWith("http");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-3xl max-h-[92vh] bg-white rounded-2xl border border-[#E5E5EA]/80 shadow-[0_24px_80px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col">
        {/* Body */}
        <div className="p-2.5 sm:p-3.5 flex flex-col gap-3 overflow-y-auto">
          {/* Interactive Crop Stage */}
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full h-[270px] sm:h-[360px] rounded-xl overflow-hidden bg-[#0E0E10] select-none touch-none cursor-grab active:cursor-grabbing"
          >
            {/* Full source image behind translucent blurred outer bars */}
            <img
              src={sourceUrl}
              alt="Crop preview"
              crossOrigin={isHttpSource ? "anonymous" : undefined}
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setImgSize({ w: el.naturalWidth, h: el.naturalHeight });
                setOffset({ x: 0, y: 0 });
                setZoom(1);
                setCropError("");
              }}
              onError={() => {
                setCropError("Failed to load image for framing. Try choosing the file again.");
              }}
              style={
                renderedWidth && renderedHeight
                  ? {
                      width: renderedWidth,
                      height: renderedHeight,
                      left: "50%",
                      top: "50%",
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                    }
                  : { width: "100%", height: "100%", objectFit: "contain" }
              }
              className="absolute max-w-none pointer-events-none"
            />

            {/* 4 Frosted Translucent Blurred Bars around the crop window */}
            <div
              style={{ top: 0, left: 0, right: 0, height: topGap }}
              className="pointer-events-none absolute bg-black/55 backdrop-blur-[6px]"
            />
            <div
              style={{ top: topGap + vpH, left: 0, right: 0, bottom: 0 }}
              className="pointer-events-none absolute bg-black/55 backdrop-blur-[6px]"
            />
            <div
              style={{ top: topGap, height: vpH, left: 0, width: leftGap }}
              className="pointer-events-none absolute bg-black/55 backdrop-blur-[6px]"
            />
            <div
              style={{ top: topGap, height: vpH, left: leftGap + vpW, right: 0 }}
              className="pointer-events-none absolute bg-black/55 backdrop-blur-[6px]"
            />

            {/* Active Clear Crop Aperture */}
            <div
              style={{ top: topGap, left: leftGap, width: vpW, height: vpH }}
              className="pointer-events-none absolute border border-white/75"
            >
              {/* Rule-of-thirds grid */}
              <div
                className={`absolute inset-0 grid grid-cols-3 grid-rows-3 transition-opacity duration-150 ${
                  dragging ? "opacity-100" : "opacity-55"
                }`}
              >
                <div className="border-r border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-b border-white/20" />
                <div className="border-r border-white/20" />
                <div className="border-r border-white/20" />
                <div />
              </div>

              {/* Optional circular preview guide for 1:1 profile pictures */}
              {circularGuide && (
                <div className="absolute inset-0 rounded-full border border-dashed border-white/50" />
              )}
            </div>

            {/* Floating helper pill */}
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white/90 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Move size={11} className="text-[#cfe467]" />
              Drag to frame · {targetWidth} × {targetHeight} px
            </div>
          </div>

          {cropError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[12px] font-medium">
              {cropError}
            </div>
          )}

          {/* Controls row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 min-w-[210px]">
              <button
                type="button"
                onClick={() => handleZoomChange(zoom - 0.15)}
                className="w-8 h-8 rounded-lg border border-[#E5E5EA] bg-[#F7F7F8] text-[#111111] flex items-center justify-center hover:bg-[#E5E5EA] transition-colors shrink-0"
                aria-label="Zoom out"
              >
                <ZoomOut size={14} />
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                className="flex-1 accent-[#111111] cursor-pointer"
                aria-label="Zoom level"
              />
              <button
                type="button"
                onClick={() => handleZoomChange(zoom + 0.15)}
                className="w-8 h-8 rounded-lg border border-[#E5E5EA] bg-[#F7F7F8] text-[#111111] flex items-center justify-center hover:bg-[#E5E5EA] transition-colors shrink-0"
                aria-label="Zoom in"
              >
                <ZoomIn size={14} />
              </button>
              <span className="text-[12px] font-semibold text-[#6E6E73] w-10 text-right tabular-nums shrink-0">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="h-9 px-3 rounded-xl border border-[#E5E5EA] bg-white text-[12px] font-semibold text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw size={13} />
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-3.5 sm:px-4 py-3 border-t border-[#E5E5EA] bg-[#F7F7F8] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-xl border border-[#E5E5EA] bg-white text-[13px] font-semibold text-[#111111] hover:bg-[#F5F5F7] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={applying || !imgSize}
            onClick={handleApply}
            className="h-9 px-5 rounded-xl bg-[#cfe467] hover:bg-[#c5da5b] disabled:opacity-50 text-[#111111] text-[13px] font-semibold inline-flex items-center justify-center transition-colors"
          >
            {applying ? "Optimizing..." : "Apply Framing"}
          </button>
        </div>
      </div>
    </div>
  );
}

export { formatFileSize };
