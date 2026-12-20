import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Box, Layers } from 'lucide-react';
import { GiftScene2D, type GiftSceneProps } from './GiftScene2D';

const LazyGiftScene3D = lazy(() =>
  import('./GiftScene3D').then((m) => ({ default: m.GiftScene3D }))
);

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function supportsWebGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Progressive 3D/2D Gift Viewport.
 * Lazy-loads Three.js only when WebGL is supported and reduced-motion is not forced,
 * and allows the user to switch between 3D and 2D modes cleanly at any time.
 */
export function GiftViewport(props: GiftSceneProps & { defaultMode?: '3d' | '2d'; className?: string }) {
  const { defaultMode = '3d', className = 'h-[360px] sm:h-[420px]', ...sceneProps } = props;
  const [webglOk, setWebglOk] = useState<boolean>(() => supportsWebGl());
  const [mode, setMode] = useState<'3d' | '2d'>(() => {
    if (prefersReducedMotion()) return '2d';
    return defaultMode === '3d' && supportsWebGl() ? '3d' : '2d';
  });

  useEffect(() => {
    if (!webglOk) setMode('2d');
  }, [webglOk]);

  const handleWebGlError = useCallback(() => {
    setWebglOk(false);
    setMode('2d');
  }, []);

  const isDarkRoom = sceneProps.roomMood === 'gift-room';

  return (
    <div className={`relative w-full ${className}`}>
      {mode === '3d' && webglOk ? (
        <Suspense fallback={<GiftScene2D {...sceneProps} />}>
          <LazyGiftScene3D {...sceneProps} onWebGlError={handleWebGlError} />
        </Suspense>
      ) : (
        <GiftScene2D {...sceneProps} />
      )}

      {/* Subtle corner mode toggle — solid surface (no backdrop-blur over WebGL) */}
      <div className="absolute right-3 bottom-3 z-10 flex items-center gap-2">
        {mode === '3d' && (
          <span
            className={`hidden rounded-md px-2.5 py-1 text-xs sm:inline-block ${
              isDarkRoom
                ? 'bg-[#131C18]/90 text-[#E6DED2]'
                : 'bg-[#FAF7F2]/95 text-[#57534E] border border-[#1C1917]/10'
            }`}
          >
            Drag to rotate
          </span>
        )}
        {webglOk && (
          <button
            type="button"
            onClick={() => setMode((m) => (m === '3d' ? '2d' : '3d'))}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              isDarkRoom
                ? 'bg-[#1D2B24] text-[#FAF7F2] border border-white/15 hover:bg-[#273830]'
                : 'bg-[#FFFFFF] text-[#1C1917] border border-[#1C1917]/15 hover:bg-[#F3EDE3]'
            }`}
            aria-label={mode === '3d' ? 'Switch to 2D illustrated view' : 'Switch to interactive 3D view'}
          >
            {mode === '3d' ? (
              <>
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                2D view
              </>
            ) : (
              <>
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                3D view
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
