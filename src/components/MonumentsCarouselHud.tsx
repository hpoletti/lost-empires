"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { MONUMENT_SLIDES } from "@/lib/historicalData";
import { museumAudio } from "@/lib/museumAudio";

interface MonumentsCarouselHudProps {
  visible: boolean;
  activeIndex: number;
  onSelect: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
}

export default function MonumentsCarouselHud({
  visible,
  activeIndex,
  onSelect,
  onPrev,
  onNext,
}: MonumentsCarouselHudProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const codeRef = useRef<HTMLSpanElement>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const slide = MONUMENT_SLIDES[activeIndex] ?? MONUMENT_SLIDES[0];

  // Overall enter/exit visibility
  useEffect(() => {
    if (!rootRef.current) return;
    gsap.to(rootRef.current, {
      autoAlpha: visible ? 1 : 0,
      duration: visible ? 0.75 : 0.4,
      delay: visible ? 0.45 : 0,
      ease: "power2.out",
    });
  }, [visible]);

  // Choreographed masked title & index roll when switching monuments
  useEffect(() => {
    if (!visible) return;
    if (titleRef.current) {
      gsap.fromTo(
        titleRef.current,
        { y: 18, opacity: 0, filter: "blur(6px)" },
        { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.85, ease: "power3.out" }
      );
    }
    if (codeRef.current) {
      gsap.fromTo(
        codeRef.current,
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.65, ease: "power3.out" }
      );
    }
  }, [activeIndex, visible]);

  // Horizontal drag / touch swipe & arrow keys for monument slides
  useEffect(() => {
    if (!visible) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onNext();
      else if (e.key === "ArrowLeft") onPrev();
    };
    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.closest("button, a, aside")) return;
      dragStartRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!dragStartRef.current) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      dragStartRef.current = null;
      // Only switch horizontal slides when gesture is clearly horizontal (won't fight vertical swipe)
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        if (dx < 0) onNext();
        else onPrev();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [visible, onNext, onPrev]);

  return (
    <div
      ref={rootRef}
      style={{ opacity: 0, visibility: "hidden" }}
      className="pointer-events-none absolute inset-0 z-40"
    >
      {/* Left slender museum arrow (minimum 48x48px touch hit area) */}
      <button
        type="button"
        onClick={onPrev}
        onMouseEnter={() => museumAudio.playHoverTick()}
        aria-label="Previous monument"
        className="touch-target pointer-events-auto group absolute left-[7.6%] top-1/2 flex min-h-[48px] min-w-[48px] -translate-y-1/2 cursor-pointer items-center justify-center p-4 transition-transform duration-500 hover:-translate-x-1.5 active:scale-95 max-md:left-[1.5vw] max-md:p-2"
      >
        <svg
          width="66"
          height="24"
          viewBox="0 0 66 24"
          fill="none"
          className="h-auto w-[66px] opacity-85 transition-opacity duration-300 group-hover:opacity-100 max-md:w-[36px]"
        >
          <path
            d="M 64 12 L 4 12"
            stroke="url(#leftArrowGrad)"
            strokeWidth="1.2"
          />
          <path
            d="M 13 4 L 3.5 12 L 13 20"
            stroke="#f0e4cd"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <defs>
            <linearGradient id="leftArrowGrad" x1="4" y1="12" x2="64" y2="12" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f4e9d6" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#f4e9d6" stopOpacity="0.15" />
            </linearGradient>
          </defs>
        </svg>
      </button>

      {/* Right slender museum arrow (minimum 48x48px touch hit area) */}
      <button
        type="button"
        onClick={onNext}
        onMouseEnter={() => museumAudio.playHoverTick()}
        aria-label="Next monument"
        className="touch-target pointer-events-auto group absolute right-[7.6%] top-1/2 flex min-h-[48px] min-w-[48px] -translate-y-1/2 cursor-pointer items-center justify-center p-4 transition-transform duration-500 hover:translate-x-1.5 active:scale-95 max-md:right-[1.5vw] max-md:p-2"
      >
        <svg
          width="66"
          height="24"
          viewBox="0 0 66 24"
          fill="none"
          className="h-auto w-[66px] opacity-85 transition-opacity duration-300 group-hover:opacity-100 max-md:w-[36px]"
        >
          <path
            d="M 2 12 L 62 12"
            stroke="url(#rightArrowGrad)"
            strokeWidth="1.2"
          />
          <path
            d="M 53 4 L 62.5 12 L 53 20"
            stroke="#f0e4cd"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <defs>
            <linearGradient id="rightArrowGrad" x1="2" y1="12" x2="62" y2="12" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f4e9d6" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#f4e9d6" stopOpacity="0.95" />
            </linearGradient>
          </defs>
        </svg>
      </button>

      {/* Bottom Monument Title, Slide Number, and Selector Bar */}
      <div className="absolute inset-x-0 bottom-[5.2%] flex flex-col items-center px-[4.2%] max-md:bottom-[max(2.4dvh,14px)] max-md:px-4">
        <div className="overflow-hidden pb-1 text-center">
          <h2
            ref={titleRef}
            className="hud-text-shadow text-[clamp(1.35rem,2.3vw,2.35rem)] italic tracking-[0.015em] text-[#f5ebd8]/96"
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            {slide.title}
          </h2>
        </div>

        <div className="mt-4 flex w-full items-center justify-between max-md:mt-2 max-md:flex-col max-md:gap-1.5">
          {/* Bottom-Left Slide Index (01 / 03) */}
          <div className="w-[100px] overflow-hidden max-md:flex max-md:w-auto max-md:items-center max-md:gap-3">
            <span
              ref={codeRef}
              className="hud-text-shadow inline-block text-[clamp(0.9rem,1.2vw,1.2rem)] italic tracking-[0.06em] text-[#e7d9bf]/88"
              style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
            >
              {slide.code}
            </span>
            <span
              className="hidden text-[0.85rem] italic text-[#d5c3a3]/65 max-md:inline"
              style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
            >
              · {slide.era}
            </span>
          </div>

          {/* Bottom-Center Monument Selector ([ GIZA ]   PERSEPOLIS   ROME) */}
          <nav
            aria-label="Sand monuments selector"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-[clamp(0.65rem,3.4vw,3.4rem)] max-md:gap-1"
          >
            {MONUMENT_SLIDES.map((item) => {
              const isActive = item.index === activeIndex;
              return (
                <button
                  key={item.selector}
                  type="button"
                  onMouseEnter={() => museumAudio.playHoverTick()}
                  onClick={() => onSelect(item.index)}
                  className={`touch-target hud-text-shadow inline-flex cursor-pointer items-center justify-center text-[clamp(0.75rem,0.98vw,0.98rem)] uppercase tracking-[0.26em] transition-all duration-400 active:scale-95 max-md:min-h-[44px] max-md:px-2.5 max-md:tracking-[0.14em] ${
                    isActive
                      ? "text-[#faf0dc]"
                      : "text-[#cdbca0]/68 hover:text-[#efe2ca]"
                  }`}
                  style={{ fontFamily: "var(--font-oswald), sans-serif" }}
                >
                  {isActive ? `[ ${item.selector} ]` : item.selector}
                </button>
              );
            })}
          </nav>

          {/* Right spacer to keep selector mathematically centered on desktop */}
          <div className="w-[100px] text-right max-md:hidden">
            <span
              className="text-[0.82rem] italic text-[#d5c3a3]/55"
              style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
            >
              {slide.era}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
