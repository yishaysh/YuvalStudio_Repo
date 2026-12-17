import React, { useEffect, useId, useRef, useState } from 'react';
import { useAccessibility } from '../contexts/AccessibilityContext';
import {
  STUDIO_LOGO_PATHS,
  STUDIO_LOGO_TRANSFORM,
  STUDIO_LOGO_VIEWBOX,
  StudioLogoMark,
} from './StudioLogoMark';

interface AnimatedLogoProps {
  className?: string;
}

type LogoState = 'playing' | 'settled' | 'static';

interface MaskStrokeConfig {
  id: string;
  d: string;
  strokeWidth: number;
  startMs: number;
  endMs: number;
  easing: 'inOut' | 'in' | 'out';
}

interface AccentDotConfig {
  id: string;
  d: string;
  startMs: number;
  endMs: number;
}

const TOTAL_DURATION_MS = 1850;

/**
 * Purpose-authored SVG mask guide strokes in 902x631 viewBox coordinates.
 * Durations are proportional to path length (~950-1050 viewBox px/s) so stroke tips
 * travel at a uniform, deliberate visual speed across phases.
 */
const MASK_STROKES: readonly MaskStrokeConfig[] = [
  // Phase 1 (0% - 37%): Circular hoop emblem & vertical piercing needle
  {
    id: 'outer-hoop',
    d: 'M 196 126 C 108 120 40 178 36 266 C 32 354 108 424 198 424 C 242 424 270 408 288 396',
    strokeWidth: 72,
    startMs: 0,
    endMs: 560,
    easing: 'inOut',
  },
  {
    id: 'inner-hoop',
    d: 'M 196 126 C 266 134 290 192 286 248 C 282 298 242 322 196 322 C 168 322 148 308 138 292',
    strokeWidth: 48,
    startMs: 140,
    endMs: 520,
    easing: 'inOut',
  },
  {
    id: 'needle-shaft',
    d: 'M 196 78 L 196 574',
    strokeWidth: 46,
    startMs: 180,
    endMs: 660,
    easing: 'inOut',
  },
  {
    id: 'needle-collar',
    d: 'M 142 388 Q 196 368 250 388',
    strokeWidth: 46,
    startMs: 460,
    endMs: 620,
    easing: 'out',
  },
  {
    id: 'needle-guard',
    d: 'M 146 462 Q 196 446 248 462',
    strokeWidth: 46,
    startMs: 520,
    endMs: 680,
    easing: 'out',
  },
  // Phase 2 (25% - 85%): Coherent left-to-right lettering ("Yuval" and cursive script)
  {
    id: 'yuval-wordmark',
    d: 'M 316 250 L 614 250',
    strokeWidth: 98,
    startMs: 460,
    endMs: 860,
    easing: 'inOut',
  },
  {
    id: 'script-main',
    d: 'M 282 402 C 335 400 385 400 425 396 C 446 390 446 348 456 352 C 466 356 468 398 505 400 C 575 402 645 400 720 400 C 758 400 785 400 812 400',
    strokeWidth: 86,
    startMs: 680,
    endMs: 1280,
    easing: 'in',
  },
  {
    id: 'script-tail',
    d: 'M 796 400 C 802 475 796 558 768 564 C 742 568 742 496 772 448 C 795 414 824 404 848 404',
    strokeWidth: 76,
    startMs: 1200,
    endMs: 1580,
    easing: 'out',
  },
];

const BODY_PATHS: readonly string[] = [
  STUDIO_LOGO_PATHS.emblemAndScript,
  STUDIO_LOGO_PATHS.needleTip,
  STUDIO_LOGO_PATHS.letterY,
  STUDIO_LOGO_PATHS.letterU,
  STUDIO_LOGO_PATHS.letterV,
  STUDIO_LOGO_PATHS.letterA,
  STUDIO_LOGO_PATHS.letterL,
];

// Phase 3 (76% - 100%): Decorative pearls & script accent dots revealed only in context
const ACCENT_DOTS: readonly AccentDotConfig[] = [
  { id: 'dot-top-pearl', d: STUDIO_LOGO_PATHS.dotTopPearl, startMs: 1400, endMs: 1600 },
  { id: 'dot-hoop-1', d: STUDIO_LOGO_PATHS.dotHoop1, startMs: 1440, endMs: 1620 },
  { id: 'dot-hoop-2', d: STUDIO_LOGO_PATHS.dotHoop2, startMs: 1480, endMs: 1660 },
  { id: 'dot-hoop-3', d: STUDIO_LOGO_PATHS.dotHoop3, startMs: 1520, endMs: 1700 },
  { id: 'dot-hoop-4', d: STUDIO_LOGO_PATHS.dotHoop4, startMs: 1560, endMs: 1740 },
  { id: 'dot-script-left', d: STUDIO_LOGO_PATHS.dotScriptLeft, startMs: 1540, endMs: 1720 },
  { id: 'dot-script-i', d: STUDIO_LOGO_PATHS.dotScriptI, startMs: 1600, endMs: 1780 },
  { id: 'dot-script-right', d: STUDIO_LOGO_PATHS.dotScriptRight, startMs: 1660, endMs: 1850 },
];

