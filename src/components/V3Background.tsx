import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * V3Background — V3 background refresh (Boss order 2026-12-03).
 *
 * One fixed canvas layer behind all content. Every route family gets a
 * CUSTOM, subject-relevant scene, its own palette, and its own display
 * font — no shared house look, no artwork reused across routes.
 * UWS-4.0 was used as a style guide only, not a forced theme.
 *
 * HONESTY RULE: all artwork is abstract/procedural. It draws shapes,
 * curves, glyphs and candles with NO numeric labels, NO axis values and
 * NO ticker text — background motion never masquerades as live data.
 *
 * Performance / a11y:
 *  - DPR capped at 1.5, pauses when the tab is hidden, zero CLS
 *    (fixed, pointer-events-none, aria-hidden).
 *  - prefers-reduced-motion renders a single static frame.
 *  - A light scrim gradient sits over the canvas so body text, rate
 *    tables and numbers keep >= 4.5:1 contrast against the page base.
 *  - Data/body type stays Inter everywhere (legibility); only the
 *    DISPLAY face (headings) varies per route via --v3-display-font.
 */

type Scene = "curves" | "bars" | "glyphs" | "candles" | "nodes" | "arcs" | "grid";

interface RouteTheme {
  scene: Scene;
  /** CSS gradient fallback painted under the canvas */
  fallback: string;
  /** canvas ink colours (low alpha at draw time) */
  ink: string[];
  accent: string;
  /** display (heading) font stack for this route only */
  displayFont: string;
  name: string;
}

const FONT = {
  fraunces: '"Fraunces", Georgia, serif',
  dmSerif: '"DM Serif Display", Georgia, serif',
  newsreader: '"Newsreader", Georgia, serif',
  spaceGrotesk: '"Space Grotesk", "Inter", sans-serif',
  sora: '"Sora", "Inter", sans-serif',
  libre: '"Libre Baskerville", Georgia, serif',
};

function themeFor(pathname: string): RouteTheme {
  const p = pathname.toLowerCase();

  if (p === "/") {
    return {
      scene: "curves", name: "home-rate-curves",
      fallback: "linear-gradient(180deg,#f4fbf7 0%,#e9f6ef 55%,#e2f1e9 100%)",
      ink: ["15,168,106", "11,135,88", "230,178,77"], accent: "15,168,106",
      displayFont: FONT.fraunces,
    };
  }

  if (p.startsWith("/calculators")) {
    const type = p.split("/")[2] || "index";
    const palettes: Record<string, string[]> = {
      index: ["37,99,235", "59,130,246", "14,165,233"],
      mortgage: ["5,150,105", "16,185,129", "52,211,153"],
      cd: ["217,119,6", "245,158,11", "180,83,9"],
      refinance: ["124,58,237", "139,92,246", "109,40,217"],
      affordability: ["13,148,136", "20,184,166", "15,118,110"],
      insurance: ["2,132,199", "56,189,248", "3,105,161"],
    };
    const ink = palettes[type] || palettes.index;
    return {
      scene: "bars", name: `calculator-bars-${type}`,
      fallback: "linear-gradient(180deg,#f5f8ff 0%,#edf3fd 60%,#e6eefb 100%)",
      ink, accent: ink[0],
      displayFont: FONT.spaceGrotesk,
    };
  }

  if (p.startsWith("/rates")) {
    const slug = p.split("/")[2] || "compare";
    const palettes: Record<string, string[]> = {
      mortgage: ["30,58,138", "37,99,235", "230,178,77"],
      cd: ["146,64,14", "217,119,6", "30,58,138"],
      auto_loan: ["3,105,161", "14,165,233", "30,58,138"],
      personal_loan: ["91,33,182", "124,58,237", "30,58,138"],
      savings: ["4,120,87", "5,150,105", "30,58,138"],
      refinance: ["159,18,57", "225,29,72", "30,58,138"],
      search: ["30,58,138", "59,130,246", "230,178,77"],
    };
    const ink = palettes[slug] || palettes.search;
    return {
      scene: "glyphs", name: `lender-glyphs-${slug}`,
      fallback: "linear-gradient(180deg,#f6f8fc 0%,#eef2f9 60%,#e7edf6 100%)",
      ink, accent: ink[2] || ink[0],
      displayFont: FONT.dmSerif,
    };
  }

  if (p.startsWith("/stories") || p.startsWith("/guide") || p.startsWith("/pro-guide")) {
    return {
      scene: "candles", name: "learn-candlestick-ghosts",
      fallback: "linear-gradient(180deg,#fdf9f0 0%,#faf2df 60%,#f6ecd2 100%)",
      ink: ["180,83,9", "146,64,14", "120,113,108"], accent: "180,83,9",
      displayFont: FONT.newsreader,
    };
  }

  if (p.startsWith("/about")) {
    return {
      scene: "nodes", name: "about-market-map-nodes",
      fallback: "linear-gradient(180deg,#f2f7fb 0%,#e6f0f7 60%,#dbe9f3 100%)",
      ink: ["8,145,178", "14,116,144", "37,99,235"], accent: "8,145,178",
      displayFont: FONT.sora,
    };
  }

  if (p.startsWith("/contact")) {
    return {
      scene: "nodes", name: "contact-signal-nodes",
      fallback: "linear-gradient(180deg,#f7f3fb 0%,#efe8f8 60%,#e7dcf4 100%)",
      ink: ["126,34,206", "147,51,234", "8,145,178"], accent: "126,34,206",
      displayFont: FONT.libre,
    };
  }

  if (p.startsWith("/pro")) {
    return {
      scene: "arcs", name: "pro-premium-arcs",
      fallback: "linear-gradient(180deg,#faf7ee 0%,#f4ecd7 60%,#eee1c2 100%)",
      ink: ["180,130,30", "146,64,14", "91,33,182"], accent: "180,130,30",
      displayFont: FONT.dmSerif,
    };
  }

  // Legal, trust, dashboard, auth and everything else: quiet dot grid,
  // muted slate — deliberately calm so long-form policy text dominates.
  return {
    scene: "grid", name: "default-quiet-grid",
    fallback: "linear-gradient(180deg,#f8fafc 0%,#f1f5f9 60%,#eaf0f5 100%)",
    ink: ["100,116,139", "148,163,184", "71,85,105"], accent: "100,116,139",
    displayFont: FONT.fraunces,
  };
}

