"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { WORLD_EXPERIENCES, type WorldId } from "@/lib/historicalData";
import { museumAudio } from "@/lib/museumAudio";

interface WorldDetailOverlayProps {
  world: WorldId | null;
  onClose: () => void;
}

export default function WorldDetailOverlay({
  world,
  onClose,
}: WorldDetailOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!world || !overlayRef.current) return;
    const root = overlayRef.current;

    const tl = gsap.timeline();
    tl.fromTo(
      root,
      { opacity: 0 },
      { opacity: 1, duration: 0.65, ease: "power2.out" },
      0
    )
      .fromTo(
        root.querySelectorAll(".detail-plate"),
        { opacity: 0, scale: 1.07, filter: "blur(10px)" },
        {
          opacity: 1,
          scale: 1,
          filter: "blur(0px)",
          duration: 1.05,
          stagger: 0.12,
          ease: "power3.out",
        },
        0.15
      )
      .fromTo(
        root.querySelectorAll(".detail-reveal"),
        { y: 22, opacity: 0, filter: "blur(5px)" },
        {
          y: 0,
          opacity: 1,
          filter: "blur(0px)",
          duration: 0.85,
          stagger: 0.07,
          ease: "power3.out",
        },
        0.22
      )
      .fromTo(
        root.querySelectorAll(".detail-rule"),
        { scaleX: 0, transformOrigin: "left center" },
        { scaleX: 1, duration: 0.9, stagger: 0.08, ease: "power3.out" },
        0.35
      );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      tl.kill();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [world, onClose]);

  if (!world) return null;
  const data = WORLD_EXPERIENCES[world];

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${data.name} — ${data.subtitle}`}
      className="mobile-modal-scroll absolute inset-0 z-[55] flex flex-col justify-between overflow-x-hidden overflow-y-auto bg-[#120c07]/84 px-[4.8vw] py-[5.2dvh] backdrop-blur-md max-md:px-4 max-md:py-4"
      style={{
        backgroundImage:
          world === "egypt"
            ? "radial-gradient(ellipse 68% 64% at 72% 24%, rgba(196, 144, 74, 0.24) 0%, rgba(36, 24, 14, 0.65) 54%, rgba(12, 8, 5, 0.94) 100%)"
            : "radial-gradient(ellipse 68% 64% at 74% 24%, rgba(164, 148, 86, 0.22) 0%, rgba(32, 28, 17, 0.68) 54%, rgba(12, 10, 6, 0.94) 100%)",
      }}
    >
      {/* Top Bar: Return Button (>=44px touch target) + Coordinates */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-8 max-md:pt-12">
        <button
          type="button"
          onClick={onClose}
          onMouseEnter={() => museumAudio.playHoverTick()}
          className="detail-reveal touch-target group inline-flex min-h-[44px] cursor-pointer items-center gap-3 pr-3 text-[1.1rem] italic text-[#f2e6d1]/92 transition-colors hover:text-[#fff9ec] active:scale-[0.98]"
          style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
        >
          <span className="inline-block transition-transform duration-400 group-hover:-translate-x-1.5">
            ←
          </span>
          <span className="relative pb-0.5">
            Return to gallery
            <span className="absolute bottom-0 left-0 h-[1px] w-full origin-left scale-x-75 bg-[#e2c693]/65 transition-transform duration-400 group-hover:scale-x-100 max-md:scale-x-100" />
          </span>
        </button>

        <p
          className="detail-reveal text-[0.72rem] uppercase tracking-[0.24em] text-[#cbb690]/75 max-sm:hidden"
          style={{ fontFamily: "var(--font-oswald), sans-serif" }}
        >
          {data.coordinates}
        </p>
      </div>

      {/* Main Split Exhibition Layout: Single vertical column on mobile, 2 columns on desktop */}
      <div className="my-auto grid grid-cols-1 items-center gap-10 py-6 max-md:gap-6 max-md:py-4 lg:grid-cols-12">
        {/* Left Visual Plates with organic brushed-sand edge blending */}
        <div className="relative flex flex-col gap-5 max-md:gap-3 lg:col-span-6">
          <div
            className="detail-plate relative aspect-[16/10] w-full overflow-hidden rounded-[12px]"
            style={{
              boxShadow: "0 28px 65px rgba(0,0,0,0.72)",
              WebkitMaskImage:
                "radial-gradient(ellipse 96% 94% at 50% 50%, #000 68%, rgba(0,0,0,0.45) 89%, transparent 100%)",
              maskImage:
                "radial-gradient(ellipse 96% 94% at 50% 50%, #000 68%, rgba(0,0,0,0.45) 89%, transparent 100%)",
            }}
          >
            <img
              src={data.primaryImage}
              alt={`${data.name} — ${data.subtitle}`}
              className="h-full w-full max-w-full object-cover"
              style={{ filter: "contrast(0.98) saturate(0.88) sepia(0.1)" }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(215deg, rgba(245, 206, 138, 0.22) 0%, transparent 48%, rgba(12, 8, 5, 0.45) 100%)",
              }}
            />
          </div>

          <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-5 sm:gap-4">
            <div
              className="detail-plate relative aspect-[16/9] overflow-hidden rounded-[8px] sm:col-span-3"
              style={{
                WebkitMaskImage:
                  "radial-gradient(ellipse 95% 92% at 50% 50%, #000 65%, transparent 100%)",
                maskImage:
                  "radial-gradient(ellipse 95% 92% at 50% 50%, #000 65%, transparent 100%)",
              }}
            >
              <img
                src={data.secondaryImage}
                alt={data.secondaryCaption}
                className="h-full w-full max-w-full object-cover"
                style={{ filter: "contrast(0.95) saturate(0.82) sepia(0.14)" }}
              />
            </div>
            <p
              className="detail-reveal text-sm italic leading-relaxed text-[#d9c8ab]/78 sm:col-span-2"
              style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
            >
              {data.secondaryCaption}
            </p>
          </div>
        </div>

        {/* Right Historical Narrative & Measurements */}
        <div className="flex flex-col lg:col-span-6 lg:pl-6">
          <p
            className="detail-reveal text-[0.75rem] uppercase tracking-[0.24em] text-[#d5b57e]/85"
            style={{ fontFamily: "var(--font-oswald), sans-serif" }}
          >
            {data.indexLabel} · {data.era}
          </p>

          <h2
            className="detail-reveal mt-2 text-[clamp(2rem,4.6vw,4.2rem)] font-light uppercase leading-[0.95] tracking-[0.14em] text-[#f5ecd9]"
            style={{ fontFamily: "var(--font-oswald), sans-serif" }}
          >
            {data.name}
          </h2>

          <p
            className="detail-reveal mt-1.5 text-[clamp(1.18rem,1.8vw,1.7rem)] italic text-[#e5d2b0]/90"
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            {data.subtitle}
          </p>

          <div className="detail-rule my-5 h-[1px] w-full bg-gradient-to-r from-[#d8b77c]/55 via-[#d8b77c]/20 to-transparent max-md:my-4" />

          <blockquote
            className="detail-reveal text-[clamp(1.05rem,1.35vw,1.3rem)] italic leading-relaxed text-[#f2e6cf]/92"
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            “{data.leadQuote}”
          </blockquote>

          <div className="mt-4 space-y-3.5">
            {data.summary.map((para, idx) => (
              <p
                key={idx}
                className="detail-reveal text-[clamp(1rem,1.08vw,1.08rem)] leading-[1.68] text-[#ddd0b8]/82"
                style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
              >
                {para}
              </p>
            ))}
          </div>

          {/* Curated archaeological specs: 1 col on tiny 320px screens, 2 cols from 380px+ */}
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-[#d8b77c]/20 pt-5 min-[380px]:grid-cols-2">
            {data.artifacts.map((art) => (
              <div key={art.label} className="detail-reveal">
                <p
                  className="text-[0.72rem] uppercase tracking-[0.22em] text-[#c8a872]/75"
                  style={{ fontFamily: "var(--font-oswald), sans-serif" }}
                >
                  {art.label}
                </p>
                <p
                  className="mt-0.5 text-[1.04rem] italic text-[#f1e5d0]/92"
                  style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
                >
                  {art.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom subtle hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 pt-4 text-xs italic text-[#cbb899]/55">
        <span style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}>
          EPOCH Digital Museum Archive
        </span>
        <span style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}>
          Tap Return or press Esc to continue
        </span>
      </div>
    </div>
  );
}
