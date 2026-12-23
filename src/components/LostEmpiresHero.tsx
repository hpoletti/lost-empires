"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { MuseumFrame } from "./MuseumFrame";
import SandCharacterCanvas from "./SandCharacterCanvas";

interface ArchivePlate {
  id: string;
  title: string;
  era: string;
  location: string;
  note: string;
}

const ARCHIVE_PLATES: ArchivePlate[] = [
  {
    id: "persepolis",
    title: "Gate of All Nations",
    era: "c. 518 BCE",
    location: "Persepolis, Persia",
    note: "Monumental limestone portals guarded by colossal winged bulls overlooking the valley ruins.",
  },
  {
    id: "nile",
    title: "Hypostyle on the Nile",
    era: "c. 1390 BCE",
    location: "Thebes, Ancient Egypt",
    note: "Lateen feluccas drifting past sandstone temple pylons in fading amber dusk.",
  },
  {
    id: "colosseum",
    title: "Flavian Amphitheatre",
    era: "80 CE",
    location: "Rome, Italy",
    note: "Tiered travertine arches weathered by centuries of imperial spectacle and quiet decay.",
  },
  {
    id: "giza",
    title: "Plateau of Giza",
    era: "c. 2560 BCE",
    location: "Lower Egypt",
    note: "Three limestone monuments emerging from dusty ochre haze beneath an amber sky.",
  },
  {
    id: "citadel",
    title: "The Upper Acropolis",
    era: "c. 447 BCE",
    location: "Mediterranean Basin",
    note: "Fortified temples and terraced stone quarters rising above mist-veiled valleys.",
  },
];