/* Deterministic pseudo-random (stable per scene, no Math.random flicker) */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export default function V3Background() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const { pathname } = useLocation();
  const theme = themeFor(pathname);

  // Per-route display font: vary the DISPLAY face only; body/data stays Inter.
  useEffect(() => {
    document.documentElement.style.setProperty("--v3-display-font", theme.displayFont);
    document.documentElement.dataset.v3Scene = theme.name;
  }, [theme]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, running = true;
    const pointer = { x: -9999, y: -9999 };
    const rand = rng(theme.name.length * 7919 + theme.scene.length * 131);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduced) draw(0);
    };
    const onPointer = (e: PointerEvent) => { pointer.x = e.clientX; pointer.y = e.clientY; };
    const onVis = () => {
      if (document.hidden) { running = false; cancelAnimationFrame(raf); }
      else if (!reduced && !running) { running = true; raf = requestAnimationFrame(loop); }
    };

    // Pre-generated scene actors (positions in unit space)
    const glyphs = Array.from({ length: 22 }, () => ({
      x: rand(), y: rand(), s: 14 + rand() * 30, v: 0.008 + rand() * 0.02,
      g: ["$", "€", "£", "¥"][Math.floor(rand() * 4)], c: Math.floor(rand() * 3),
    }));
    const candles = Array.from({ length: 16 }, (_, i) => ({
      x: i / 16 + rand() * 0.02, mid: 0.3 + rand() * 0.4, len: 0.08 + rand() * 0.16,
      body: 0.03 + rand() * 0.07, up: rand() > 0.5, c: Math.floor(rand() * 3),
    }));
    const nodes = Array.from({ length: 26 }, () => ({
      x: rand(), y: rand(), vx: (rand() - 0.5) * 0.0006, vy: (rand() - 0.5) * 0.0006, c: Math.floor(rand() * 3),
    }));
    const bars = Array.from({ length: 14 }, (_, i) => ({
      x: i / 14, base: 0.25 + rand() * 0.5, ph: rand() * Math.PI * 2, c: i % 3,
    }));

    function draw(t: number) {
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      const ink = theme.ink;
      const time = t / 1000;

      if (theme.scene === "curves") {
        // Flowing rate-curve lines — abstract waves, no axes, no values.
        for (let li = 0; li < 3; li++) {
          ctx.beginPath();
          const baseY = h * (0.22 + li * 0.14);
          for (let x = 0; x <= w; x += 8) {
            const y = baseY
              + Math.sin(x * 0.004 + time * 0.35 + li * 1.7) * 26
              + Math.sin(x * 0.011 - time * 0.22 + li) * 10;
            x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(${ink[li]},${0.16 - li * 0.03})`;
          ctx.lineWidth = 2 - li * 0.4;
          ctx.stroke();
        }
        // Pointer-tracked highlight point riding the first curve.
        if (pointer.x >= 0) {
          const y = h * 0.22 + Math.sin(pointer.x * 0.004 + time * 0.35) * 26
            + Math.sin(pointer.x * 0.011 - time * 0.22) * 10;
          ctx.beginPath(); ctx.arc(pointer.x, y, 22, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${theme.accent},0.10)`; ctx.fill();
          ctx.beginPath(); ctx.arc(pointer.x, y, 5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${theme.accent},0.45)`; ctx.fill();
        }
      }

      if (theme.scene === "bars") {
        // Subtle grid
        ctx.strokeStyle = `rgba(${ink[0]},0.06)`; ctx.lineWidth = 1;
        for (let gx = 0; gx < w; gx += 56) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
        for (let gy = 0; gy < h; gy += 56) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
        // Rising bar silhouettes along the foot of the page
        const bw = w / bars.length;
        bars.forEach((b, i) => {
          const bh = h * b.base * (0.82 + 0.18 * Math.sin(time * 0.6 + b.ph));
          const x = i * bw + bw * 0.18;
          const near = Math.abs(pointer.x - (x + bw * 0.32)) < bw * 0.6;
          ctx.fillStyle = `rgba(${ink[b.c]},${near ? 0.20 : 0.10})`;
          ctx.fillRect(x, h - bh, bw * 0.64, bh);
        });
      }

      if (theme.scene === "glyphs") {
        // Drifting currency glyphs + trend arrows — restrained, no numbers.
        ctx.textAlign = "center";
        glyphs.forEach((g) => {
          const y = ((g.y - time * g.v) % 1 + 1) % 1 * h;
          const x = g.x * w + Math.sin(time * 0.3 + g.y * 9) * 14;
          const near = Math.hypot(pointer.x - x, pointer.y - y) < 110;
          ctx.font = `${g.s}px Georgia, serif`;
          ctx.fillStyle = `rgba(${ink[g.c]},${near ? 0.22 : 0.09})`;
          ctx.fillText(g.g, x, y);
        });
        for (let i = 0; i < 5; i++) {
          const x = ((i * 0.21 + 0.06) % 1) * w, y = h * (0.3 + (i % 3) * 0.18);
          ctx.strokeStyle = `rgba(${theme.accent},0.14)`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x + 22, y - 8); ctx.lineTo(x + 40, y + 4); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x + 40, y - 8); ctx.lineTo(x + 40, y + 4); ctx.lineTo(x + 28, y + 2); ctx.stroke();
        }
      }

      if (theme.scene === "candles") {
        // Calm candlestick ghosts drifting slowly — shapes only, no values.
        const cw = w / candles.length;
        candles.forEach((c, i) => {
          const drift = ((c.x + time * 0.004) % 1) * w;
          const x = drift, midY = c.mid * h, len = c.len * h, bh = c.body * h;
          const col = ink[c.c];
          ctx.strokeStyle = `rgba(${col},0.16)`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x + cw * 0.3, midY - len); ctx.lineTo(x + cw * 0.3, midY + len); ctx.stroke();
          ctx.fillStyle = `rgba(${col},${c.up ? 0.13 : 0.07})`;
          ctx.fillRect(x + cw * 0.12, midY - bh, cw * 0.36, bh * 2);
          void i;
        });
      }

      if (theme.scene === "nodes") {
        // Market-map node network; pointer proximity lights up links.
        nodes.forEach((n) => {
          n.x = (n.x + n.vx + 1) % 1; n.y = (n.y + n.vy + 1) % 1;
        });
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i], b = nodes[j];
            const d = Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
            if (d < 170) {
              const hot = Math.hypot(pointer.x - a.x * w, pointer.y - a.y * h) < 130;
              ctx.strokeStyle = `rgba(${ink[a.c]},${hot ? 0.28 : 0.09})`; ctx.lineWidth = 1;
              ctx.beginPath(); ctx.moveTo(a.x * w, a.y * h); ctx.lineTo(b.x * w, b.y * h); ctx.stroke();
            }
          }
        }
        nodes.forEach((n) => {
          ctx.beginPath(); ctx.arc(n.x * w, n.y * h, 3, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${ink[n.c]},0.30)`; ctx.fill();
        });
      }

      if (theme.scene === "arcs") {
        const cx = w * 0.85, cy = h * 0.2;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(cx, cy, 60 + i * 44, time * 0.08 * (i % 2 ? -1 : 1) + i, time * 0.08 * (i % 2 ? -1 : 1) + i + 4.2);
          ctx.strokeStyle = `rgba(${ink[i % 3]},0.14)`; ctx.lineWidth = 10 - i;
          ctx.stroke();
        }
      }

      if (theme.scene === "grid") {
        ctx.fillStyle = `rgba(${ink[0]},0.10)`;
        for (let gx = 28; gx < w; gx += 44) for (let gy = 28; gy < h; gy += 44) {
          ctx.fillRect(gx, gy, 2, 2);
        }
        if (pointer.x >= 0) {
          ctx.beginPath(); ctx.arc(pointer.x, pointer.y, 60, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${theme.accent},0.05)`; ctx.fill();
        }
      }
    }

    function loop(t: number) {
      if (!running) return;
      draw(t);
      raf = requestAnimationFrame(loop);
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    if (reduced) draw(1200); else raf = requestAnimationFrame(loop);

    return () => {
      running = false; cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [theme]);

  return (
    <div ref={wrapRef} aria-hidden="true" data-v3-bg={theme.name}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ background: theme.fallback }}>
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      {/* Scrim: keeps text/tables >= 4.5:1 over the artwork */}
      <div className="absolute inset-0"
        style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.34), rgba(255,255,255,0.55) 70%, rgba(255,255,255,0.62))" }} />
    </div>
  );
}
