"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { MuseumFrame } from "./MuseumFrame";
import LostEmpiresWebGL, { type ExperienceStage } from "./LostEmpiresWebGL";
import SandRevealBackground from "./SandRevealBackground";
import LoadingAstrolabeOverlay from "./LoadingAstrolabeOverlay";
import CrystalHudOverlay from "./CrystalHudOverlay";
import WorldDetailOverlay from "./WorldDetailOverlay";
import MonumentsCarouselHud from "./MonumentsCarouselHud";
import { MONUMENT_SLIDES, type WorldId } from "@/lib/historicalData";
import { museumAudio } from "@/lib/museumAudio";

const STAGES: ExperienceStage[] = [
  "hero",
  "egypt",
  "persia",
  "gateway",
  "monuments",
];

const CHAPTER_NAV: Array<{ stage: ExperienceStage; num: string; title: string; subtitle: string }> = [
  { stage: "hero", num: "00", title: "Lost Empires", subtitle: "Gallery Entrance" },
  { stage: "egypt", num: "01", title: "Egypt", subtitle: "The Giza Plateau" },
  { stage: "persia", num: "02", title: "Persia", subtitle: "The Gate of All Nations" },
  { stage: "gateway", num: "03", title: "The Ancient Gateway", subtitle: "Concentric Rings" },
  { stage: "monuments", num: "04", title: "Sand Monuments", subtitle: "Giza · Persepolis · Rome" },
];

const PRELOAD_ASSETS = [
  "/assets/wall-bg.jpg",
  "/assets/painting-center.jpg",
  "/assets/painting-nile.jpg",
  "/assets/painting-colosseum.jpg",
  "/assets/painting-pyramids.png",
  "/assets/painting-citadel.jpg",
  "/assets/frame-ornate.png",
  "/assets/world-egypt-sphinx.png",
  "/assets/world-persia-gate.png",
  "/assets/world-persia-apadana.png",
  "/assets/reveal-egypt-hieroglyphs.png",
  "/assets/reveal-persia-relief.png",
  "/assets/reveal-persia-ruins.png",
];

/** Atmospheric radial backdrop gradients per stage (lighter center -> darker corners) */
function getStageBackdrop(stage: ExperienceStage, monumentIndex: number): string {
  switch (stage) {
    case "loading":
      return "radial-gradient(ellipse 64% 62% at 50% 48%, #2c1e12 0%, #19110a 56%, #0b0704 100%)";
    case "hero":
      return "radial-gradient(ellipse 68% 64% at 50% 46%, #24160e 0%, #140c08 62%, #0a0604 100%)";
    case "egypt":
      return "radial-gradient(ellipse 58% 60% at 52% 46%, rgba(162, 118, 66, 0.72) 0%, rgba(78, 54, 30, 0.88) 46%, #181009 86%, #0d0805 100%)";
    case "persia":
      return "radial-gradient(ellipse 58% 60% at 52% 46%, rgba(132, 120, 70, 0.66) 0%, rgba(62, 56, 33, 0.88) 46%, #16140b 86%, #0c0a06 100%)";
    case "gateway":
      return "radial-gradient(ellipse 52% 54% at 50% 50%, rgba(142, 102, 50, 0.56) 0%, rgba(56, 39, 20, 0.88) 48%, #150e07 86%, #0a0704 100%)";
    case "monuments": {
      const m = MONUMENT_SLIDES[monumentIndex] ?? MONUMENT_SLIDES[0];
      return `radial-gradient(ellipse 62% 58% at 52% 44%, ${m.ambientWarmth} 0%, rgba(74, 54, 32, 0.88) 48%, #171009 86%, #0c0805 100%)`;
    }
  }
}

