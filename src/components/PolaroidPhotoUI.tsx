import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, X, ZoomIn } from 'lucide-react';
import {
  PHOTO_FRAME_STYLE_MAP,
  PHOTO_FRAME_STYLES,
  type PhotoFrameStyleId,
} from '../../shared/giftCatalog';
import { formatBytes, optimizeAndStripExifImage } from '../utils/media';

export interface SelectedPhotoDraft {
  blob: Blob;
  mimeType: string;
  previewUrl: string;
  fileName: string;
  frameStyle: PhotoFrameStyleId;
  caption: string;
}

/**
 * Tactile Polaroid card rendering any of the 4 festive frames
 * (Classic Polaroid, Starry Night, Pasko Gold, Holly) with tap-to-zoom affordance.
 */
export function FramedPolaroidCard({
  src,
  frameStyle = 'classic',
  caption = '',
  alt = 'Uploaded keepsake photo',
  onZoom,
  compact = false,
  className = '',
}: {
  src: string;
  frameStyle?: PhotoFrameStyleId;
  caption?: string;
  alt?: string;
  onZoom?: () => void;
  compact?: boolean;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const spec = PHOTO_FRAME_STYLE_MAP[frameStyle] ?? PHOTO_FRAME_STYLE_MAP.classic;

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const fallbackLabel =
    frameStyle === 'pasko-gold'
      ? 'Maligayang Pasko'
      : frameStyle === 'starry-night'
        ? 'Starry Holiday Memory'
        : frameStyle === 'holly'
          ? 'Merry Christmas'
          : 'Wrapped with love';

  const content = (
    <div
      className={`relative overflow-hidden rounded-[6px] shadow-[0_14px_34px_rgba(32,20,16,0.18)] transition-transform duration-200 ${
        onZoom ? 'group-hover:scale-[1.015]' : ''
      } ${compact ? 'p-2.5 pb-6' : 'p-3.5 pb-8'} ${className}`}
      style={{
        backgroundColor: spec.frameBgHex,
        border: `2px solid ${spec.trimHex}`,
      }}
    >
      {/* Subtle decorative corner ornaments for Starry Night, Pasko Gold, and Holly */}
      {frameStyle === 'starry-night' && (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 28 28"
            className="pointer-events-none absolute left-1.5 top-1.5 h-5 w-5"
          >
            <path
              d="M14 2 L16.2 11.8 L26 14 L16.2 16.2 L14 26 L11.8 16.2 L2 14 L11.8 11.8 Z"
              fill="#F5D376"
            />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 28 28"
            className="pointer-events-none absolute bottom-1.5 right-1.5 h-5 w-5"
          >
            <path
              d="M14 2 L16.2 11.8 L26 14 L16.2 16.2 L14 26 L11.8 16.2 L2 14 L11.8 11.8 Z"
              fill="#F5D376"
            />
          </svg>
        </>
      )}

      {frameStyle === 'pasko-gold' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-[3px] border border-[#D49E32]/45"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute right-2 bottom-2 h-4 w-4 text-[#D49E32]"
          >
            <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <polygon
              points="12,4 14,9.5 19.8,9.8 15.2,13.2 16.8,18.8 12,15.5 7.2,18.8 8.8,13.2 4.2,9.8 10,9.5"
              fill="currentColor"
            />
          </svg>
        </>
      )}

      {frameStyle === 'holly' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-[3px] border border-[#FFF6EB]/40"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 36 24"
            className="pointer-events-none absolute right-2 bottom-1.5 h-5 w-7"
          >
            <ellipse cx="11" cy="11" rx="8" ry="4" transform="rotate(-24 11 11)" fill="#1E8C4F" />
            <ellipse cx="25" cy="14" rx="7.5" ry="3.8" transform="rotate(20 25 14)" fill="#1E8C4F" />
            <circle cx="18" cy="12" r="3" fill="#FF4D5E" />
            <circle cx="14.5" cy="14.5" r="2.5" fill="#FF4D5E" />
            <circle cx="21" cy="10" r="2.4" fill="#FF4D5E" />
          </svg>
        </>
      )}

      {/* Square instant photo window */}
      <div
        className="relative aspect-square w-full overflow-hidden rounded-[2px] bg-[#1D1B1A]"
        style={{
          border: `1.5px solid ${frameStyle === 'classic' ? 'rgba(58,45,40,0.14)' : spec.trimHex}`,
        }}
      >
        {!imgError ? (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#2A2523] p-4 text-center text-xs text-[#F3ECE6]/80">
            <Camera className="h-6 w-6 opacity-70" aria-hidden="true" />
            <span>Keepsake photo</span>
          </div>
        )}

        {onZoom && !imgError && (
          <span className="pointer-events-none absolute right-2 bottom-2 flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white opacity-90 transition-opacity group-hover:opacity-100">
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            Zoom
          </span>
        )}
      </div>

      {/* Bottom Polaroid chin caption */}
      <p
        className={`mt-2.5 text-center font-display italic leading-snug ${
          compact ? 'text-xs' : 'text-sm'
        }`}
        style={{
          color: spec.textHex,
          opacity: caption.trim() ? 0.96 : 0.6,
        }}
      >
        {caption.trim() || fallbackLabel}
      </p>
    </div>
  );

  if (!onZoom) return content;

  return (
    <button
      type="button"
      onClick={onZoom}
      className="group block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2F40] focus-visible:ring-offset-2"
      aria-label="Open full-size Polaroid photo"
    >
      {content}
    </button>
  );
}

/**
 * Full-screen tap-to-zoom Polaroid Lightbox Modal (Escape & click-backdrop to close).
 */
export function PolaroidLightboxModal({
  open,
  src,
  frameStyle = 'classic',
  caption = '',
  onClose,
}: {
  open: boolean;
  src: string | null;
  frameStyle?: PhotoFrameStyleId;
  caption?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-size keepsake photo"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 sm:p-8"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[440px]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close photo zoom"
          className="absolute -top-12 right-0 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#2F2520] shadow-md transition-transform hover:scale-105"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <FramedPolaroidCard
          src={src}
          frameStyle={frameStyle}
          caption={caption}
          alt={caption || 'Full-size Polaroid keepsake'}
        />
      </div>
    </div>
  );
}

/**
 * Shared Photo Uploader + 4-Frame Style Picker + Caption control used across
 * Single Gift Boxes, Christmas Tree Rooms, and Secret Boxes.
 */
export function PhotoPickerPanel({
  photo,
  frameStyle,
  caption,
  onSelectPhoto,
  onRemovePhoto,
  onChangeFrame,
  onChangeCaption,
  onZoomPreview,
  compact = false,
}: {
  photo: SelectedPhotoDraft | null;
  frameStyle: PhotoFrameStyleId;
  caption: string;
  onSelectPhoto: (draft: SelectedPhotoDraft) => void;
  onRemovePhoto: () => void;
  onChangeFrame: (style: PhotoFrameStyleId) => void;
  onChangeCaption: (val: string) => void;
  onZoomPreview?: () => void;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const optimized = await optimizeAndStripExifImage(file, 1200, 0.85);
      const previewUrl = URL.createObjectURL(optimized.blob);
      onSelectPhoto({
        blob: optimized.blob,
        mimeType: optimized.mimeType,
        previewUrl,
        fileName: file.name,
        frameStyle,
        caption,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setCompressing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => handleFileChange(e.target.files?.[0])}
        className="sr-only"
        aria-label="Upload a photo keepsake"
      />

      {!photo ? (
        <button
          type="button"
          disabled={compressing}
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#DFD1C4] bg-[#FCF8F3] px-4 py-5 text-center transition-colors hover:border-[#DC2F40] hover:bg-[#FFF9F4] disabled:opacity-60"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FBE9EC] text-[#DC2F40]">
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#3A2D28]">
              {compressing ? 'Preparing your Polaroid…' : 'Upload a photo (JPG, PNG, WebP)'}
            </p>
            <p className="mt-0.5 text-[11px] text-[#7D6D63]">
              Appears as a 3D Polaroid inside the box · EXIF location auto-stripped
            </p>
          </div>
        </button>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-[#EAE0D7] bg-[#FCF8F4] p-2.5">
          <div className={compact ? 'w-20 shrink-0' : 'w-24 shrink-0'}>
            <FramedPolaroidCard
              src={photo.previewUrl}
              frameStyle={frameStyle}
              caption={caption}
              compact
              onZoom={onZoomPreview}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-2 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-semibold text-[#3A2D28]">{photo.fileName}</p>
              <span className="shrink-0 text-[11px] text-[#7D6D63]">
                {formatBytes(photo.blob.size)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={compressing}
                onClick={() => inputRef.current?.click()}
                className="rounded-lg border border-[#E1D4C8] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#3A2D28] hover:border-[#DC2F40]"
              >
                Replace photo
              </button>
              <button
                type="button"
                onClick={onRemovePhoto}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F2CFD4] bg-[#FFF5F6] px-2.5 py-1.5 text-[11px] font-medium text-[#B92234] hover:bg-[#FDE9EC]"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-[#B92234]">
          {error}
        </p>
      )}

      {/* 4 Frame Style Selector */}
      <div>
        <p className="mb-1.5 text-[11px] font-medium text-[#7B6B61]">Polaroid frame style</p>
        <div className="grid grid-cols-2 gap-1.5">
          {PHOTO_FRAME_STYLES.map((style) => {
            const active = frameStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => onChangeFrame(style.id)}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-[#DC2F40] bg-[#FFF4F6]'
                    : 'border-[#EAE0D7] bg-white hover:border-[#D6C6B8]'
                }`}
              >
                <span
                  className="h-5 w-4 shrink-0 rounded-[2px]"
                  style={{
                    backgroundColor: style.frameBgHex,
                    border: `2px solid ${style.trimHex}`,
                  }}
                />
                <span className="truncate text-xs font-medium text-[#3A2D28]">{style.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional handwritten caption */}
      <div>
        <label className="mb-1 block text-[11px] font-medium text-[#7B6B61]">
          Polaroid caption <span className="font-normal opacity-75">(optional)</span>
        </label>
        <input
          type="text"
          maxLength={60}
          value={caption}
          onChange={(e) => onChangeCaption(e.target.value)}
          placeholder="e.g. Our favorite December memory"
          className="w-full rounded-xl border border-[#E6DCD3] bg-white px-3 py-2 text-xs text-[#3A2D28] placeholder:text-[#A89A90] focus:border-[#DC2F40] focus:outline-none"
        />
      </div>
    </div>
  );
}
