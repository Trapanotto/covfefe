const COLORS = {
  bg: "#101519",
  muted: "#8b98a5",
  grid: "#1e2730",
  border: "#2c3742",
  pressure: "#39c08e",
  pressureFill: "rgba(57, 192, 142, 0.12)",
  flow: "#e08b47",
  opv: "#e05a47",
  preinfusion: "rgba(217, 123, 56, 0.12)",
  preLabel: "#e2a26c",
};

function niceStep(range, targetTicks = 5) {
  const rough = Math.max(range / targetTicks, 0.01);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / magnitude;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * magnitude;
}

function formatTick(value, step) {
  const decimals = step < 1 ? Math.min(2, Math.ceil(-Math.log10(step))) : 0;
  return value.toFixed(decimals).replace(".", ",");
}

export function initPlot(canvas) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new TypeError("initPlot erwartet ein Canvas-Element.");
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D ist nicht verfügbar.");

  let points = [];
  let lastElapsed = -Infinity;
  let width = 0;
  let height = 0;
  let dpr = 1;

  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Live-Diagramm: Druck in bar und Durchfluss in Milliliter pro Sekunde über der Zeit in Sekunden.");

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, width, height);

    const compact = width < 460;
    const margin = { top: 12, right: compact ? 42 : 52, bottom: 30, left: compact ? 40 : 48 };
    const plotW = Math.max(1, width - margin.left - margin.right);
    const plotH = Math.max(1, height - margin.top - margin.bottom);
    const xMax = Math.max(10, Math.ceil((points.at(-1)?.elapsed ?? 0) / 10) * 10);
    const pMax = Math.max(10, Math.ceil(Math.max(0, ...points.map((p) => p.pressure)) / 2) * 2);
    const fMax = Math.max(5, Math.ceil(Math.max(0, ...points.map((p) => p.flow)) / 2) * 2);
    const xStep = niceStep(xMax, compact ? 4 : 6);
    const pStep = niceStep(pMax, 4);
    const x = (v) => margin.left + (v / xMax) * plotW;
    const yp = (v) => margin.top + plotH - (v / pMax) * plotH;
    const yf = (v) => margin.top + plotH - (v / fMax) * plotH;

    ctx.font = `${compact ? 10 : 10.5}px ui-monospace, monospace`;
    ctx.lineWidth = 1;
    ctx.strokeStyle = COLORS.grid;
    ctx.fillStyle = COLORS.muted;
    ctx.textBaseline = "middle";

    // Waagrechtes Gitter & Skalen (links bar, rechts ml/s)
    const gridCount = Math.ceil(pMax / pStep);
    for (let i = 0; i <= gridCount; i++) {
      const value = Math.min(i * pStep, pMax);
      const py = yp(value);
      ctx.beginPath();
      ctx.moveTo(margin.left, py);
      ctx.lineTo(margin.left + plotW, py);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(formatTick(value, pStep), margin.left - 6, py);
      const flowValue = (value / pMax) * fMax;
      ctx.textAlign = "left";
      ctx.fillText(Number(flowValue.toFixed(1)).toLocaleString("de-CH"), margin.left + plotW + 6, py);
    }

    // Zeitgitter
    for (let value = 0; value <= xMax + xStep * 0.001; value += xStep) {
      const px = x(value);
      ctx.beginPath();
      ctx.moveTo(px, margin.top);
      ctx.lineTo(px, margin.top + plotH);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(`${formatTick(value, xStep)}s`, px, margin.top + plotH + 6);
      ctx.textBaseline = "middle";
    }

    ctx.strokeStyle = COLORS.border;
    ctx.strokeRect(margin.left, margin.top, plotW, plotH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(margin.left, margin.top, plotW, plotH);
    ctx.clip();

    // Vorbrüh-Phase dezent schattieren
    const prePoints = points.filter((p) => p.phase === "Vorbrühen");
    if (prePoints.length >= 2) {
      const px0 = x(prePoints[0].elapsed);
      const px1 = x(prePoints[prePoints.length - 1].elapsed);
      ctx.fillStyle = COLORS.preinfusion;
      ctx.fillRect(px0, margin.top, Math.max(1, px1 - px0), plotH);
      if (px1 - px0 > 34) {
        ctx.fillStyle = COLORS.preLabel;
        ctx.font = `600 9.5px ui-monospace, monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("VORBRÜHEN", px0 + 4, margin.top + 4);
      }
    }

    // Gestrichelte OPV-Grenze bei 9,0 bar
    if (pMax >= 9) {
      const yOpv = yp(9);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = COLORS.opv;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(margin.left, yOpv);
      ctx.lineTo(margin.left + plotW, yOpv);
      ctx.stroke();
      ctx.restore();
    }

    drawSeries(points, "pressure", x, yp, COLORS.pressure, COLORS.pressureFill, margin.top + plotH);
    drawSeries(points, "flow", x, yf, COLORS.flow, null, margin.top + plotH);
    ctx.restore();
  }

  function drawSeries(data, key, x, y, color, fillColor, baselineY) {
    if (!data.length) return;
    if (fillColor && data.length > 1) {
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.moveTo(x(data[0].elapsed), baselineY);
      data.forEach((point) => ctx.lineTo(x(point.elapsed), y(point[key])));
      ctx.lineTo(x(data[data.length - 1].elapsed), baselineY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    data.forEach((point, index) => {
      const px = x(point.elapsed);
      const py = y(point[key]);
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    const latest = data[data.length - 1];
    ctx.beginPath();
    ctx.arc(x(latest.elapsed), y(latest[key]), 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function update(state) {
    if (!state || !Number.isFinite(state.elapsed) || !Number.isFinite(state.pressure) || !Number.isFinite(state.flow)) return;
    const elapsed = Math.max(0, state.elapsed);
    const sample = {
      elapsed,
      pressure: Math.max(0, state.pressure),
      flow: Math.max(0, state.flow),
      phase: state.phase || "",
    };

    if (elapsed < lastElapsed) {
      points = [sample];
    } else if (elapsed === lastElapsed && points.length) {
      points[points.length - 1] = sample;
    } else {
      points.push(sample);
    }
    lastElapsed = elapsed;
    draw();
  }

  function reset() {
    points = [];
    lastElapsed = -Infinity;
    draw();
  }

  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  if (!observer) window.addEventListener("resize", resize);
  resize();

  return { update, reset };
}