export default function LostEmpiresExperience() {
  const [stage, setStage] = useState<ExperienceStage>("loading");
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [loaderExiting, setLoaderExiting] = useState<boolean>(false);
  const [loaderMounted, setLoaderMounted] = useState<boolean>(true);

  const [monumentIndex, setMonumentIndex] = useState<number>(0);
  const [activeDetailWorld, setActiveDetailWorld] = useState<WorldId | null>(null);
  const [hoveredCrystal, setHoveredCrystal] = useState<WorldId | null>(null);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageFrameRef = useRef<HTMLDivElement>(null);
  const heroLayerRef = useRef<HTMLDivElement>(null);
  const wallRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLDivElement>(null);
  const nileRef = useRef<HTMLDivElement>(null);
  const colosseumRef = useRef<HTMLDivElement>(null);
  const pyramidsRef = useRef<HTMLDivElement>(null);
  const citadelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const heroFooterRef = useRef<HTMLDivElement>(null);
  const gatewayPromptRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  const transitionLockRef = useRef<boolean>(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const stageRef = useRef<ExperienceStage>(stage);
  const detailRef = useRef<WorldId | null>(activeDetailWorld);
  const menuRef = useRef<boolean>(menuOpen);

  stageRef.current = stage;
  detailRef.current = activeDetailWorld;
  menuRef.current = menuOpen;

  // --------------------------------------------------------------------------
  // 01 — REAL ASSET PRELOADING SYNCHRONIZED WITH ASTROLABE LOADER
  // --------------------------------------------------------------------------
  useEffect(() => {
    let loaded = 0;
    const total = PRELOAD_ASSETS.length;
    const startMs = performance.now();
    const minDurationMs = 1950; // concise & elegant cinematic assembly
    let done = false;

    const progressObj = { val: 0 };

    const checkFinish = () => {
      if (done) return;
      const ratio = loaded / total;
      const elapsed = performance.now() - startMs;
      const targetPct = Math.min(100, Math.round(ratio * 100));

      gsap.to(progressObj, {
        val: targetPct,
        duration: 0.35,
        ease: "power2.out",
        onUpdate: () => setLoadProgress(progressObj.val),
      });

      if (loaded >= total) {
        done = true;
        const remain = Math.max(250, minDurationMs - elapsed);
        setTimeout(() => {
          gsap.to(progressObj, {
            val: 100,
            duration: 0.35,
            ease: "power2.out",
            onUpdate: () => setLoadProgress(progressObj.val),
            onComplete: () => {
              // Trigger astrolabe sand disintegration -> seamless Hero bust morph!
              setLoaderExiting(true);
              setStage("hero");
              museumAudio.playStageTransition("loading", "hero");
              setTimeout(() => setLoaderMounted(false), 1050);
            },
          });
        }, remain);
      }
    };

    PRELOAD_ASSETS.forEach((src) => {
      const img = new Image();
      img.onload = () => {
        loaded++;
        checkFinish();
      };
      img.onerror = () => {
        loaded++;
        checkFinish();
      };
      img.src = src;
    });

    // Safety fallback in case any image hangs on slow networks
    const fallbackTimer = setTimeout(() => {
      if (!done) {
        loaded = total;
        checkFinish();
      }
    }, 5200);

    return () => clearTimeout(fallbackTimer);
  }, []);

  // --------------------------------------------------------------------------
  // 02 — HERO LAYER PARALLAX, FLOATING PAINTINGS & CHOREOGRAPHED TRANSITIONS
  // --------------------------------------------------------------------------
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const ctx = gsap.context(() => {
      if (prefersReducedMotion) return;

      // Subtle continuous independent floating motion on each of the four hero paintings
      const floatConfigs = [
        { el: nileRef.current, y: -7, r: 0.75, dur: 5.8, delay: 0 },
        { el: colosseumRef.current, y: 8, r: -0.9, dur: 6.6, delay: 0.9 },
        { el: pyramidsRef.current, y: -9, r: -0.7, dur: 5.4, delay: 0.5 },
        { el: citadelRef.current, y: 6.5, r: 0.65, dur: 7.1, delay: 1.3 },
      ];
      floatConfigs.forEach(({ el, y, r, dur, delay }) => {
        if (!el) return;
        const innerFloat = el.querySelector(".frame-float-inner");
        if (!innerFloat) return;
        gsap.to(innerFloat, {
          y,
          rotation: r,
          duration: dur,
          delay,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      });

      const parallaxLayers = [
        { el: wallRef.current, dx: -12, dy: -8, rx: 0, ry: 0, rz: 0, dur: 1.9 },
        { el: centerRef.current, dx: -18, dy: -10, rx: 1.4, ry: -1.8, rz: 0, dur: 1.45 },
        { el: nileRef.current, dx: -36, dy: -22, rx: 3.4, ry: -4.2, rz: -1.6, dur: 1.15 },
        { el: colosseumRef.current, dx: -48, dy: 28, rx: 4.2, ry: -4.8, rz: 1.9, dur: 0.92 },
        { el: pyramidsRef.current, dx: 38, dy: -24, rx: 3.6, ry: -4.0, rz: 1.7, dur: 1.28 },
        { el: citadelRef.current, dx: 52, dy: 26, rx: 3.8, ry: -4.5, rz: -1.5, dur: 0.98 },
        { el: glowRef.current, dx: 24, dy: -14, rx: 0, ry: 0, rz: 0, dur: 2.1 },
      ].filter((l) => l.el !== null);

      const setters = parallaxLayers.map((cfg) => ({
        cfg,
        xTo: gsap.quickTo(cfg.el!, "x", { duration: cfg.dur, ease: "power3.out" }),
        yTo: gsap.quickTo(cfg.el!, "y", { duration: cfg.dur, ease: "power3.out" }),
        rxTo: cfg.rx
          ? gsap.quickTo(cfg.el!, "rotationX", { duration: cfg.dur * 1.05, ease: "power3.out" })
          : null,
        ryTo: cfg.ry
          ? gsap.quickTo(cfg.el!, "rotationY", { duration: cfg.dur * 1.05, ease: "power3.out" })
          : null,
        rzTo: cfg.rz
          ? gsap.quickTo(cfg.el!, "rotationZ", { duration: cfg.dur * 1.12, ease: "power3.out" })
          : null,
      }));

      const onPointerMove = (e: PointerEvent) => {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        for (const s of setters) {
          if (stageRef.current === "hero" || s.cfg.el === glowRef.current) {
            s.xTo(nx * s.cfg.dx);
            s.yTo(ny * s.cfg.dy);
            if (s.rxTo) s.rxTo(-ny * s.cfg.rx);
            if (s.ryTo) s.ryTo(nx * s.cfg.ry);
            if (s.rzTo) s.rzTo(nx * s.cfg.rz);
          }
        }
      };

      const onPointerLeave = () => {
        for (const s of setters) {
          s.xTo(0);
          s.yTo(0);
          if (s.rxTo) s.rxTo(0);
          if (s.ryTo) s.ryTo(0);
          if (s.rzTo) s.rzTo(0);
        }
      };

      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerleave", onPointerLeave);
      return () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerleave", onPointerLeave);
      };
    }, rootRef);

    return () => ctx.revert();
  }, []);

  // --------------------------------------------------------------------------
  // 03 — STAGE CHOREOGRAPHY: HERO REVEAL, HERO->GALLERY OUTWARD SWEEP & 95% FRAME
  // --------------------------------------------------------------------------
  useEffect(() => {
    const isGalleryFrame =
      stage === "egypt" ||
      stage === "persia" ||
      stage === "gateway" ||
      stage === "monuments";

    // Animate persistent 95% x 95% rounded gallery container smoothly on Hero <-> Gallery!
    if (stageFrameRef.current) {
      const isCompactMobile = window.innerWidth <= 768;
      gsap.to(stageFrameRef.current, {
        inset: isGalleryFrame
          ? isCompactMobile
            ? "1.4dvh 2.5vw"
            : "2.5vh 2.5vw"
          : "0dvh 0vw",
        borderRadius: isGalleryFrame ? (isCompactMobile ? "16px" : "22px") : "0px",
        duration: 1.25,
        ease: "power3.inOut",
      });
    }

    // Hero layer entrance & Hero -> Gallery outward paintings sweep!
    if (heroLayerRef.current) {
      if (stage === "loading") {
        gsap.set(heroLayerRef.current, { autoAlpha: 0 });
      } else if (stage === "hero") {
        const tl = gsap.timeline();
        tl.to(heroLayerRef.current, { autoAlpha: 1, duration: 0.45 }, 0)
          .fromTo(
            wallRef.current,
            { opacity: 0, scale: 1.05 },
            { opacity: 1, scale: 1, duration: 1.3, ease: "power3.out" },
            0.08
          )
          .fromTo(
            centerRef.current,
            { opacity: 0, scale: 0.94, filter: "blur(6px)" },
            { opacity: 1, scale: 1, filter: "blur(0px)", duration: 1.25, ease: "power3.out" },
            0.16
          )
          .fromTo(
            titleRef.current,
            { opacity: 0, y: 22, filter: "blur(6px)" },
            { opacity: 1, y: 0, filter: "blur(0px)", duration: 1.15, ease: "power3.out" },
            0.34
          )
          .fromTo(
            nileRef.current,
            { opacity: 0, xPercent: -26, yPercent: -12 },
            { opacity: 1, xPercent: 0, yPercent: 0, duration: 1.2, ease: "power3.out" },
            0.26
          )
          .fromTo(
            colosseumRef.current,
            { opacity: 0, xPercent: -28, yPercent: 14 },
            { opacity: 1, xPercent: 0, yPercent: 0, duration: 1.25, ease: "power3.out" },
            0.34
          )
          .fromTo(
            pyramidsRef.current,
            { opacity: 0, xPercent: 26, yPercent: -14 },
            { opacity: 1, xPercent: 0, yPercent: 0, duration: 1.2, ease: "power3.out" },
            0.30
          )
          .fromTo(
            citadelRef.current,
            { opacity: 0, xPercent: 28, yPercent: 14 },
            { opacity: 1, xPercent: 0, yPercent: 0, duration: 1.25, ease: "power3.out" },
            0.38
          )
          .fromTo(
            heroFooterRef.current,
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 0.95, ease: "power3.out" },
            0.52
          );
      } else {
        // Outward cinematic sweep of Hero paintings + typography dissolve into Gallery!
        const tl = gsap.timeline();
        tl.to(nileRef.current, { xPercent: -68, yPercent: -26, opacity: 0, duration: 0.9, ease: "power3.in" }, 0)
          .to(colosseumRef.current, { xPercent: -72, yPercent: 28, opacity: 0, duration: 0.9, ease: "power3.in" }, 0.04)
          .to(pyramidsRef.current, { xPercent: 68, yPercent: -28, opacity: 0, duration: 0.9, ease: "power3.in" }, 0.02)
          .to(citadelRef.current, { xPercent: 72, yPercent: 26, opacity: 0, duration: 0.9, ease: "power3.in" }, 0.06)
          .to(centerRef.current, { scale: 1.18, opacity: 0, filter: "blur(8px)", duration: 0.92, ease: "power3.in" }, 0)
          .to(titleRef.current, { y: -26, opacity: 0, filter: "blur(8px)", duration: 0.65, ease: "power2.in" }, 0)
          .to(heroFooterRef.current, { y: 16, opacity: 0, duration: 0.55, ease: "power2.in" }, 0)
          .to(wallRef.current, { opacity: 0, scale: 1.12, duration: 0.95, ease: "power2.inOut" }, 0.08)
          .set(heroLayerRef.current, { autoAlpha: 0 }, 0.96);
      }
    }

    // Gateway bottom prompt fade
    if (gatewayPromptRef.current) {
      gsap.to(gatewayPromptRef.current, {
        autoAlpha: stage === "gateway" ? 1 : 0,
        y: stage === "gateway" ? 0 : 14,
        duration: stage === "gateway" ? 0.85 : 0.4,
        delay: stage === "gateway" ? 0.55 : 0,
        ease: "power3.out",
      });
    }
  }, [stage]);

  // Unlock museum audio gently on first user click/pointer/wheel interaction (unless muted)
  useEffect(() => {
    const unlock = (e: Event) => {
      // Do not hijack explicit Sound button clicks (handled directly by toggleSound)
      if ((e.target as HTMLElement)?.closest("[data-sound-toggle='true']")) return;
      const active = museumAudio.unlockOnFirstGesture();
      if (active) {
        setSoundEnabled(true);
        museumAudio.setStageMood(stageRef.current);
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // --------------------------------------------------------------------------
  // 04 — CONTROLLED SCROLL / TOUCH / KEYBOARD TRANSITION ENGINE
  // --------------------------------------------------------------------------
  const goToStage = useCallback((next: ExperienceStage) => {
    if (next === "loading" || transitionLockRef.current) return;
    const prev = stageRef.current;
    if (prev === next) return;
    transitionLockRef.current = true;
    setActiveDetailWorld(null);
    setMenuOpen(false);
    setStage(next);

    museumAudio.playStageTransition(prev, next);

    setTimeout(() => {
      transitionLockRef.current = false;
    }, 1220);
  }, []);

  const stepStage = useCallback(
    (delta: 1 | -1) => {
      if (
        stageRef.current === "loading" ||
        detailRef.current !== null ||
        menuRef.current ||
        transitionLockRef.current
      ) {
        return;
      }
      const curIdx = STAGES.indexOf(stageRef.current);
      if (curIdx === -1) return;
      const nextIdx = Math.max(0, Math.min(STAGES.length - 1, curIdx + delta));
      if (nextIdx !== curIdx) {
        goToStage(STAGES[nextIdx]);
      }
    },
    [goToStage]
  );

  useEffect(() => {
    let wheelAccum = 0;
    let wheelResetTimer: ReturnType<typeof setTimeout> | null = null;

    const onWheel = (e: WheelEvent) => {
      if (detailRef.current !== null) return; // allow detail sheet scroll if tall
      e.preventDefault();
      if (transitionLockRef.current || stageRef.current === "loading" || menuRef.current) {
        return;
      }
      wheelAccum += e.deltaY;
      if (wheelResetTimer) clearTimeout(wheelResetTimer);
      wheelResetTimer = setTimeout(() => {
        wheelAccum = 0;
      }, 160);

      if (Math.abs(wheelAccum) >= 42) {
        const dir: 1 | -1 = wheelAccum > 0 ? 1 : -1;
        wheelAccum = 0;
        stepStage(dir);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (detailRef.current !== null || menuRef.current) return;
      const t = e.touches[0];
      if (!t) return;
      touchStartRef.current = { x: t.clientX, y: t.clientY };
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!touchStartRef.current || detailRef.current !== null || menuRef.current) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = touchStartRef.current.x - t.clientX;
      const dy = touchStartRef.current.y - t.clientY;
      touchStartRef.current = null;
      // Trigger vertical chapter transition only when gesture is predominantly vertical
      if (Math.abs(dy) > 54 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        stepStage(dy > 0 ? 1 : -1);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (detailRef.current !== null) return;
      if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        stepStage(1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        stepStage(-1);
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      if (wheelResetTimer) clearTimeout(wheelResetTimer);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [stepStage]);

  // Monument carousel slide switching
  const selectMonument = useCallback((idx: number) => {
    const wrapped = (idx + MONUMENT_SLIDES.length) % MONUMENT_SLIDES.length;
    setMonumentIndex(wrapped);
    museumAudio.playMonumentMorph(wrapped);
  }, []);

  const handleMagneticMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 10;
    const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 7;
    gsap.to(e.currentTarget, { x: dx, y: dy, duration: 0.35, ease: "power2.out" });
  };
  const handleMagneticLeave = (e: React.MouseEvent<HTMLElement>) => {
    gsap.to(e.currentTarget, { x: 0, y: 0, duration: 0.55, ease: "power3.out" });
  };

  const toggleSound = () => {
    const next = museumAudio.toggle();
    setSoundEnabled(next);
    if (next) {
      museumAudio.setStageMood(stageRef.current);
      museumAudio.playClick();
    }
  };

  const isGalleryFrame =
    stage === "egypt" ||
    stage === "persia" ||
    stage === "gateway" ||
    stage === "monuments";

  return (
    <div
      ref={rootRef}
      className={`relative h-[100dvh] w-full overflow-x-hidden overflow-y-hidden bg-[#090604] ${
        hoveredCrystal ? "cursor-pointer" : ""
      }`}
    >
      {/* Persistent Centered Container: animates seamlessly from 100% Hero -> 95% x 95% rounded Museum Stage */}
      <main
        ref={stageFrameRef}
        className="absolute inset-0 overflow-hidden transition-shadow duration-1000"
        style={{
          perspective: "1400px",
          background: getStageBackdrop(stage, monumentIndex),
          boxShadow: isGalleryFrame
            ? "0 0 0 1px rgba(218, 184, 126, 0.16), 0 32px 90px rgba(0, 0, 0, 0.85)"
            : "none",
          transitionProperty: "background, box-shadow",
          transitionDuration: "1100ms",
        }}
      >
        {/* ================================================================ */}
        {/* HERO LAYER (Museum Damask Wall + 5 Framed Paintings + Title)     */}
        {/* ================================================================ */}
        <div
          ref={heroLayerRef}
          style={{ opacity: 0, visibility: "hidden" }}
          className={`absolute inset-0 z-10 ${
            stage === "hero" ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {/* Empty antique burgundy damask wall + dark walnut wainscoting */}
          <div
            ref={wallRef}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[4%] z-0 will-change-transform"
          >
            <img
              src="/assets/wall-bg.jpg"
              alt=""
              draggable={false}
              className="h-full w-full object-cover object-bottom"
              style={{
                filter:
                  "brightness(0.76) contrast(1.06) saturate(0.86) sepia(0.08)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 75% 70% at 50% 42%, rgba(28, 14, 12, 0.08) 0%, rgba(12, 6, 5, 0.48) 100%)",
              }}
            />
          </div>

          {/* Centerpiece Ornate Framed Mesopotamian Ruins + LOST EMPIRES Title */}
          <div
            ref={centerRef}
            className="hero-center-frame absolute left-1/2 top-[4.2%] z-10 h-[70.8vh] w-[54.8vw] min-w-[320px] max-w-[1060px] -translate-x-1/2 will-change-transform"
            style={{ transformStyle: "preserve-3d" }}
          >
            <MuseumFrame
              src="/assets/painting-center.jpg"
              alt="Ancient Mesopotamian ruins with winged bull guardian statue and distant columns"
              frameThickness="clamp(16px, 3.3vw, 56px)"
              className="h-full w-full"
              lightWash="strong"
              objectPosition="center 46%"
              paintingFilter="contrast(0.95) saturate(0.8) sepia(0.14) brightness(0.84)"
            >
              <div
                ref={titleRef}
                className="pointer-events-none absolute inset-x-0 top-[6.8%] z-20 flex flex-col items-center px-2 text-center"
              >
                <p
                  className="title-text-shadow font-script text-[clamp(1.05rem,2.45vw,2.65rem)] leading-none tracking-[0.02em] text-[#efe5d2]/95"
                  style={{ fontFamily: "var(--font-script), cursive" }}
                >
                  Echoes beyond the frame
                </p>
                <h1
                  className="title-text-shadow mt-[0.35%] flex flex-col items-center font-display font-semibold uppercase tracking-[0.015em] text-[#efe5d0]/95"
                  style={{
                    fontFamily: "var(--font-oswald), sans-serif",
                    lineHeight: 0.87,
                    fontSize: "clamp(2.55rem, 8.95vw, 9.6rem)",
                  }}
                >
                  <span>LOST</span>
                  <span className="-mt-[0.01em]">EMPIRES</span>
                </h1>
              </div>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30"
                style={{
                  background:
                    "linear-gradient(218deg, rgba(244, 200, 132, 0.22) 0%, rgba(212, 162, 92, 0.08) 28%, transparent 56%)",
                  mixBlendMode: "screen",
                }}
              />
            </MuseumFrame>
          </div>

          {/* Four Surrounding Tilted Interactive Framed Paintings */}
          <div
            ref={nileRef}
            onMouseEnter={() => museumAudio.playPaintingHover()}
            className="absolute left-[4.4%] top-[14.2%] z-20 h-[33.5vh] w-[24.2vw] max-w-[460px] will-change-transform max-md:hidden"
            style={{ transformStyle: "preserve-3d" }}
          >
            <div className="frame-float-inner h-full w-full" style={{ transform: "rotate(15deg)" }}>
              <MuseumFrame
                src="/assets/painting-nile.jpg"
                alt="Ancient Egyptian Nile river with palm trees, felucca boat, and temple pylon"
                frameThickness="clamp(14px, 1.45vw, 25px)"
                className="h-full w-full transition-transform duration-700 ease-out hover:scale-[1.03]"
                blurCorner="top-left"
                blurAmount={6}
                lightWash="soft"
                paintingFilter="contrast(0.95) saturate(0.8) sepia(0.16) brightness(0.82)"
                interactive
                onClick={() => {
                  museumAudio.playClick();
                  goToStage("egypt");
                }}
              />
            </div>
          </div>

          <div
            ref={colosseumRef}
            onMouseEnter={() => museumAudio.playPaintingHover()}
            className="absolute left-[1.6%] top-[47.5%] z-[25] h-[33.5vh] w-[23.8vw] max-w-[450px] will-change-transform max-md:hidden"
            style={{ transformStyle: "preserve-3d" }}
          >
            <div className="frame-float-inner h-full w-full" style={{ transform: "rotate(-11.5deg)" }}>
              <MuseumFrame
                src="/assets/painting-colosseum.jpg"
                alt="Weathered Roman Colosseum ruins painted in dusty vintage oil tones"
                frameThickness="clamp(15px, 1.55vw, 27px)"
                className="h-full w-full transition-transform duration-700 ease-out hover:scale-[1.03]"
                blurCorner="bottom-left"
                blurAmount={6.5}
                lightWash="soft"
                paintingFilter="contrast(0.96) saturate(0.76) sepia(0.18) brightness(0.8)"
                interactive
                onClick={() => {
                  museumAudio.playClick();
                  setMonumentIndex(2);
                  goToStage("monuments");
                }}
              />
            </div>
          </div>

          <div
            ref={pyramidsRef}
            onMouseEnter={() => museumAudio.playPaintingHover()}
            className="absolute right-[3.4%] top-[6.2%] z-20 h-[33vh] w-[22.6vw] max-w-[430px] will-change-transform max-md:hidden"
            style={{ transformStyle: "preserve-3d" }}
          >
            <div className="frame-float-inner h-full w-full" style={{ transform: "rotate(-14deg)" }}>
              <MuseumFrame
                src="/assets/painting-pyramids.png"
                alt="Pyramids of Giza bathed in dusty amber desert light"
                frameThickness="clamp(15px, 1.48vw, 26px)"
                className="h-full w-full transition-transform duration-700 ease-out hover:scale-[1.03]"
                blurCorner="top-right"
                blurAmount={5}
                lightWash="strong"
                objectPosition="center 38%"
                paintingFilter="contrast(0.95) saturate(0.78) sepia(0.15) brightness(0.9)"
                interactive
                onClick={() => {
                  museumAudio.playClick();
                  goToStage("egypt");
                }}
              />
            </div>
          </div>

          <div
            ref={citadelRef}
            onMouseEnter={() => museumAudio.playPaintingHover()}
            className="absolute -right-[4.2%] top-[40.5%] z-[25] h-[39.5vh] w-[32vw] max-w-[600px] will-change-transform max-md:hidden"
            style={{ transformStyle: "preserve-3d" }}
          >
            <div className="frame-float-inner h-full w-full" style={{ transform: "rotate(-8.5deg)" }}>
              <MuseumFrame
                src="/assets/painting-citadel.jpg"
                alt="Ancient Mediterranean hilltop citadel city rising above dusty mountains"
                frameThickness="clamp(16px, 1.65vw, 29px)"
                className="h-full w-full transition-transform duration-700 ease-out hover:scale-[1.03]"
                blurCorner="bottom-right"
                blurAmount={6.5}
                lightWash="strong"
                objectPosition="38% center"
                paintingFilter="contrast(0.96) saturate(0.8) sepia(0.15) brightness(0.86)"
                interactive
                onClick={() => {
                  museumAudio.playClick();
                  goToStage("persia");
                }}
              />
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* INTERACTIVE SAND-REVEAL BACKGROUND (EXCLUSIVELY EGYPT & PERSIA)  */}
        {/* ================================================================ */}
        <SandRevealBackground
          stage={stage}
          disabled={activeDetailWorld !== null}
          crystalHovered={hoveredCrystal !== null}
        />

        {/* ================================================================ */}
        {/* UNIFIED 3D WEBGL SCENE (Astrolabe, Hero Bust, Crystals, Gateway, */}
        {/* Bronze Platform & Morphing 102k-Particle Sand Monuments!)        */}
        {/* ================================================================ */}
        <LostEmpiresWebGL
          stage={stage}
          loadProgress={loadProgress / 100}
          monumentIndex={monumentIndex}
          activeDetailWorld={activeDetailWorld}
          onCrystalClick={(world) => {
            setActiveDetailWorld(world);
            museumAudio.playDetailTransition(true, world);
          }}
          onCrystalHoverChange={setHoveredCrystal}
          className="absolute inset-0 z-20 h-full w-full"
        />

        {/* ================================================================ */}
        {/* GLOBAL ATMOSPHERE, PERIPHERAL CORNER BLUR, GOD RAYS & VIGNETTE   */}
        {/* ================================================================ */}
        <div
          aria-hidden="true"
          className="peripheral-dof-blur pointer-events-none absolute inset-0 z-30"
        />
        <div
          aria-hidden="true"
          className="peripheral-corner-haze pointer-events-none absolute inset-0 z-30"
        />
        <div
          ref={glowRef}
          aria-hidden="true"
          className="god-ray-wash pointer-events-none absolute -inset-[6%] z-30 will-change-transform"
          style={{ mixBlendMode: "screen" }}
        />
        <div
          aria-hidden="true"
          className="museum-vignette pointer-events-none absolute inset-0 z-30"
        />
        {stage === "hero" && (
          <div
            aria-hidden="true"
            className="bottom-cloak-haze pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[34vh]"
          />
        )}
        <div
          aria-hidden="true"
          className="museum-grain pointer-events-none absolute inset-0 z-30 opacity-[0.042]"
          style={{ mixBlendMode: "overlay" }}
        />

        {/* ================================================================ */}
        {/* PERSISTENT GLOBAL HEADER (EPOCH · Sound · Menu / Mobile Toggle)  */}
        {/* ================================================================ */}
        {stage !== "loading" && (
          <header className="pointer-events-none absolute inset-x-0 top-0 z-50 flex items-center justify-between px-[4vw] pt-[3.4vh] max-md:px-4 max-md:pt-[max(0.75rem,env(safe-area-inset-top))]">
            <button
              type="button"
              onClick={() => {
                museumAudio.playClick();
                goToStage("hero");
              }}
              onMouseEnter={() => museumAudio.playHoverTick()}
              onMouseMove={handleMagneticMove}
              onMouseLeave={handleMagneticLeave}
              className="touch-target hud-text-shadow pointer-events-auto inline-flex cursor-pointer items-center text-[clamp(1rem,1.42vw,1.45rem)] font-light uppercase tracking-[0.26em] text-[#f0e7d6]/95 transition-opacity duration-400 hover:opacity-75 active:opacity-75"
              style={{ fontFamily: "var(--font-oswald), sans-serif" }}
            >
              EPOCH
            </button>

            <div className="pointer-events-auto flex items-center gap-6 max-md:gap-2">
              <button
                type="button"
                data-sound-toggle="true"
                onClick={toggleSound}
                onMouseEnter={() => museumAudio.playHoverTick()}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? "Mute museum soundscape" : "Enable museum soundscape"}
                className="touch-target hud-text-shadow group inline-flex cursor-pointer items-center justify-center gap-2 text-[clamp(0.92rem,1.08vw,1.08rem)] italic tracking-[0.02em] text-[#ebe0cc]/86 transition-colors hover:text-[#fff6e5] active:scale-95 max-md:px-2"
                style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
              >
                <span className="inline-flex h-3 items-end gap-[2px]" aria-hidden="true">
                  <span
                    className={`w-[1.5px] bg-[#ead7b2] transition-all duration-300 ${
                      soundEnabled ? "h-3 animate-pulse" : "h-1 opacity-55"
                    }`}
                  />
                  <span
                    className={`w-[1.5px] bg-[#ead7b2] transition-all duration-300 ${
                      soundEnabled ? "h-2 animate-pulse" : "h-1.5 opacity-55"
                    }`}
                  />
                  <span
                    className={`w-[1.5px] bg-[#ead7b2] transition-all duration-300 ${
                      soundEnabled ? "h-2.5 animate-pulse" : "h-1 opacity-55"
                    }`}
                  />
                </span>
                <span>Sound</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !menuOpen;
                  setMenuOpen(next);
                  museumAudio.playMenuToggle(next);
                }}
                onMouseEnter={() => museumAudio.playHoverTick()}
                onMouseMove={handleMagneticMove}
                onMouseLeave={handleMagneticLeave}
                aria-expanded={menuOpen}
                aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                className="touch-target hud-text-shadow inline-flex cursor-pointer items-center justify-center gap-2 text-[clamp(1.05rem,1.4vw,1.42rem)] italic tracking-[0.02em] text-[#f2eadb]/95 transition-opacity duration-400 hover:opacity-75 active:scale-95 max-md:rounded-full max-md:border max-md:border-[#e6d0a6]/25 max-md:bg-[#140d09]/55 max-md:px-3.5 max-md:backdrop-blur-sm"
                style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
              >
                <span className="hidden flex-col gap-[3.5px] max-md:inline-flex" aria-hidden="true">
                  <span className={`block h-[1.2px] w-3.5 bg-[#f2eadb] transition-transform duration-300 ${menuOpen ? "translate-y-[4.7px] rotate-45" : ""}`} />
                  <span className={`block h-[1.2px] w-3.5 bg-[#f2eadb] transition-opacity duration-300 ${menuOpen ? "opacity-0" : ""}`} />
                  <span className={`block h-[1.2px] w-3.5 bg-[#f2eadb] transition-transform duration-300 ${menuOpen ? "-translate-y-[4.7px] -rotate-45" : ""}`} />
                </span>
                <span>{menuOpen ? "Close" : "Menu"}</span>
              </button>
            </div>
          </header>
        )}

        {/* ================================================================ */}
        {/* HERO FOOTER HUD (Wander / Enter gallery / Scroll to enter |)     */}
        {/* ================================================================ */}
        <footer
          ref={heroFooterRef}
          style={{ opacity: 0 }}
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-40 flex items-end justify-between px-[5.4vw] pb-[6.2vh] max-md:flex-col max-md:items-center max-md:gap-2.5 max-md:px-4 max-md:pb-[max(1.25rem,env(safe-area-inset-bottom))] max-md:text-center ${
            stage === "hero" ? "" : "pointer-events-none"
          }`}
        >
          <p
            className="hud-text-shadow max-w-[260px] text-[clamp(0.98rem,1.52vw,1.55rem)] italic leading-[1.24] text-[#f0e6d5]/92 max-md:max-w-[90vw]"
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            Wander through the
            <br className="max-md:hidden" />{" "}
            cities of the past.
          </p>

          <button
            type="button"
            disabled={stage !== "hero"}
            onClick={() => {
              museumAudio.playClick();
              goToStage("egypt");
            }}
            onMouseEnter={() => museumAudio.playHoverTick()}
            onMouseMove={handleMagneticMove}
            onMouseLeave={handleMagneticLeave}
            className={`touch-target hud-text-shadow group relative mb-[0.3vh] inline-flex cursor-pointer items-center justify-center text-[clamp(1.15rem,1.72vw,1.72rem)] italic tracking-[0.015em] text-[#f3ead9]/95 transition-colors duration-500 hover:text-[#fff6e5] active:scale-[0.97] max-md:mb-0 max-md:rounded-full max-md:border max-md:border-[#e6d0a6]/35 max-md:bg-[#160f0a]/60 max-md:px-6 max-md:backdrop-blur-sm ${
              stage === "hero" ? "pointer-events-auto" : "pointer-events-none"
            }`}
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            <span>Enter gallery</span>
            <span
              aria-hidden="true"
              className="absolute -bottom-[0.42rem] left-1/2 h-[1px] w-[124%] -translate-x-1/2 bg-[#e8d9bd]/80 transition-all duration-500 group-hover:w-[138%] group-hover:bg-[#f5e7cb] max-md:hidden"
            />
          </button>

          <div className="flex items-center gap-[1.1vw] max-md:hidden">
            <span
              className="hud-text-shadow text-[clamp(0.92rem,1.22vw,1.22rem)] italic tracking-[0.02em] text-[#efe5d3]/92"
              style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
            >
              Scroll to enter
            </span>
            <span
              aria-hidden="true"
              className="h-[clamp(30px,4.6vh,48px)] w-[1px] bg-[#eadec7]/80"
            />
          </div>
        </footer>

        {/* ================================================================ */}
        {/* SECTIONS 04 & 05: CRYSTAL HUD OVERLAYS (EGYPT & PERSIA)          */}
        {/* ================================================================ */}
        <CrystalHudOverlay
          world="egypt"
          visible={stage === "egypt" && activeDetailWorld === null}
          onEnterWorld={(w) => {
            setActiveDetailWorld(w);
            museumAudio.playDetailTransition(true, w);
          }}
        />
        <CrystalHudOverlay
          world="persia"
          visible={stage === "persia" && activeDetailWorld === null}
          onEnterWorld={(w) => {
            setActiveDetailWorld(w);
            museumAudio.playDetailTransition(true, w);
          }}
        />

        {/* ================================================================ */}
        {/* SECTION 06: ANCIENT GATEWAY PROMPT                               */}
        {/* ================================================================ */}
        <div
          ref={gatewayPromptRef}
          style={{ opacity: 0, visibility: "hidden" }}
          className="pointer-events-none absolute inset-x-0 bottom-[6.2%] z-40 flex items-center justify-center gap-4 px-4 max-md:bottom-[max(4dvh,22px)]"
        >
          <button
            type="button"
            onClick={() => {
              museumAudio.playClick();
              goToStage("monuments");
            }}
            onMouseEnter={() => museumAudio.playHoverTick()}
            className="touch-target hud-text-shadow pointer-events-auto inline-flex cursor-pointer items-center justify-center text-[clamp(1.05rem,1.38vw,1.38rem)] italic tracking-[0.02em] text-[#f3ead9]/92 transition-opacity hover:opacity-75 active:scale-[0.97] max-md:rounded-full max-md:border max-md:border-[#e6d0a6]/35 max-md:bg-[#160f0a]/60 max-md:px-6 max-md:backdrop-blur-sm"
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            Scroll through the gateway
          </button>
          <span
            aria-hidden="true"
            className="h-[clamp(26px,4.2vh,42px)] w-[1px] bg-[#e9dcc4]/75 max-md:hidden"
          />
        </div>

        {/* ================================================================ */}
        {/* SECTION 07: INTERACTIVE SAND MONUMENTS CAROUSEL HUD              */}
        {/* ================================================================ */}
        <MonumentsCarouselHud
          visible={stage === "monuments"}
          activeIndex={monumentIndex}
          onSelect={selectMonument}
          onPrev={() => selectMonument(monumentIndex - 1)}
          onNext={() => selectMonument(monumentIndex + 1)}
        />

        {/* ================================================================ */}
        {/* IMMERSIVE HISTORICAL DETAIL OVERLAYS (EGYPT & PERSIA)            */}
        {/* ================================================================ */}
        <WorldDetailOverlay
          world={activeDetailWorld}
          onClose={() => {
            const closing = activeDetailWorld;
            setActiveDetailWorld(null);
            museumAudio.playDetailTransition(false, closing ?? undefined);
          }}
        />

        {/* ================================================================ */}
        {/* SUBTLE VERTICAL STAGE PROGRESS INDICATOR (GALLERY SECTIONS)      */}
        {/* ================================================================ */}
        {isGalleryFrame && activeDetailWorld === null && (
          <div
            aria-label="Gallery chapters"
            className="pointer-events-auto absolute right-[2.2%] top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-3 max-md:hidden"
          >
            {STAGES.map((st) => {
              const active = st === stage;
              return (
                <button
                  key={st}
                  type="button"
                  aria-label={`Jump to ${st}`}
                  onMouseEnter={() => museumAudio.playHoverTick()}
                  onClick={() => {
                    museumAudio.playClick();
                    goToStage(st);
                  }}
                  className={`cursor-pointer rounded-full transition-all duration-500 ${
                    active
                      ? "h-6 w-[3px] bg-[#f4dec0]"
                      : "h-2 w-[3px] bg-[#d2ba92]/35 hover:bg-[#e8cfa5]/75"
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* ================================================================ */}
        {/* MOBILE TOUCH CHAPTER STEPPER (44x44px, ONLY <= 768px IN GALLERY) */}
        {/* ================================================================ */}
        {isGalleryFrame && activeDetailWorld === null && !menuOpen && (
          <div
            aria-label="Chapter navigation"
            className="pointer-events-auto absolute right-3 top-1/2 z-40 hidden -translate-y-1/2 flex-col gap-2 max-md:flex"
          >
            <button
              type="button"
              aria-label="Previous chapter"
              onClick={() => {
                museumAudio.playClick();
                stepStage(-1);
              }}
              className="touch-target flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#e6d0a6]/25 bg-[#150e0a]/60 text-sm text-[#f3e7d1]/90 backdrop-blur-sm active:scale-95 active:bg-[#23170f]/80"
            >
              ↑
            </button>
            <button
              type="button"
              aria-label="Next chapter"
              disabled={stage === "monuments"}
              onClick={() => {
                museumAudio.playClick();
                stepStage(1);
              }}
              className="touch-target flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#e6d0a6]/25 bg-[#150e0a]/60 text-sm text-[#f3e7d1]/90 backdrop-blur-sm active:scale-95 active:bg-[#23170f]/80 disabled:pointer-events-none disabled:opacity-25"
            >
              ↓
            </button>
          </div>
        )}

        {/* ================================================================ */}
        {/* MINIMAL MUSEUM COLLECTION MENU DRAWER (max 95vw + internal scroll)*/}
        {/* ================================================================ */}
        {menuOpen && (
          <aside
            className="mobile-modal-scroll absolute right-[4vw] top-[10.5vh] z-[60] max-h-[78dvh] w-[min(330px,92vw)] max-w-[95vw] overflow-y-auto rounded-[12px] border border-[#c7a66f]/25 bg-[#150e0a]/92 p-6 backdrop-blur-md max-md:right-1/2 max-md:top-[max(4.4rem,10dvh)] max-md:translate-x-1/2 max-md:p-4"
            style={{ boxShadow: "0 24px 64px rgba(0, 0, 0, 0.78)" }}
          >
            <p
              className="mb-3 text-[11px] uppercase tracking-[0.26em] text-[#c7a875]/82"
              style={{ fontFamily: "var(--font-oswald), sans-serif" }}
            >
              Exhibition Chapters
            </p>
            <ul className="space-y-1.5">
              {CHAPTER_NAV.map((item) => {
                const isCurrent = stage === item.stage;
                return (
                  <li key={item.stage}>
                    <button
                      type="button"
                      onMouseEnter={() => museumAudio.playHoverTick()}
                      onClick={() => {
                        museumAudio.playClick();
                        goToStage(item.stage);
                      }}
                      className={`touch-target group flex min-h-[48px] w-full cursor-pointer items-center justify-between border-b py-2 text-left transition-colors active:opacity-80 ${
                        isCurrent
                          ? "border-[#e4c68e]/55"
                          : "border-[#d4b783]/12 hover:border-[#d4b783]/45"
                      }`}
                    >
                      <div>
                        <span
                          className={`text-lg italic transition-colors ${
                            isCurrent
                              ? "text-[#fff7e7]"
                              : "text-[#efe5d2]/85 group-hover:text-[#fff6e5]"
                          }`}
                          style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
                        >
                          {item.title}
                        </span>
                        <span className="ml-2 text-xs italic text-[#bda682]/65">
                          {item.subtitle}
                        </span>
                      </div>
                      <span
                        className="text-[11px] tracking-[0.18em] text-[#c9ab78]/75"
                        style={{ fontFamily: "var(--font-oswald), sans-serif" }}
                      >
                        {item.num}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}
      </main>

      {/* ================================================================ */}
      {/* 01 — CINEMATIC SAND ASTROLABE LOADER OVERLAY                     */}
      {/* ================================================================ */}
      {loaderMounted && (
        <LoadingAstrolabeOverlay progress={loadProgress} exiting={loaderExiting} />
      )}
    </div>
  );
}
