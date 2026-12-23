/**
 * High-resolution procedural canvas textures for Three.js PBR materials:
 *  - Weathered engraved bronze-stone gateway ring albedo + bump map (Persian rosettes + cuneiform bands)
 *  - Brushed antique bronze concentric platform texture
 */

import * as THREE from "three";

export function createGatewayBronzeTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 256;

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const actx = albedoCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bctx = bumpCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rctx = roughCanvas.getContext("2d")!;

  // Base weathered bronze-stone patina gradient
  const grad = actx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#4b3822");
  grad.addColorStop(0.14, "#745834");
  grad.addColorStop(0.5, "#60482a");
  grad.addColorStop(0.86, "#7b5e38");
  grad.addColorStop(1, "#3a2a18");
  actx.fillStyle = grad;
  actx.fillRect(0, 0, width, height);

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, width, height);

  rctx.fillStyle = "#b8b8b8";
  rctx.fillRect(0, 0, width, height);

  // Subtle pitted ancient stone & bronze corrosion grain
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const s = 1 + rand() * 3.5;
    const dark = rand() < 0.55;
    actx.fillStyle = dark ? "rgba(24, 16, 9, 0.24)" : "rgba(186, 146, 86, 0.16)";
    actx.fillRect(x, y, s, s);
    bctx.fillStyle = dark ? "rgba(45, 45, 45, 0.35)" : "rgba(215, 215, 215, 0.25)";
    bctx.fillRect(x, y, s, s);
  }

  // Carved horizontal border moldings along inner & outer ring rims
  const drawRimBand = (y: number, h: number) => {
    actx.fillStyle = "#9d7a46";
    actx.fillRect(0, y, width, h);
    actx.fillStyle = "#2b1d10";
    actx.fillRect(0, y + h, width, 5);
    bctx.fillStyle = "#ececec";
    bctx.fillRect(0, y, width, h);
    bctx.fillStyle = "#181818";
    bctx.fillRect(0, y + h, width, 5);
    rctx.fillStyle = "#686868";
    rctx.fillRect(0, y, width, h);
  };
  drawRimBand(12, 16);
  drawRimBand(height - 32, 16);

  // Repeating Persian 12-petal lotus rosettes + cuneiform inscription panels!
  const panels = 4;
  const panelW = width / panels;

  for (let p = 0; p < panels; p++) {
    const px = p * panelW;
    const cx = px + panelW * 0.5;
    const cy = height * 0.5;

    // Carved dividing rib
    actx.fillStyle = "#2a1d10";
    actx.fillRect(px - 3, 28, 6, height - 56);
    bctx.fillStyle = "#181818";
    bctx.fillRect(px - 3, 28, 6, height - 56);

    // 12-petal sculpted Persian lotus rosette in center of each segment
    const drawRosette = (ctx: CanvasRenderingContext2D, colPetal: string, colStroke: string, colCenter: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      // Recessed circular housing
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fillStyle = colStroke;
      ctx.fill();

      for (let k = 0; k < 12; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI * 2) / 12);
        ctx.beginPath();
        ctx.ellipse(27, 0, 21, 8.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = colPetal;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = colStroke;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fillStyle = colCenter;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = colStroke;
      ctx.stroke();
      ctx.restore();
    };

    drawRosette(actx, "#a7844e", "#2b1d10", "#c29b5b");
    drawRosette(bctx, "#e8e8e8", "#202020", "#ffffff");
    drawRosette(rctx, "#686868", "#d0d0d0", "#555555");

    // Cuneiform-inspired wedge glyphs flanking each rosette
    const drawWedges = (startX: number, endX: number) => {
      for (let row = 0; row < 4; row++) {
        const wy = 56 + row * 40;
        let wx = startX;
        while (wx < endX - 16) {
          const kind = Math.floor(rand() * 3);
          const len = 10 + rand() * 14;
          const strokeGlyph = (ctx: CanvasRenderingContext2D, col: string) => {
            ctx.strokeStyle = col;
            ctx.fillStyle = col;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            if (kind === 0) {
              // Horizontal wedge
              ctx.moveTo(wx, wy);
              ctx.lineTo(wx + len, wy);
              ctx.moveTo(wx, wy - 4);
              ctx.lineTo(wx + 5, wy);
              ctx.lineTo(wx, wy + 4);
            } else if (kind === 1) {
              // Vertical nail
              ctx.moveTo(wx + 4, wy - 8);
              ctx.lineTo(wx + 4, wy + 10);
              ctx.moveTo(wx, wy - 8);
              ctx.lineTo(wx + 8, wy - 8);
            } else {
              // Diagonal chevron pair
              ctx.moveTo(wx, wy - 5);
              ctx.lineTo(wx + 8, wy + 2);
              ctx.lineTo(wx, wy + 8);
              ctx.moveTo(wx + 7, wy - 5);
              ctx.lineTo(wx + 14, wy + 2);
            }
            ctx.stroke();
          };
          strokeGlyph(actx, "#2a1c0e");
          strokeGlyph(bctx, "#161616");
          wx += len + 10;
        }
      }
    };

    drawWedges(px + 16, cx - 68);
    drawWedges(cx + 68, px + panelW - 16);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bumpMap, roughnessMap };
}
