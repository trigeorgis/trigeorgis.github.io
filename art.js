(function () {
  function getPalette() {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    return dark
      ? {
          bg: "#13110f",
          ink: "rgba(237, 232, 220, 0.85)",
          inkMid: "rgba(237, 232, 220, 0.32)",
          inkFaint: "rgba(237, 232, 220, 0.12)",
          accent: "#ff5a36",
          accentSoft: "rgba(255, 90, 54, 0.35)",
          cobalt: "#6c8eff",
          cobaltSoft: "rgba(108, 142, 255, 0.32)",
        }
      : {
          bg: "#f8f5ee",
          ink: "rgba(20, 18, 16, 0.88)",
          inkMid: "rgba(20, 18, 16, 0.28)",
          inkFaint: "rgba(20, 18, 16, 0.1)",
          accent: "#d9381e",
          accentSoft: "rgba(217, 56, 30, 0.32)",
          cobalt: "#1e4dd9",
          cobaltSoft: "rgba(30, 77, 217, 0.28)",
        };
  }

  function setupCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  // =========================================================
  // HERO GENERATIVE CANVAS
  // =========================================================
  const heroCanvas = document.getElementById("heroCanvas");
  const hudReadout = document.getElementById("hudReadout");

  if (heroCanvas) {
    let mode = "contour";
    let t = 0;
    const pointer = { x: 0.5, y: 0.5, active: false };
    const particles = [];

    // Smooth non-convex landscape f(x, y) on [-1, 1] x [-1, 1]
    function landscape(x, y, time) {
      const s = time * 0.22;
      const g1 = -1.15 * Math.exp(-((x + 0.42) ** 2 + (y + 0.12) ** 2) * 5.2);
      const g2 = -0.95 * Math.exp(-((x - 0.38) ** 2 + (y - 0.18) ** 2) * 4.5);
      const g3 = 0.72 * Math.exp(-((x - 0.02) ** 2 + (y + 0.35) ** 2) * 5.8);
      const wave =
        0.16 * Math.sin(x * 4.2 + s) * Math.cos(y * 3.6 - s * 0.7) +
        0.09 * Math.cos((x - y) * 5.0 + s * 0.5);
      return g1 + g2 + g3 + wave + 0.22 * (x * x + y * y);
    }

    function gradLandscape(x, y, time) {
      const eps = 0.004;
      const dx = (landscape(x + eps, y, time) - landscape(x - eps, y, time)) / (2 * eps);
      const dy = (landscape(x, y + eps, time) - landscape(x, y - eps, time)) / (2 * eps);
      return { dx, dy };
    }

    function spawnParticle(nx, ny) {
      particles.push({
        x: nx,
        y: ny,
        vx: 0,
        vy: 0,
        trail: [{ x: nx, y: ny }],
        life: 0,
        maxLife: 240,
      });
      if (particles.length > 14) particles.shift();
    }

    // Seed initial trajectories
    [
      [-0.78, -0.45],
      [0.72, 0.48],
      [-0.12, 0.58],
      [0.18, -0.62],
      [-0.55, 0.44],
    ].forEach(([x, y]) => spawnParticle(x, y));

    document.querySelectorAll(".hud-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".hud-btn").forEach((b) => {
          b.classList.remove("is-active");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("is-active");
        btn.setAttribute("aria-selected", "true");
        mode = btn.dataset.mode;
      });
    });

    heroCanvas.addEventListener("pointermove", (e) => {
      const rect = heroCanvas.getBoundingClientRect();
      pointer.x = (e.clientX - rect.left) / rect.width;
      pointer.y = (e.clientY - rect.top) / rect.height;
      pointer.active = true;
      const nx = pointer.x * 2 - 1;
      const ny = pointer.y * 2 - 1;
      const val = landscape(nx, ny, t);
      if (hudReadout) {
        hudReadout.textContent = `x: ${nx.toFixed(2)} · y: ${ny.toFixed(2)} · f(x,y): ${val.toFixed(3)}`;
      }
    });

    heroCanvas.addEventListener("pointerleave", () => {
      pointer.active = false;
    });

    heroCanvas.addEventListener("click", (e) => {
      const rect = heroCanvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      spawnParticle(nx, ny);
      // Drop a small cluster of 3 nearby points
      spawnParticle(nx + (Math.random() - 0.5) * 0.12, ny + (Math.random() - 0.5) * 0.12);
    });

    function drawContourMode(ctx, w, h, pal) {
      // Coordinate grid lines
      ctx.strokeStyle = pal.inkFaint;
      ctx.lineWidth = 1;
      const stepX = w / 12;
      const stepY = h / 6;
      for (let i = 1; i < 12; i++) {
        ctx.beginPath();
        ctx.moveTo(i * stepX, 0);
        ctx.lineTo(i * stepX, h);
        ctx.stroke();
      }
      for (let j = 1; j < 6; j++) {
        ctx.beginPath();
        ctx.moveTo(0, j * stepY);
        ctx.lineTo(w, j * stepY);
        ctx.stroke();
      }

      // Sample scalar field on coarse grid & draw marching-squares contours
      const cols = 64;
      const rows = 34;
      const grid = new Float32Array((cols + 1) * (rows + 1));
      for (let r = 0; r <= rows; r++) {
        const ny = (r / rows) * 2 - 1;
        for (let c = 0; c <= cols; c++) {
          const nx = (c / cols) * 2 - 1;
          grid[r * (cols + 1) + c] = landscape(nx, ny, t);
        }
      }

      const levels = [-0.85, -0.65, -0.45, -0.28, -0.12, 0.02, 0.16, 0.3, 0.45, 0.62];
      const cellW = w / cols;
      const cellH = h / rows;

      levels.forEach((lv, li) => {
        ctx.beginPath();
        ctx.strokeStyle = li % 4 === 0 ? pal.cobaltSoft : pal.inkMid;
        ctx.lineWidth = li % 4 === 0 ? 1.2 : 0.9;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const v0 = grid[r * (cols + 1) + c];
            const v1 = grid[r * (cols + 1) + c + 1];
            const v2 = grid[(r + 1) * (cols + 1) + c + 1];
            const v3 = grid[(r + 1) * (cols + 1) + c];

            const pts = [];
            if ((v0 < lv) !== (v1 < lv)) {
              const a = (lv - v0) / (v1 - v0);
              pts.push([(c + a) * cellW, r * cellH]);
            }
            if ((v1 < lv) !== (v2 < lv)) {
              const a = (lv - v1) / (v2 - v1);
              pts.push([(c + 1) * cellW, (r + a) * cellH]);
            }
            if ((v2 < lv) !== (v3 < lv)) {
              const a = (lv - v3) / (v2 - v3);
              pts.push([(c + a) * cellW, (r + 1) * cellH]);
            }
            if ((v3 < lv) !== (v0 < lv)) {
              const a = (lv - v0) / (v3 - v0);
              pts.push([c * cellW, (r + a) * cellH]);
            }
            if (pts.length >= 2) {
              ctx.moveTo(pts[0][0], pts[0][1]);
              ctx.lineTo(pts[1][0], pts[1][1]);
            }
          }
        }
        ctx.stroke();
      });

      // Update & draw gradient descent particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const g = gradLandscape(p.x, p.y, t);
        p.vx = p.vx * 0.84 - g.dx * 0.0075;
        p.vy = p.vy * 0.84 - g.dy * 0.0075;
        p.x += p.vx;
        p.y += p.vy;
        p.life++;

        if (p.life % 2 === 0) {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 75) p.trail.shift();
        }

        // Draw trajectory
        if (p.trail.length > 1) {
          ctx.beginPath();
          p.trail.forEach((pt, idx) => {
            const px = ((pt.x + 1) / 2) * w;
            const py = ((pt.y + 1) / 2) * h;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // Draw head
        const hx = ((p.x + 1) / 2) * w;
        const hy = ((p.y + 1) / 2) * h;
        ctx.beginPath();
        ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = pal.accent;
        ctx.fill();

        // Respawn gently when settled
        if (p.life > p.maxLife && particles.length <= 7) {
          p.x = (Math.random() - 0.5) * 1.75;
          p.y = (Math.random() - 0.5) * 1.5;
          p.vx = 0;
          p.vy = 0;
          p.trail = [{ x: p.x, y: p.y }];
          p.life = 0;
        }
      }

      // Draw local minima crosshairs
      [
        [-0.42, -0.12, "min₁"],
        [0.38, 0.18, "min₂"],
      ].forEach(([mx, my, label]) => {
        const px = ((mx + 1) / 2) * w;
        const py = ((my + 1) / 2) * h;
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px - 7, py);
        ctx.lineTo(px + 7, py);
        ctx.moveTo(px, py - 7);
        ctx.lineTo(px, py + 7);
        ctx.stroke();
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = pal.inkMid;
        ctx.fillText(label, px + 9, py - 6);
      });
    }

    function drawManifoldMode(ctx, w, h, pal) {
      const cols = 38;
      const rows = 20;
      const tiltX = (pointer.active ? pointer.x - 0.5 : Math.sin(t * 0.25) * 0.25) * 0.7;
      const tiltY = (pointer.active ? pointer.y - 0.5 : 0.15) * 0.45;

      function project(u, v) {
        const x = u * 2.2;
        const y = v * 1.6;
        const z =
          0.34 * Math.sin(x * 2.1 + t * 0.9) * Math.cos(y * 2.3 - t * 0.6) +
          0.22 * Math.exp(-(x * x + y * y) * 1.2) * Math.cos(t * 0.7);
        const rx = x * Math.cos(tiltX) - y * Math.sin(tiltX);
        const ry = x * Math.sin(tiltX) + y * Math.cos(tiltX);
        const sx = w * 0.5 + rx * (w * 0.28);
        const sy = h * 0.52 + (ry * (0.48 + tiltY * 0.25) - z * 0.72) * (h * 0.48);
        return { sx, sy, z };
      }

      for (let r = 0; r <= rows; r++) {
        const v = (r / rows) * 2 - 1;
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
          const u = (c / cols) * 2 - 1;
          const p = project(u, v);
          if (c === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
        }
        ctx.strokeStyle = r === Math.floor(rows / 2) ? pal.accent : pal.inkMid;
        ctx.lineWidth = r === Math.floor(rows / 2) ? 1.8 : 0.9;
        ctx.stroke();
      }

      for (let c = 0; c <= cols; c += 2) {
        const u = (c / cols) * 2 - 1;
        ctx.beginPath();
        for (let r = 0; r <= rows; r++) {
          const v = (r / rows) * 2 - 1;
          const p = project(u, v);
          if (r === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
        }
        ctx.strokeStyle = c === Math.floor(cols / 2) ? pal.cobalt : pal.inkFaint;
        ctx.lineWidth = c === Math.floor(cols / 2) ? 1.5 : 0.8;
        ctx.stroke();
      }
    }

    function drawWarpingMode(ctx, w, h, pal) {
      const samples = 120;
      const topY = h * 0.34;
      const botY = h * 0.68;
      const amp = h * 0.14;
      const warpPhase = pointer.active ? (pointer.x - 0.5) * 1.4 : Math.sin(t * 0.5) * 0.45;

      const ptsA = [];
      const ptsB = [];

      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const x = u * w;
        const yA =
          topY +
          amp * (0.65 * Math.sin(u * Math.PI * 4 + t * 0.8) + 0.35 * Math.cos(u * Math.PI * 9 - t * 0.4));
        const uw = u + 0.08 * Math.sin(u * Math.PI * 2 + warpPhase);
        const yB =
          botY +
          amp * (0.65 * Math.sin(uw * Math.PI * 4 + t * 0.8) + 0.35 * Math.cos(uw * Math.PI * 9 - t * 0.4));
        ptsA.push({ x, y: yA, u });
        ptsB.push({ x, y: yB, uw });
      }

      // Alignment correspondence lines
      for (let i = 4; i < samples; i += 4) {
        const a = ptsA[i];
        const j = Math.max(0, Math.min(samples, Math.round(i + 8 * Math.sin((i / samples) * Math.PI * 2 + warpPhase))));
        const b = ptsB[j];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.bezierCurveTo(a.x, (a.y + b.y) * 0.5, b.x, (a.y + b.y) * 0.5, b.x, b.y);
        ctx.strokeStyle = i % 16 === 0 ? pal.accentSoft : pal.inkFaint;
        ctx.lineWidth = i % 16 === 0 ? 1.3 : 0.9;
        ctx.stroke();
      }

      // Draw sequence A
      ctx.beginPath();
      ptsA.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Draw sequence B
      ctx.beginPath();
      ptsB.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    function tickHero() {
      t += 0.016;
      const { ctx, w, h } = setupCanvas(heroCanvas);
      const pal = getPalette();

      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      if (mode === "contour") drawContourMode(ctx, w, h, pal);
      else if (mode === "manifold") drawManifoldMode(ctx, w, h, pal);
      else drawWarpingMode(ctx, w, h, pal);

      requestAnimationFrame(tickHero);
    }

    requestAnimationFrame(tickHero);
  }

  // =========================================================
  // PLATE I — MNEMONIC DESCENT (Landmark Convergence)
  // =========================================================
  const plateMdm = document.getElementById("plateMdm");
  if (plateMdm) {
    const count = 28;
    const targets = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      // Sculpted organic face-like / harmonic closed curve
      const r = 0.56 + 0.14 * Math.cos(2 * a) + 0.08 * Math.sin(3 * a);
      targets.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 1.1 });
    }

    let pts = [];
    function resetMdm() {
      pts = targets.map((tg) => {
        const px = tg.x + (Math.random() - 0.5) * 0.95;
        const py = tg.y + (Math.random() - 0.5) * 0.95;
        return { x: px, y: py, startX: px, startY: py, vx: 0, vy: 0 };
      });
    }
    resetMdm();
    plateMdm.addEventListener("click", resetMdm);
    plateMdm.addEventListener("pointerenter", resetMdm);

    function tickMdm() {
      const { ctx, w, h } = setupCanvas(plateMdm);
      const pal = getPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const sc = Math.min(w, h) * 0.38;

      // Target ghost contour
      ctx.beginPath();
      targets.forEach((tg, i) => {
        const x = cx + tg.x * sc;
        const y = cy + tg.y * sc;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = pal.inkFaint;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Update & draw current landmarks
      ctx.beginPath();
      pts.forEach((p, i) => {
        const tg = targets[i];
        p.vx = p.vx * 0.82 + (tg.x - p.x) * 0.045;
        p.vy = p.vy * 0.82 + (tg.y - p.y) * 0.045;
        p.x += p.vx;
        p.y += p.vy;

        const x = cx + p.x * sc;
        const y = cy + p.y * sc;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      pts.forEach((p) => {
        const sx = cx + p.startX * sc;
        const sy = cy + p.startY * sc;
        const x = cx + p.x * sc;
        const y = cy + p.y * sc;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(x, y);
        ctx.strokeStyle = pal.accentSoft;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = pal.accent;
        ctx.fill();
      });

      requestAnimationFrame(tickMdm);
    }
    requestAnimationFrame(tickMdm);
  }

  // =========================================================
  // PLATE II — SURFACE NORMALS (Interactive Light Vector)
  // =========================================================
  const plateNormals = document.getElementById("plateNormals");
  if (plateNormals) {
    const light = { x: 0.45, y: -0.35, active: false };
    let nt = 0;

    plateNormals.addEventListener("pointermove", (e) => {
      const rect = plateNormals.getBoundingClientRect();
      light.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      light.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      light.active = true;
    });
    plateNormals.addEventListener("pointerleave", () => {
      light.active = false;
    });

    function tickNormals() {
      nt += 0.02;
      const { ctx, w, h } = setupCanvas(plateNormals);
      const pal = getPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      const lx = light.active ? light.x : Math.cos(nt) * 0.72;
      const ly = light.active ? light.y : Math.sin(nt * 0.8) * 0.55;
      const lz = 0.75;
      const lLen = Math.hypot(lx, ly, lz);
      const Lx = lx / lLen, Ly = ly / lLen, Lz = lz / lLen;

      const cx = w * 0.5;
      const cy = h * 0.5;
      const rad = Math.min(w, h) * 0.34;
      const step = 13;

      for (let y = cy - rad; y <= cy + rad; y += step) {
        for (let x = cx - rad; x <= cx + rad; x += step) {
          const nx = (x - cx) / rad;
          const ny = (y - cy) / rad;
          const d2 = nx * nx + ny * ny;
          if (d2 > 0.98) continue;
          const nz = Math.sqrt(Math.max(0, 1 - d2));

          // Subtle sculpted perturbation
          const bump = 0.14 * Math.sin(nx * 5 + nt * 0.5) * Math.cos(ny * 5);
          const Nlen = Math.hypot(nx + bump, ny - bump, nz);
          const Nx = (nx + bump) / Nlen;
          const Ny = (ny - bump) / Nlen;
          const Nz = nz / Nlen;

          const ndotl = Math.max(0.08, Nx * Lx + Ny * Ly + Nz * Lz);

          // Normal-map inspired hue
          const r = Math.round((Nx * 0.5 + 0.5) * 225);
          const g = Math.round((-Ny * 0.5 + 0.5) * 195);
          const b = Math.round((Nz * 0.5 + 0.5) * 245);

          // Draw normal needle
          const len = 5 + ndotl * 6;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Nx * len, y + Ny * len);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.35 + ndotl * 0.65})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x, y, 1.4 + ndotl * 1.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.5 + ndotl * 0.5})`;
          ctx.fill();
        }
      }

      // Draw light indicator
      const px = cx + lx * rad * 1.15;
      const py = cy + ly * rad * 1.15;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();

      requestAnimationFrame(tickNormals);
    }
    requestAnimationFrame(tickNormals);
  }

  // =========================================================
  // PLATE III — DEEP SEMI-NMF (Factorisation Lattice)
  // =========================================================
  const plateNmf = document.getElementById("plateNmf");
  if (plateNmf) {
    let ft = 0;
    let focusCol = -1;

    plateNmf.addEventListener("pointermove", (e) => {
      const rect = plateNmf.getBoundingClientRect();
      const u = (e.clientX - rect.left) / rect.width;
      focusCol = Math.floor(u * 14);
    });
    plateNmf.addEventListener("pointerleave", () => {
      focusCol = -1;
    });

    function tickNmf() {
      ft += 0.025;
      const { ctx, w, h } = setupCanvas(plateNmf);
      const pal = getPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      const cols = 14;
      const rows = 9;
      const pad = 26;
      const cw = (w - pad * 2) / cols;
      const ch = (h - pad * 2) / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          // Rank-2 non-negative-ish outer product + harmonic basis
          const basis1 = 0.5 + 0.5 * Math.sin(c * 0.55 + ft) * Math.cos(r * 0.65 - ft * 0.5);
          const basis2 = 0.5 + 0.5 * Math.cos((c - r) * 0.45 + ft * 0.7);
          const val = Math.min(1, basis1 * 0.6 + basis2 * 0.4);
          const isFocus = c === focusCol;

          const x = pad + c * cw + 2;
          const y = pad + r * ch + 2;
          const bw = cw - 4;
          const bh = ch - 4;

          ctx.strokeStyle = isFocus ? pal.accent : pal.inkFaint;
          ctx.lineWidth = isFocus ? 1.3 : 1;
          ctx.strokeRect(x, y, bw, bh);

          const inner = val * 0.82;
          ctx.fillStyle = isFocus
            ? pal.accent
            : val > 0.72
            ? pal.accentSoft
            : val > 0.45
            ? pal.cobaltSoft
            : pal.inkFaint;
          ctx.fillRect(
            x + (bw * (1 - inner)) / 2,
            y + (bh * (1 - inner)) / 2,
            bw * inner,
            bh * inner
          );
        }
      }

      requestAnimationFrame(tickNmf);
    }
    requestAnimationFrame(tickNmf);
  }

  // =========================================================
  // PLATE IV — CANONICAL TIME WARPING
  // =========================================================
  const plateDctw = document.getElementById("plateDctw");
  if (plateDctw) {
    let wt = 0;
    let warpAmount = 0.55;

    plateDctw.addEventListener("pointermove", (e) => {
      const rect = plateDctw.getBoundingClientRect();
      warpAmount = 0.15 + ((e.clientX - rect.left) / rect.width) * 1.1;
    });

    function tickDctw() {
      wt += 0.022;
      const { ctx, w, h } = setupCanvas(plateDctw);
      const pal = getPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      const pad = 28;
      const n = 64;
      const y1 = h * 0.3;
      const y2 = h * 0.72;
      const amp = h * 0.12;

      const s1 = [];
      const s2 = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = pad + u * (w - pad * 2);
        const v1 = Math.sin(u * Math.PI * 3.5 + wt) * 0.7 + Math.sin(u * Math.PI * 7 - wt * 0.6) * 0.3;
        const uw = u + 0.12 * warpAmount * Math.sin(u * Math.PI * 2);
        const v2 = Math.sin(uw * Math.PI * 3.5 + wt) * 0.7 + Math.sin(uw * Math.PI * 7 - wt * 0.6) * 0.3;
        s1.push({ x, y: y1 + v1 * amp });
        s2.push({ x, y: y2 + v2 * amp });
      }

      for (let i = 0; i <= n; i += 4) {
        const u = i / n;
        const j = Math.max(0, Math.min(n, Math.round(i + 7 * warpAmount * Math.sin(u * Math.PI * 2))));
        ctx.beginPath();
        ctx.moveTo(s1[i].x, s1[i].y);
        ctx.lineTo(s2[j].x, s2[j].y);
        ctx.strokeStyle = i % 12 === 0 ? pal.accentSoft : pal.inkFaint;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.beginPath();
      s1.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      s2.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      requestAnimationFrame(tickDctw);
    }
    requestAnimationFrame(tickDctw);
  }
})();
