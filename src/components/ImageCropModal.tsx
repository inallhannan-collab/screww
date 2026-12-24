import React, { useState, useCallback } from "react";
import Cropper from "react-easy-crop";
import type { Area, Point } from "react-easy-crop";
import * as SliderPrimitive from "@radix-ui/react-slider";
import {
  Dialog,
  DialogContent,
  DialogSrOnly,
} from "@/components/ui/dialog";
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Check,
  X,
  Crop as CropIcon,
  RotateCcw as ResetIcon,
  Circle,
  Square,
  Loader2,
} from "lucide-react";
import getCroppedImg from "@/utils/cropImage";

export interface ImageCropModalProps {
  isOpen: boolean;
  imageSrc: string | null;
  onClose: () => void;
  onCropSave: (croppedFile: File, croppedPreviewUrl: string) => Promise<void> | void;
  aspectRatio?: number;
  title?: string;
  description?: string;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  imageSrc,
  onClose,
  onCropSave,
  aspectRatio = 1,
  title = "Edit Profile Photo",
  description = "Crop and adjust your contractor profile photo",
}) => {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [cropShape, setCropShape] = useState<"round" | "rect">("round");
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const onCropComplete = useCallback((_croppedArea: Area, croppedAreaPixels: Area) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const handleReset = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
  };

  const handleRotateLeft = () => {
    setRotation((prev) => (prev - 90 + 360) % 360);
  };

  const handleRotateRight = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  const handleApplyCrop = async () => {
    if (!imageSrc || !croppedAreaPixels) return;

    try {
      setIsProcessing(true);
      const { file, url } = await getCroppedImg(
        imageSrc,
        croppedAreaPixels,
        rotation,
        { horizontal: false, vertical: false },
        cropShape
      );
      await onCropSave(file, url);
      onClose();
    } catch (e) {
      console.error("Error cropping image:", e);
    } finally {
      setIsProcessing(false);
    }
  };

  // Subtle dark checkerboard pattern so transparent logos and dark images remain visible
  const checkerboardStyle: React.CSSProperties = {
    backgroundColor: "#000000",
    backgroundImage: `
      linear-gradient(45deg, #111111 25%, transparent 25%),
      linear-gradient(-45deg, #111111 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #111111 75%),
      linear-gradient(-45deg, transparent 75%, #111111 75%)
    `,
    backgroundSize: "16px 16px",
    backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !isProcessing) onClose(); }}>
      <DialogContent className="sm:max-w-lg max-w-[96vw] max-h-[92vh] sm:max-h-[90vh] p-0 flex flex-col overflow-hidden bg-[#111111] text-[#FFFFFF] border border-[#333333] rounded-2xl shadow-2xl [&>button:last-child]:hidden">
        <DialogSrOnly title="Crop image" description="Move and zoom the picture to choose the part to keep." />
        {/* Scoped CSS for monochrome cropper boundaries and subtle grey grid */}
        <style>{`
          .cropper-area-monochrome {
            border: 2px solid #FFFFFF !important;
            box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.75) !important;
          }
          .cropper-area-monochrome::before,
          .cropper-area-monochrome::after {
            border-color: #808080 !important;
            opacity: 0.35 !important;
          }
          .reactEasyCrop_CropAreaGrid {
            color: #808080 !important;
            opacity: 0.35 !important;
          }
        `}</style>

        {/* 1. Header (Fixed at top): Title, short subtitle, and minimalist close button */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#111111] border-b border-[#333333]">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-[#FFFFFF] tracking-tight">
              {title}
            </h2>
            <p className="text-xs text-[#808080]">
              {description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#808080] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] border border-transparent hover:border-[#333333] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Middle Container: Ensures workspace and controls scale smoothly */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
          {/* 2. Crop Shape: Circle and Square clearly labeled */}
          <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-2 bg-[#1A1A1A] border-b border-[#333333]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#808080]">Crop Shape</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCropShape("round")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF] ${
                  cropShape === "round"
                    ? "bg-[#FFFFFF] text-[#000000] border-[#FFFFFF] shadow-xs"
                    : "bg-[#1A1A1A] text-[#FFFFFF] border-[#333333] hover:bg-[#111111]"
                }`}
              >
                <Circle className="w-3.5 h-3.5" />
                <span>Circle</span>
              </button>
              <button
                type="button"
                onClick={() => setCropShape("rect")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF] ${
                  cropShape === "rect"
                    ? "bg-[#FFFFFF] text-[#000000] border-[#FFFFFF] shadow-xs"
                    : "bg-[#1A1A1A] text-[#FFFFFF] border-[#333333] hover:bg-[#111111]"
                }`}
              >
                <Square className="w-3.5 h-3.5" />
                <span>Square</span>
              </button>
            </div>
          </div>

          {/* 3. Image preview / Cropping workspace (Responsive height fits all viewports) */}
          <div
            className="relative w-full h-[240px] sm:h-[280px] shrink-0 select-none overflow-hidden flex items-center justify-center border-b border-[#333333]"
            style={checkerboardStyle}
          >
            {imageSrc ? (
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={aspectRatio}
                cropShape={cropShape}
                showGrid={true}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onRotationChange={setRotation}
                onCropComplete={onCropComplete}
                style={{
                  containerStyle: {
                    backgroundColor: "transparent",
                  },
                  cropAreaStyle: {
                    borderColor: "#FFFFFF",
                    borderWidth: 2,
                    borderStyle: "solid",
                    color: "#808080",
                  },
                }}
                classes={{
                  containerClassName: "cropper-container-monochrome relative w-full h-full",
                  cropAreaClassName: "cropper-area-monochrome",
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-[#808080] gap-2">
                <CropIcon className="w-8 h-8 animate-pulse text-[#808080]" />
                <p className="text-xs text-[#808080]">No image loaded</p>
              </div>
            )}

            {/* Quick Helper Overlay */}
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#111111]/90 backdrop-blur-xs text-[11px] font-medium text-[#808080] border border-[#333333] pointer-events-none select-none">
              Scroll to zoom · Drag to reposition
            </div>
          </div>

          {/* 4. Controls: Compact Zoom Slider & Rotation Toolbar */}
          <div className="p-3.5 sm:p-4 bg-[#111111] space-y-3 shrink-0">
            {/* Zoom Slider */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, +(z - 0.2).toFixed(2)))}
                className="text-[#808080] hover:text-[#FFFFFF] p-1.5 rounded-lg hover:bg-[#1A1A1A] transition-colors cursor-pointer border border-transparent hover:border-[#333333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <div className="flex-1">
                <SliderPrimitive.Root
                  value={[zoom]}
                  min={1}
                  max={3}
                  step={0.02}
                  onValueChange={(val) => setZoom(val[0])}
                  className="relative flex w-full touch-none select-none items-center cursor-pointer"
                  aria-label="Zoom Image"
                >
                  <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-[#333333]">
                    <SliderPrimitive.Range className="absolute h-full bg-[#FFFFFF]" />
                  </SliderPrimitive.Track>
                  <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border-2 border-[#FFFFFF] bg-[#000000] shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111111] cursor-grab active:cursor-grabbing" />
                </SliderPrimitive.Root>
              </div>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)))}
                className="text-[#808080] hover:text-[#FFFFFF] p-1.5 rounded-lg hover:bg-[#1A1A1A] transition-colors cursor-pointer border border-transparent hover:border-[#333333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <span className="text-xs text-[#808080] w-10 text-right font-mono select-none">
                {zoom.toFixed(1)}x
              </span>
            </div>

            {/* Rotation controls toolbar and Reset */}
            <div className="flex items-center justify-between pt-0.5">
              <div className="inline-flex items-center gap-1.5 p-1 bg-[#1A1A1A] border border-[#333333] rounded-xl">
                <button
                  type="button"
                  onClick={handleRotateLeft}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#FFFFFF] hover:text-[#FFFFFF] hover:bg-[#111111] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
                  title="Rotate Left 90°"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#808080]" />
                  <span className="hidden sm:inline">Rotate Left</span>
                </button>
                <button
                  type="button"
                  onClick={handleRotateRight}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#FFFFFF] hover:text-[#FFFFFF] hover:bg-[#111111] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
                  title="Rotate Right 90°"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#808080]" />
                  <span className="hidden sm:inline">Rotate Right</span>
                </button>
                <div className="h-4 w-px bg-[#333333] mx-0.5" />
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#808080] hover:text-[#FFFFFF] hover:bg-[#111111] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
                  title="Reset All Adjustments"
                >
                  <ResetIcon className="w-3.5 h-3.5 text-[#808080]" />
                  <span>Reset</span>
                </button>
              </div>

              <span className="text-[11px] text-[#808080] hidden sm:inline select-none">
                {cropShape === "round" ? "Circular DP" : "Square DP"}
              </span>
            </div>
          </div>
        </div>

        {/* 5. Footer (Always Pinned & Fully Visible at bottom): Cancel text button & Save Photo primary button */}
        <div className="shrink-0 px-4 sm:px-5 py-3 sm:py-3.5 bg-[#111111] border-t border-[#333333] flex items-center justify-end gap-3 z-20">
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="px-4 py-2 text-xs font-semibold text-[#808080] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] rounded-xl transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            disabled={isProcessing || !imageSrc}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-[#000000] bg-[#FFFFFF] hover:bg-[#E5E5E5] active:bg-[#CCCCCC] rounded-xl transition-colors cursor-pointer disabled:opacity-50 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#000000]" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Save Photo</span>
              </>
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ImageCropModal;
