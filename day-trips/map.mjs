export function drawJourney(canvas, plan, stops, land) {
  const {width: cssWidth, height: cssHeight} = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx || cssWidth < 1 || cssHeight < 1) return;
  ctx.scale(dpr, dpr);
  const width = cssWidth, height = cssHeight;
  const legs = [...plan.outward, ...plan.local];
  const points = legs.flatMap(([start, end, , , , , via]) => [start, ...via, end].map(id => stops[id].point));
  const lons = points.map(p => p[0]), lats = points.map(p => p[1]);
  const cx = (Math.min(...lons) + Math.max(...lons)) / 2;
  const cy = (Math.min(...lats) + Math.max(...lats)) / 2;
  const aspect = Math.cos(cy * Math.PI / 180);
  const scale = Math.min((width - 74) / Math.max(0.20, (Math.max(...lons) - Math.min(...lons)) * aspect),
    (height - 72) / Math.max(0.16, Math.max(...lats) - Math.min(...lats)));
  const project = ([lon, lat]) => [width / 2 + (lon - cx) * aspect * scale, height / 2 - (lat - cy) * scale];
  function trace(ring) {
    for (const [i, point] of ring.entries()) {
      const [x, y] = project(point);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.fillStyle = "#cfdbdc";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#f1eee1";
  ctx.strokeStyle = "#a6b4ac";
  ctx.lineWidth = 1;
  for (const polygon of land) {
    ctx.beginPath();
    for (const ring of polygon) {
      trace(ring);
      ctx.closePath();
    }
    ctx.fill("evenodd");
    ctx.stroke();
  }
  const markers = [legs[0][0], ...legs.map(leg => leg[1])];
  const occupied = markers.map(id => project(stops[id].point));
  ctx.font = "11px system-ui";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#435653";
  for (const id of ["OXF", "RDG", "BSK", "WIN", "GLD", "SAL", "SOU", "BTN", "CBG", "COL", "NRW"]) {
    if (!stops[id]) continue;
    const [x, y] = project(stops[id].point);
    const text = stops[id].name;
    if (x < 13 || x + ctx.measureText(text).width > width - 16 || y < 14 || y > height - 14 ||
        occupied.some(([px, py]) => Math.abs(px - x) < 41 && Math.abs(py - y) < 18)) continue;
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(text, x + 6, y);
    occupied.push([x, y]);
  }
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const [start, end, , , mode, , via] of legs) {
    ctx.beginPath();
    ctx.setLineDash(mode === "rail" ? [] : [6, 5]);
    trace([start, ...via, end].map(id => stops[id].point));
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = mode === "rail" ? "#21595b" : "#9b472b";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const [i, id] of markers.entries()) {
    const [x, y] = project(stops[id].point);
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = "#173b3b";
    ctx.fill();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 11px system-ui";
    ctx.fillText(String(i + 1), x, y);
  }
  return markers.map(id => stops[id].name);
}