export default function LostEmpiresHero() {
  const rootRef = useRef<HTMLElement>(null);
  const wallRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLDivElement>(null);
  const nileRef = useRef<HTMLDivElement>(null);
  const colosseumRef = useRef<HTMLDivElement>(null);
  const pyramidsRef = useRef<HTMLDivElement>(null);
  const citadelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedPlate, setSelectedPlate] = useState<ArchivePlate | null>(null);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const ctx = gsap.context(() => {
      // Restrained cinematic entrance
      gsap.fromTo(
        centerRef.current,
        { opacity: 0, scale: 0.96 },
        { opacity: 1, scale: 1, duration: 1.3, ease: "power3.out" }
      );
      gsap.fromTo(
        titleRef.current,
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 1.15, delay: 0.25, ease: "power3.out" }
      );

      const sideFrames = [
        { el: nileRef.current, x: -28, y: -16, d: 0.18 },
        { el: colosseumRef.current, x: -34, y: 20, d: 0.3 },
        { el: pyramidsRef.current, x: 28, y: -18, d: 0.24 },
        { el: citadelRef.current, x: 34, y: 18, d: 0.36 },
      ];
      sideFrames.forEach(({ el, x, y, d }) => {
        if (!el) return;
        gsap.fromTo(
          el,
          { opacity: 0, x, y },
          {
            opacity: 1,
            x: 0,
            y: 0,
            duration: 1.25,
            delay: d,
            ease: "power3.out",
          }
        );
      });

      gsap.fromTo(
        ".hud-fade-in",
        { opacity: 0, y: 8 },
        {
          opacity: 1,
          y: 0,
          duration: 1.0,
          delay: 0.55,
          stagger: 0.08,
          ease: "power2.out",
        }
      );

      if (prefersReducedMotion) return;

      // Subtle continuous independent floating motion on each of the four side paintings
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

      // Independent multidirectional cursor parallax with distinct distance, tilt, and lag
      const parallaxLayers = [
        {
          el: wallRef.current,
          dx: -12,
          dy: -8,
          rx: 0,
          ry: 0,
          rz: 0,
          dur: 1.9,
        },
        {
          el: centerRef.current,
          dx: -18,
          dy: -10,
          rx: 1.4,
          ry: -1.8,
          rz: 0,
          dur: 1.45,
        },
        {
          el: nileRef.current,
          dx: -36,
          dy: -22,
          rx: 3.4,
          ry: -4.2,
          rz: -1.6,
          dur: 1.15,
        },
        {
          el: colosseumRef.current,
          dx: -48,
          dy: 28,
          rx: 4.2,
          ry: -4.8,
          rz: 1.9,
          dur: 0.92,
        },
        {
          el: pyramidsRef.current,
          dx: 38,
          dy: -24,
          rx: 3.6,
          ry: -4.0,
          rz: 1.7,
          dur: 1.28,
        },
        {
          el: citadelRef.current,
          dx: 52,
          dy: 26,
          rx: 3.8,
          ry: -4.5,
          rz: -1.5,
          dur: 0.98,
        },
        {
          el: glowRef.current,
          dx: 24,
          dy: -14,
          rx: 0,
          ry: 0,
          rz: 0,
          dur: 2.1,
        },
      ].filter((layer) => layer.el !== null);

      const setters = parallaxLayers.map((cfg) => ({
        cfg,
        xTo: gsap.quickTo(cfg.el!, "x", { duration: cfg.dur, ease: "power3.out" }),
        yTo: gsap.quickTo(cfg.el!, "y", { duration: cfg.dur, ease: "power3.out" }),
        rxTo: cfg.rx
          ? gsap.quickTo(cfg.el!, "rotationX", {
              duration: cfg.dur * 1.05,
              ease: "power3.out",
            })
          : null,
        ryTo: cfg.ry
          ? gsap.quickTo(cfg.el!, "rotationY", {
              duration: cfg.dur * 1.05,
              ease: "power3.out",
            })
          : null,
        rzTo: cfg.rz
          ? gsap.quickTo(cfg.el!, "rotationZ", {
              duration: cfg.dur * 1.12,
              ease: "power3.out",
            })
          : null,
      }));

      const handlePointerMove = (e: PointerEvent) => {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        for (const s of setters) {
          s.xTo(nx * s.cfg.dx);
          s.yTo(ny * s.cfg.dy);
          if (s.rxTo) s.rxTo(-ny * s.cfg.rx);
          if (s.ryTo) s.ryTo(nx * s.cfg.ry);
          if (s.rzTo) s.rzTo(nx * s.cfg.rz);
        }
      };

      const handlePointerLeave = () => {
        for (const s of setters) {
          s.xTo(0);
          s.yTo(0);
          if (s.rxTo) s.rxTo(0);
          if (s.ryTo) s.ryTo(0);
          if (s.rzTo) s.rzTo(0);
        }
      };

      window.addEventListener("pointermove", handlePointerMove, { passive: true });
      window.addEventListener("pointerleave", handlePointerLeave);

      return () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerleave", handlePointerLeave);
      };
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <main
      ref={rootRef}
      className="relative h-screen w-screen overflow-hidden bg-[#140d0a]"
      style={{ perspective: "1400px" }}
    >
      {/* LAYER 0: Empty antique burgundy damask wall + dark walnut wainscoting */}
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
        {/* Subtle depth darkening behind side frames */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 75% 70% at 50% 42%, rgba(28, 14, 12, 0.08) 0%, rgba(12, 6, 5, 0.48) 100%)",
          }}
        />
      </div>

      {/* LAYER 1 & 2: Centerpiece ornate framed Mesopotamian ruins + headline */}
      <div
        ref={centerRef}
        className="absolute left-1/2 top-[4.2%] z-10 h-[70.8vh] w-[54.8vw] min-w-[320px] max-w-[1060px] -translate-x-1/2 will-change-transform max-md:top-[12%] max-md:h-[58vh] max-md:w-[88vw]"
        style={{ transformStyle: "preserve-3d" }}
      >
        <MuseumFrame
          src="/assets/painting-center.jpg"
          alt="Ancient Mesopotamian ruins with winged bull guardian statue and distant columns"
          frameThickness="clamp(28px, 3.3vw, 56px)"
          className="h-full w-full"
          lightWash="strong"
          objectPosition="center 46%"
          paintingFilter="contrast(0.95) saturate(0.8) sepia(0.14) brightness(0.84)"
        >
          {/* Editorial title nested INSIDE the center frame, behind the sand character head */}
          <div
            ref={titleRef}
            className="pointer-events-none absolute inset-x-0 top-[6.8%] z-20 flex flex-col items-center text-center"
          >
            <p
              className="title-text-shadow font-script text-[clamp(1.2rem,2.45vw,2.65rem)] leading-none tracking-[0.02em] text-[#efe5d2]/95"
              style={{
                fontFamily: "var(--font-script), cursive",
              }}
            >
              Echoes beyond the frame
            </p>
            <h1
              className="title-text-shadow mt-[0.35%] flex flex-col items-center font-display font-semibold uppercase tracking-[0.015em] text-[#efe5d0]/95"
              style={{
                fontFamily: "var(--font-oswald), sans-serif",
                lineHeight: 0.87,
                fontSize: "clamp(3.15rem, 8.95vw, 9.6rem)",
              }}
            >
              <span>LOST</span>
              <span className="-mt-[0.01em]">EMPIRES</span>
            </h1>
          </div>

          {/* Soft atmospheric sky-to-frame blend so light shafts cross the title gently */}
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

      {/* LAYER 3: Four surrounding tilted interactive antique framed paintings */}
      {/* Top-Left: Ancient Egyptian Nile river & temple */}
      <div
        ref={nileRef}
        className="absolute left-[4.4%] top-[14.2%] z-20 h-[33.5vh] w-[24.2vw] max-w-[460px] will-change-transform max-md:hidden"
        style={{
          transformStyle: "preserve-3d",
        }}
      >
        <div
          className="frame-float-inner h-full w-full"
          style={{ transform: "rotate(15deg)" }}
        >
          <MuseumFrame
            src="/assets/painting-nile.jpg"
            alt="Ancient Egyptian Nile river with palm trees, felucca boat, and temple pylon"
            frameThickness="clamp(14px, 1.45vw, 25px)"
            className="h-full w-full transition-transform duration-700 ease-out hover:scale-[1.03]"
            blurCorner="top-left"
            blurAmount={5.5}
            lightWash="soft"
            paintingFilter="contrast(0.95) saturate(0.8) sepia(0.16) brightness(0.82)"
            interactive
            onClick={() => setSelectedPlate(ARCHIVE_PLATES[1])}
          />
        </div>
      </div>

      {/* Bottom-Left: Roman Colosseum ruins */}
      <div
        ref={colosseumRef}
        className="absolute left-[1.6%] top-[47.5%] z-[25] h-[33.5vh] w-[23.8vw] max-w-[450px] will-change-transform max-md:hidden"
        style={{
          transformStyle: "preserve-3d",
        }}
      >
        <div
          className="frame-float-inner h-full w-full"
          style={{ transform: "rotate(-11.5deg)" }}
        >
          <MuseumFrame
            src="/assets/painting-colosseum.jpg"
            alt="Weathered Roman Colosseum ruins painted in dusty vintage oil tones"
            frameThickness="clamp(15px, 1.55vw, 27px)"
            className="h-full w-full transition-transform duration-700 ease-out hover:scale-[1.03]"
            blurCorner="bottom-left"
            blurAmount={6}
            lightWash="soft"
            paintingFilter="contrast(0.96) saturate(0.76) sepia(0.18) brightness(0.8)"
            interactive
            onClick={() => setSelectedPlate(ARCHIVE_PLATES[2])}
          />
        </div>
      </div>

      {/* Top-Right: Pyramids of Giza */}
      <div
        ref={pyramidsRef}
        className="absolute right-[3.4%] top-[6.2%] z-20 h-[33vh] w-[22.6vw] max-w-[430px] will-change-transform max-md:hidden"
        style={{
          transformStyle: "preserve-3d",
        }}
      >
        <div
          className="frame-float-inner h-full w-full"
          style={{ transform: "rotate(-14deg)" }}
        >
          <MuseumFrame
            src="/assets/painting-pyramids.png"
            alt="Pyramids of Giza bathed in dusty amber desert light"
            frameThickness="clamp(15px, 1.48vw, 26px)"
            className="h-full w-full transition-transform duration-700 ease-out hover:scale-[1.03]"
            blurCorner="top-right"
            blurAmount={4.5}
            lightWash="strong"
            objectPosition="center 38%"
            paintingFilter="contrast(0.95) saturate(0.78) sepia(0.15) brightness(0.9)"
            interactive
            onClick={() => setSelectedPlate(ARCHIVE_PLATES[3])}
          />
        </div>
      </div>

      {/* Bottom-Right: Ancient Mediterranean hilltop citadel / acropolis */}
      <div
        ref={citadelRef}
        className="absolute -right-[4.2%] top-[40.5%] z-[25] h-[39.5vh] w-[32vw] max-w-[600px] will-change-transform max-md:hidden"
        style={{
          transformStyle: "preserve-3d",
        }}
      >
        <div
          className="frame-float-inner h-full w-full"
          style={{ transform: "rotate(-8.5deg)" }}
        >
          <MuseumFrame
            src="/assets/painting-citadel.jpg"
            alt="Ancient Mediterranean hilltop citadel city rising above dusty mountains"
            frameThickness="clamp(16px, 1.65vw, 29px)"
            className="h-full w-full transition-transform duration-700 ease-out hover:scale-[1.03]"
            blurCorner="bottom-right"
            blurAmount={6}
            lightWash="strong"
            objectPosition="38% center"
            paintingFilter="contrast(0.96) saturate(0.8) sepia(0.15) brightness(0.86)"
            interactive
            onClick={() => setSelectedPlate(ARCHIVE_PLATES[4])}
          />
        </div>
      </div>

      {/* LAYER 4: Real-time GPU-accelerated Three.js sand particle character */}
      <SandCharacterCanvas className="absolute inset-0 z-30 h-full w-full" />

      {/* LAYER 5: Atmospheric corner blending, diffused upper-right light & grain */}
      <div
        ref={glowRef}
        aria-hidden="true"
        className="god-ray-wash pointer-events-none absolute -inset-[6%] z-40 will-change-transform"
        style={{ mixBlendMode: "screen" }}
      />
      <div
        aria-hidden="true"
        className="museum-vignette pointer-events-none absolute inset-0 z-40"
      />
      <div
        aria-hidden="true"
        className="bottom-cloak-haze pointer-events-none absolute inset-x-0 bottom-0 z-40 h-[34vh]"
      />
      <div
        aria-hidden="true"
        className="museum-grain pointer-events-none absolute inset-0 z-40 opacity-[0.045]"
        style={{ mixBlendMode: "overlay" }}
      />

      {/* LAYER 6: Minimal museum editorial UI */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-50 flex items-start justify-between px-[4.2vw] pt-[4.1vh]">
        <a
          href="#"
          className="hud-fade-in hud-text-shadow pointer-events-auto text-[clamp(0.95rem,1.42vw,1.45rem)] font-light uppercase tracking-[0.26em] text-[#f0e7d6]/95 transition-opacity duration-500 hover:opacity-75"
          style={{ fontFamily: "var(--font-oswald), sans-serif" }}
        >
          EPOCH
        </a>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="hud-fade-in hud-text-shadow pointer-events-auto cursor-pointer text-[clamp(1.05rem,1.4vw,1.42rem)] italic tracking-[0.02em] text-[#f2eadb]/95 transition-opacity duration-500 hover:opacity-75"
          style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
        >
          {menuOpen ? "Close" : "Menu"}
        </button>
      </header>

      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-50 flex items-end justify-between px-[5.4vw] pb-[6.2vh]">
        {/* Bottom-Left poetic subtitle */}
        <p
          className="hud-fade-in hud-text-shadow max-w-[260px] text-[clamp(1rem,1.52vw,1.55rem)] italic leading-[1.24] text-[#f0e6d5]/92"
          style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
        >
          Wander through the
          <br />
          cities of the past.
        </p>

        {/* Bottom-Center CTA with fine hairline underline */}
        <button
          type="button"
          onClick={() => setSelectedPlate(ARCHIVE_PLATES[0])}
          className="hud-fade-in hud-text-shadow group pointer-events-auto relative mb-[0.3vh] cursor-pointer text-[clamp(1.15rem,1.72vw,1.72rem)] italic tracking-[0.015em] text-[#f3ead9]/95 transition-colors duration-500 hover:text-[#fff6e5]"
          style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
        >
          <span>Enter gallery</span>
          <span
            aria-hidden="true"
            className="absolute -bottom-[0.42rem] left-1/2 h-[1px] w-[124%] -translate-x-1/2 bg-[#e8d9bd]/80 transition-all duration-500 group-hover:w-[138%] group-hover:bg-[#f5e7cb]"
          />
        </button>

        {/* Bottom-Right subtle scroll indicator */}
        <div className="hud-fade-in flex items-center gap-[1.1vw] max-sm:hidden">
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

      {/* Subtle translucent archive drawer when Menu is toggled (no clutter on default hero) */}
      {menuOpen && (
        <aside
          className="absolute right-[4.2vw] top-[11vh] z-[60] w-[min(320px,84vw)] border border-[#c7a66f]/25 bg-[#150e0a]/88 p-6 backdrop-blur-md"
          style={{
            boxShadow: "0 24px 60px rgba(0, 0, 0, 0.72)",
          }}
        >
          <p
            className="mb-4 text-[11px] uppercase tracking-[0.26em] text-[#c7a875]/80"
            style={{ fontFamily: "var(--font-oswald), sans-serif" }}
          >
            Collection Index
          </p>
          <ul className="space-y-3">
            {ARCHIVE_PLATES.map((plate) => (
              <li key={plate.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlate(plate);
                    setMenuOpen(false);
                  }}
                  className="group flex w-full cursor-pointer items-baseline justify-between border-b border-[#d4b783]/12 pb-2 text-left transition-colors hover:border-[#d4b783]/45"
                >
                  <span
                    className="text-lg italic text-[#efe5d2]/90 transition-colors group-hover:text-[#fff6e5]"
                    style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
                  >
                    {plate.title}
                  </span>
                  <span className="text-[11px] tracking-[0.14em] text-[#b99b6c]/70">
                    {plate.era}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}

      {/* Minimal museum plate caption toast on click */}
      {selectedPlate && (
        <div
          className="absolute bottom-[13vh] left-1/2 z-[60] flex w-[min(420px,88vw)] -translate-x-1/2 items-start justify-between gap-4 border border-[#c7a66f]/28 bg-[#160f0b]/86 px-5 py-4 backdrop-blur-md"
          style={{ boxShadow: "0 18px 48px rgba(0,0,0,0.68)" }}
        >
          <div>
            <p
              className="text-[10px] uppercase tracking-[0.24em] text-[#c7a875]/85"
              style={{ fontFamily: "var(--font-oswald), sans-serif" }}
            >
              {selectedPlate.location} · {selectedPlate.era}
            </p>
            <h2
              className="mt-1 text-xl italic text-[#f2e8d6]"
              style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
            >
              {selectedPlate.title}
            </h2>
            <p
              className="mt-1 text-sm leading-relaxed text-[#dfd3be]/80"
              style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
            >
              {selectedPlate.note}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPlate(null)}
            aria-label="Close plate note"
            className="cursor-pointer text-sm italic text-[#d5c3a2]/75 transition-colors hover:text-[#fff5e2]"
            style={{ fontFamily: "var(--font-cormorant), Georgia, serif" }}
          >
            Close
          </button>
        </div>
      )}
    </main>
  );
}