// Module-level guard so the hero intro plays at most once per page load
let hasPlayedHeroLogo = false;

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function applyEasing(t: number, mode: MaskStrokeConfig['easing']): number {
  const x = clamp01(t);
  if (mode === 'in') {
    return 1 - Math.cos((x * Math.PI) / 2);
  }
  if (mode === 'out') {
    return 1 - Math.pow(1 - x, 3);
  }
  // Gentle cubic ease-in-out
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const AnimatedLogo: React.FC<AnimatedLogoProps> = ({ className = '' }) => {
  const { settings } = useAccessibility();
  const maskId = useId();
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(getPrefersReducedMotion);

  const shouldBeStatic = settings.stopAnimations || prefersReducedMotion;

  const [logoState, setLogoState] = useState<LogoState>(() => {
    if (shouldBeStatic) return 'static';
    if (hasPlayedHeroLogo) return 'settled';
    return 'playing';
  });

  const maskStrokeRefs = useRef<(SVGPathElement | null)[]>([]);
  const accentDotRefs = useRef<(SVGPathElement | null)[]>([]);

  // Subscribe to OS prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    setPrefersReducedMotion(mediaQuery.matches);
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  // Immediately settle on complete static artwork if reduced motion or Stop Animations activates
  useEffect(() => {
    if (shouldBeStatic) {
      setLogoState('static');
    }
  }, [shouldBeStatic]);

  // Run the single-play rAF stroke reveal
  useEffect(() => {
    if (shouldBeStatic || logoState !== 'playing') {
      return;
    }
    if (hasPlayedHeroLogo) {
      setLogoState('settled');
      return;
    }

    let rafId = 0;
    let startTimestamp: number | null = null;

    const applyFrame = (elapsedMs: number) => {
      for (let i = 0; i < MASK_STROKES.length; i += 1) {
        const el = maskStrokeRefs.current[i];
        if (!el) continue;
        const stroke = MASK_STROKES[i];
        const raw = (elapsedMs - stroke.startMs) / (stroke.endMs - stroke.startMs);
        const eased = applyEasing(raw, stroke.easing);
        el.style.strokeDashoffset = String(1 - eased);
      }

      for (let i = 0; i < ACCENT_DOTS.length; i += 1) {
        const el = accentDotRefs.current[i];
        if (!el) continue;
        const dot = ACCENT_DOTS[i];
        const raw = (elapsedMs - dot.startMs) / (dot.endMs - dot.startMs);
        const eased = applyEasing(raw, 'out');
        el.style.opacity = String(eased);
      }
    };

    // Start cleanly at the top of the circular emblem hoop (never isolated dots)
    applyFrame(16);

    const step = (timestamp: number) => {
      if (startTimestamp === null) {
        startTimestamp = timestamp;
      }
      const elapsedMs = timestamp - startTimestamp;
      applyFrame(elapsedMs);

      if (elapsedMs >= TOTAL_DURATION_MS) {
        hasPlayedHeroLogo = true;
        setLogoState('settled');
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [shouldBeStatic, logoState]);

  const showStaticArtwork = shouldBeStatic || logoState !== 'playing';
  const effectiveState: LogoState = shouldBeStatic ? 'static' : logoState;

  return (
    <div
      data-hero-logo="true"
      data-logo-state={effectiveState}
      className={`aspect-[902/631] ${className}`.trim()}
    >
      {showStaticArtwork ? (
        <StudioLogoMark className="w-full h-full block" aria-hidden="true" />
      ) : (
        <svg
          version="1.0"
          xmlns="http://www.w3.org/2000/svg"
          viewBox={STUDIO_LOGO_VIEWBOX}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full block"
          fill="currentColor"
          aria-hidden="true"
        >
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="902" height="631">
              <rect x="0" y="0" width="902" height="631" fill="black" />
              {MASK_STROKES.map((stroke, index) => (
                <path
                  key={stroke.id}
                  ref={(el) => {
                    maskStrokeRefs.current[index] = el;
                  }}
                  d={stroke.d}
                  fill="none"
                  stroke="white"
                  strokeWidth={stroke.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  strokeDasharray="1"
                  strokeDashoffset="1"
                />
              ))}
            </mask>
          </defs>

          <g mask={`url(#${maskId})`}>
            <g transform={STUDIO_LOGO_TRANSFORM} stroke="none">
              {BODY_PATHS.map((d, index) => (
                <path key={index} d={d} />
              ))}
            </g>
          </g>

          <g transform={STUDIO_LOGO_TRANSFORM} stroke="none">
            {ACCENT_DOTS.map((dot, index) => (
              <path
                key={dot.id}
                ref={(el) => {
                  accentDotRefs.current[index] = el;
                }}
                d={dot.d}
                style={{ opacity: 0 }}
              />
            ))}
          </g>
        </svg>
      )}
    </div>
  );
};
