"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";

interface LoadingAstrolabeOverlayProps {
  progress: number; // 0..100
  exiting: boolean;
}

export default function LoadingAstrolabeOverlay({
  progress,
  exiting,
}: LoadingAstrolabeOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const outerRingRef = useRef<SVGGElement>(null);
  const innerRingRef = useRef<SVGGElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to(outerRingRef.current, {
        rotation: 360,
        duration: 42,
        repeat: -1,
        ease: "none",
        transformOrigin: "260px 260px",
      });
      gsap.to(innerRingRef.current, {
        rotation: -360,
        duration: 28,
        repeat: -1,
        ease: "none",
        transformOrigin: "260px 260px",
      });
      gsap.fromTo(
        labelRef.current,
        { opacity: 0, y: 10, filter: "blur(6px)" },
        { opacity: 1, y: 0, filter: "blur(0px)", duration: 1.1, ease: "power3.out" }
      );
    }, rootRef);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (!exiting || !rootRef.current) return;
    gsap.to(rootRef.current, {
      opacity: 0,
      scale: 1.08,
      filter: "blur(8px)",
      duration: 0.95,
      ease: "power3.inOut",
    });
  }, [exiting]);

  const pctStr = String(Math.min(100, Math.round(progress))).padStart(2, "0");

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-[70] flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden px-4"
    >
      {/* Subtle engraved bronze & gold astronomical instrument rings synced over WebGL sand astrolabe */}
      <div className="relative flex h-[min(76vw,60dvh,490px)] w-[min(76vw,60dvh,490px)] items-center justify-center">
        <svg
          viewBox="0 0 520 520"
          className="h-full w-full overflow-visible opacity-85"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="bronzeGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f3d499" stopOpacity="0.92" />
              <stop offset="45%" stopColor="#b88e50" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#7a5930" stopOpacity="0.32" />
            </linearGradient>
            <linearGradient id="progressStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#d9b16e" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#ffe7b5" stopOpacity="0.98" />
            </linearGradient>
          </defs>

          {/* Outer slowly rotating astronomical engraved ring */}
          <g ref={outerRingRef}>
            <circle
              cx="260"
              cy="260"
              r="224"
              fill="none"
              stroke="url(#bronzeGold)"
              strokeWidth="0.85"
              strokeDasharray="6 4"
              opacity="0.55"
            />
            <circle
              cx="260"
              cy="260"
              r="204"
              fill="none"
              stroke="url(#bronzeGold)"
              strokeWidth="1.2"
              strokeDasharray="130 28"
              opacity="0.72"
            />
            {/* 24 subtle ancient degree tick marks */}
            {Array.from({ length: 24 }).map((_, i) => {
              const a = (i * Math.PI * 2) / 24;
              const r1 = i % 3 === 0 ? 193 : 199;
              const r2 = 212;
              return (
                <line
                  key={i}
                  x1={260 + Math.cos(a) * r1}
                  y1={260 + Math.sin(a) * r1}
                  x2={260 + Math.cos(a) * r2}
                  y2={260 + Math.sin(a) * r2}
                  stroke="#e3c083"
                  strokeWidth={i % 3 === 0 ? "1.1" : "0.6"}
                  opacity={i % 3 === 0 ? "0.7" : "0.35"}
                />
              );
            })}
            {/* 4 cardinal Persian rosette medallions */}
            {[0, 90, 180, 270].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const cx = 260 + Math.cos(rad) * 204;
              const cy = 260 + Math.sin(rad) * 204;
              return (
                <g key={deg} transform={`translate(${cx}, ${cy})`}>
                  <circle r="7" fill="#17100a" stroke="#e4c283" strokeWidth="0.9" />
                  <circle r="2.2" fill="#f7dca4" />
                </g>
              );
            })}
          </g>

          {/* Counter-rotating inner meridian ring */}
          <g ref={innerRingRef}>
            <circle
              cx="260"
              cy="260"
              r="142"
              fill="none"
              stroke="url(#bronzeGold)"
              strokeWidth="0.9"
              strokeDasharray="62 18"
              opacity="0.65"
            />
            <circle
              cx="260"
              cy="260"
              r="116"
              fill="none"
              stroke="#d5b173"
              strokeWidth="0.55"
              opacity="0.42"
            />
            {[45, 135, 225, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1={260 + Math.cos(rad) * 116}
                  y1={260 + Math.sin(rad) * 116}
                  x2={260 + Math.cos(rad) * 148}
                  y2={260 + Math.sin(rad) * 148}
                  stroke="#e8c88c"
                  strokeWidth="0.8"
                  opacity="0.55"
                />
              );
            })}
          </g>

          {/* Live synchronized circular asset-loading progress arc */}
          <circle
            cx="260"
            cy="260"
            r="172"
            fill="none"
            stroke="rgba(224, 190, 130, 0.14)"
            strokeWidth="1"
          />
          <circle
            cx="260"
            cy="260"
            r="172"
            fill="none"
            stroke="url(#progressStroke)"
            strokeWidth="1.5"
            strokeLinecap="round"
            transform="rotate(-90 260 260)"
            strokeDasharray={2 * Math.PI * 172}
            strokeDashoffset={2 * Math.PI * 172 * (1 - progress / 100)}
            style={{ transition: "stroke-dashoffset 180ms ease-out" }}
          />
        </svg>

        {/* Centered EPOCH wordmark + subtle live percentage */}
        <div
          ref={labelRef}
          className="absolute inset-0 flex flex-col items-center justify-center text-center"
        >
          <span
            className="hud-text-shadow text-[clamp(1.1rem,1.8vw,1.65rem)] font-light uppercase tracking-[0.42em] text-[#f4ead7]/95 pl-[0.42em]"
            style={{ fontFamily: "var(--font-oswald), sans-serif" }}
          >
            EPOCH
          </span>
          <span className="mt-2 h-[1px] w-10 bg-[#d7b579]/45" />
          <span
            className="mt-2.5 text-[clamp(0.85rem,1.05vw,1rem)] italic tracking-[0.14em] text-[#e5d2ae]/85 tabular-nums"
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            {pctStr}%
          </span>
        </div>
      </div>

      <p
        className="mt-4 text-[0.95rem] italic tracking-[0.08em] text-[#d9c7a8]/68"
        style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
      >
        Awakening the sands of memory
      </p>
    </div>
  );
}
