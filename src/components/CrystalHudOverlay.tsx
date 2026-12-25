"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import type { WorldId } from "@/lib/historicalData";
import { museumAudio } from "@/lib/museumAudio";

interface CrystalHudOverlayProps {
  world: WorldId;
  visible: boolean;
  onEnterWorld: (world: WorldId) => void;
}

export default function CrystalHudOverlay({
  world,
  visible,
  onEnterWorld,
}: CrystalHudOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const topLineRef = useRef<SVGPathElement>(null);
  const botLineRef = useRef<SVGPathElement>(null);
  const topDotRef = useRef<SVGCircleElement>(null);
  const botDotRef = useRef<SVGCircleElement>(null);

  const isEgypt = world === "egypt";

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const tl = gsap.timeline();
    const lines = [topLineRef.current, botLineRef.current].filter(
      Boolean
    ) as SVGPathElement[];

    if (visible) {
      lines.forEach((p) => {
        const len = p.getTotalLength();
        gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
      });

      tl.to(root, { autoAlpha: 1, duration: 0.35, ease: "power2.out" }, 0)
        .fromTo(
          root.querySelectorAll(".crystal-mask-reveal"),
          { yPercent: 110, opacity: 0, filter: "blur(5px)" },
          {
            yPercent: 0,
            opacity: 1,
            filter: "blur(0px)",
            duration: 0.95,
            stagger: 0.08,
            ease: "power3.out",
          },
          0.25
        )
        .to(
          lines,
          {
            strokeDashoffset: 0,
            duration: 0.95,
            stagger: 0.14,
            ease: "power2.out",
          },
          0.32
        )
        .fromTo(
          [topDotRef.current, botDotRef.current],
          { scale: 0, opacity: 0, transformOrigin: "center" },
          {
            scale: 1,
            opacity: 1,
            duration: 0.45,
            stagger: 0.12,
            ease: "back.out(2)",
          },
          0.95
        );
    } else {
      tl.to(root, { autoAlpha: 0, duration: 0.45, ease: "power2.inOut" });
    }

    return () => {
      tl.kill();
    };
  }, [visible, world]);

  // Subtle magnetic pull on the Enter world CTA
  const handleMagneticMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 12;
    const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 8;
    gsap.to(e.currentTarget, { x: dx, y: dy, duration: 0.35, ease: "power2.out" });
  };
  const handleMagneticLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    gsap.to(e.currentTarget, { x: 0, y: 0, duration: 0.5, ease: "power3.out" });
  };

  return (
    <div
      ref={rootRef}
      style={{ opacity: 0, visibility: "hidden" }}
      className="pointer-events-none absolute inset-0 z-40"
    >
      {/* Architectural SVG connecting leader lines & anchor dots */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full max-md:hidden"
        aria-hidden="true"
      >
        {/* Top-left leader line -> upper-left crystal facet */}
        <path
          ref={topLineRef}
          d={isEgypt ? "M 412 169 L 560 169 L 682 246" : "M 326 184 L 560 184 L 639 234"}
          fill="none"
          stroke="rgba(240, 224, 194, 0.62)"
          strokeWidth="1.05"
        />
        <circle
          ref={topDotRef}
          cx={isEgypt ? 682 : 639}
          cy={isEgypt ? 246 : 234}
          r="3.8"
          fill="#fff5de"
          style={{ filter: "drop-shadow(0 0 6px rgba(255,228,170,0.9))" }}
        />

        {/* Bottom-right leader line -> lower-right crystal facet */}
        <path
          ref={botLineRef}
          d={isEgypt ? "M 884 580 L 1012 666 L 1320 666" : "M 936 639 L 1020 706 L 1332 706"}
          fill="none"
          stroke="rgba(240, 224, 194, 0.58)"
          strokeWidth="1.05"
        />
        <circle
          ref={botDotRef}
          cx={isEgypt ? 884 : 936}
          cy={isEgypt ? 580 : 639}
          r="3.8"
          fill="#fff5de"
          style={{ filter: "drop-shadow(0 0 6px rgba(255,228,170,0.9))" }}
        />
      </svg>

      {/* Top-Left World Label ("WORLD 01 / 02  EGYPT" or "WORLD 02 / 02  PERSIA") */}
      <div
        className={`absolute ${
          isEgypt
            ? "crystal-label-egypt left-[19.5%] top-[14.5%]"
            : "crystal-label-persia left-[20.2%] top-[13.2%]"
        }`}
      >
        <div className="overflow-hidden">
          <p
            className="crystal-mask-reveal text-[clamp(0.72rem,0.82vw,0.8rem)] uppercase tracking-[0.26em] text-[#dfd1b7]/82"
            style={{ fontFamily: "var(--font-oswald), sans-serif" }}
          >
            {isEgypt ? "WORLD\u00A0\u00A001 / 02" : "WORLD\u00A0\u00A002 / 02"}
          </p>
        </div>
        <div className="mt-1 overflow-hidden">
          <h2
            className="crystal-mask-reveal hud-text-shadow text-[clamp(1.65rem,2.35vw,2.4rem)] font-light uppercase tracking-[0.22em] text-[#f4ead8]/96"
            style={{ fontFamily: "var(--font-oswald), sans-serif" }}
          >
            {isEgypt ? "EGYPT" : "PERSIA"}
          </h2>
        </div>
      </div>

      {/* Bottom-Right Magnetic Enter World CTA (touch-friendly 44x44px pill on mobile) */}
      <div
        className={`pointer-events-auto absolute ${
          isEgypt
            ? "crystal-cta-egypt right-[15.2%] bottom-[21.5%]"
            : "crystal-cta-persia right-[14.5%] bottom-[18.8%]"
        }`}
      >
        <div className="overflow-hidden p-1">
          <button
            type="button"
            onClick={() => onEnterWorld(world)}
            onMouseEnter={() => museumAudio.playHoverTick()}
            onMouseMove={handleMagneticMove}
            onMouseLeave={handleMagneticLeave}
            className="crystal-mask-reveal touch-target hud-text-shadow group relative flex cursor-pointer items-center justify-center gap-2.5 pb-1.5 text-[clamp(1.1rem,1.65vw,1.68rem)] italic tracking-[0.02em] text-[#f4ead8]/95 transition-colors duration-400 hover:text-[#fff9ec] active:scale-[0.97] active:text-[#fff9ec] max-md:rounded-full max-md:border max-md:border-[#e6d0a6]/35 max-md:bg-[#160f0a]/65 max-md:px-6 max-md:py-2.5 max-md:backdrop-blur-sm"
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            <span>Enter world</span>
            <span className="inline-block text-[0.82em] not-italic transition-transform duration-500 group-hover:translate-x-1 group-hover:-translate-y-1">
              ↗
            </span>
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-[1px] w-full origin-left bg-[#ebd9b8]/65 transition-all duration-500 group-hover:bg-[#fff0cf] max-md:hidden"
            />
          </button>
        </div>
      </div>

      {/* Bottom-Left poetic subtitle ("The Giza Plateau" / "The Gate of All Nations") */}
      <div className="crystal-subtitle absolute bottom-[5.8%] left-[4.2%] overflow-hidden">
        <p
          className="crystal-mask-reveal hud-text-shadow text-[clamp(1rem,1.35vw,1.35rem)] italic tracking-[0.02em] text-[#efe5d3]/88"
          style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
        >
          {isEgypt ? "The Giza Plateau" : "The Gate of All Nations"}
        </p>
      </div>
    </div>
  );
}
