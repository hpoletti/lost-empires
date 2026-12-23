"use client";

import React from "react";

export type BlurCorner =
  | "none"
  | "top-left"
  | "bottom-left"
  | "top-right"
  | "bottom-right";

interface MuseumFrameProps {
  src: string;
  alt: string;
  /** CSS border width controlling antique gold frame molding thickness */
  frameThickness: string;
  /** Additional shadow/depth class */
  className?: string;
  /** Which outer corner dissolves into soft optical depth-of-field blur */
  blurCorner?: BlurCorner;
  /** Strength of edge DOF blur in pixels */
  blurAmount?: number;
  /** Optional warm upper-right light wash across the painting surface */
  lightWash?: "none" | "soft" | "strong";
  /** Object position for painting framing */
  objectPosition?: string;
  /** Subtle darken/desaturate filter to lock cohesion with reference lighting */
  paintingFilter?: string;
  /** Subtle corner vignette inside frame rabbet */
  innerVignette?: boolean;
  children?: React.ReactNode;
  interactive?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}

const BLUR_MASK_CLASS: Record<BlurCorner, string> = {
  none: "",
  "top-left": "blur-mask-top-left",
  "bottom-left": "blur-mask-bottom-left",
  "top-right": "blur-mask-top-right",
  "bottom-right": "blur-mask-bottom-right",
};

export const MuseumFrame = React.forwardRef<HTMLDivElement, MuseumFrameProps>(
  function MuseumFrame(
    {
      src,
      alt,
      frameThickness,
      className = "",
      blurCorner = "none",
      blurAmount = 5,
      lightWash = "none",
      objectPosition = "center center",
      paintingFilter = "contrast(0.96) saturate(0.84) sepia(0.14) brightness(0.88)",
      innerVignette = true,
      children,
      interactive = false,
      onClick,
      style,
    },
    ref
  ) {
    const maskClass = BLUR_MASK_CLASS[blurCorner];

    return (
      <div
        ref={ref}
        onClick={onClick}
        style={style}
        className={`group relative select-none will-change-transform ${
          interactive ? "cursor-pointer" : ""
        } ${className}`}
      >
        {/* Multi-layered grounded museum shadow on the damask wall */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3%] -z-10 transition-opacity duration-700"
          style={{
            boxShadow:
              "0 28px 58px rgba(4, 2, 1, 0.86), 0 12px 26px rgba(6, 3, 2, 0.72), -10px 18px 34px rgba(4, 2, 1, 0.55)",
          }}
        />

        {/* Crisp base framed painting */}
        <div
          className="relative h-full w-full transition-transform duration-700 ease-out"
          style={{
            boxSizing: "border-box",
          }}
        >
          {/* Inner canvas artwork inset snugly inside frame opening */}
          <div
            className="absolute overflow-hidden bg-[#1a130e]"
            style={{
              inset: `calc(${frameThickness} * 0.76)`,
            }}
          >
            <img
              src={src}
              alt={alt}
              draggable={false}
              className="h-full w-full object-cover transition-transform duration-[1100ms] ease-out will-change-transform group-hover:scale-[1.035]"
              style={{
                objectPosition,
                filter: paintingFilter,
              }}
            />

            {/* Subtle dark inner rabbet shadow cast by carved gold lip onto canvas */}
            {innerVignette && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  boxShadow:
                    "inset 0 0 24px rgba(8, 5, 3, 0.78), inset 2px 3px 10px rgba(0, 0, 0, 0.6)",
                }}
              />
            )}

            {/* Aged museum varnish & upper-right light sheen */}
            {lightWash !== "none" && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    lightWash === "strong"
                      ? "radial-gradient(ellipse 95% 85% at 100% 0%, rgba(244, 198, 128, 0.36) 0%, rgba(208, 152, 82, 0.14) 44%, transparent 78%)"
                      : "radial-gradient(ellipse 85% 75% at 96% 4%, rgba(238, 194, 126, 0.22) 0%, rgba(186, 134, 70, 0.06) 46%, transparent 75%)",
                  mixBlendMode: "screen",
                }}
              />
            )}

            {/* Subtle interactive hover glow on painting surface */}
            {interactive && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-700 group-hover:opacity-100"
                style={{
                  background:
                    "radial-gradient(ellipse 80% 70% at 75% 20%, rgba(242, 204, 142, 0.14) 0%, transparent 72%)",
                }}
              />
            )}

            {/* Optional layered content inside center painting (e.g. LOST EMPIRES title) */}
            {children}
          </div>

          {/* 9-slice real ornate carved antique baroque gilded frame overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              borderStyle: "solid",
              borderWidth: frameThickness,
              borderColor: "transparent",
              borderImageSource: "url('/assets/frame-ornate.png')",
              borderImageSlice: 192,
              borderImageRepeat: "stretch",
              filter:
                "brightness(0.86) contrast(1.06) saturate(0.78) sepia(0.14)",
            }}
          />

          {/* Subtle golden specular edge catch from upper-right museum spotlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-700 group-hover:opacity-100"
            style={{
              border: "1px solid transparent",
              background:
                "linear-gradient(218deg, rgba(244, 206, 142, 0.24) 0%, rgba(212, 168, 98, 0.06) 28%, transparent 56%, rgba(8, 4, 2, 0.28) 100%)",
              mixBlendMode: "soft-light",
            }}
          />
        </div>

        {/* Directional optical depth-of-field blur overlay on outer corner */}
        {blurCorner !== "none" && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-[2%] z-30 overflow-hidden transition-opacity duration-700 ${maskClass} ${
              interactive ? "group-hover:opacity-55" : ""
            }`}
            style={{
              filter: `blur(${blurAmount}px) brightness(0.88) saturate(0.86)`,
            }}
          >
            <div
              className="absolute overflow-hidden"
              style={{
                inset: `calc(2% + ${frameThickness} * 0.76)`,
              }}
            >
              <img
                src={src}
                alt=""
                draggable={false}
                className="h-full w-full object-cover"
                style={{
                  objectPosition,
                  filter: paintingFilter,
                }}
              />
            </div>
            <div
              className="absolute inset-[2%]"
              style={{
                borderStyle: "solid",
                borderWidth: frameThickness,
                borderColor: "transparent",
                borderImageSource: "url('/assets/frame-ornate.png')",
                borderImageSlice: 192,
                borderImageRepeat: "stretch",
                filter:
                  "brightness(0.84) contrast(1.04) saturate(0.76) sepia(0.14)",
              }}
            />
          </div>
        )}
      </div>
    );
  }
);
