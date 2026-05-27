const storageKey = "meridian-teaching-data-v3";

let data = loadData();
let selectedIds = new Set(["lung"]);
let editorId = data.meridians[0]?.id;
let showReference = false;
let animationStarted = false;
let currentView = "front";

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const meridianList = document.getElementById("meridianList");
const activeInfo = document.getElementById("activeInfo");
const zoomBadge = document.getElementById("zoomBadge");
const referenceImage = document.getElementById("referenceImage");
const toggleReference = document.getElementById("toggleReference");
const bodyImages = createBodyImages();
let routeImages = {};

const state = {
  zoom: 1,
  panX: 0,
  panY: 0,
  drag: false,
  lastX: 0,
  lastY: 0,
  pinchDistance: 0
};

const viewNames = {
  front: "正面",
  left: "左侧",
  right: "右侧",
  back: "后面"
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createBodyImages() {
  const map = {};
  ["front", "left", "right", "back"].forEach((view) => {
    const image = new Image();
    image.src = `assets/body-views/${view}.png`;
    map[view] = image;
  });
  return map;
}

function syncRouteImages() {
  data.meridians.forEach((meridian) => {
    if (!meridian.routeImage || routeImages[meridian.id]?.src.endsWith(meridian.routeImage)) return;
    const image = new Image();
    image.src = meridian.routeImage;
    routeImages[meridian.id] = image;
  });
}

function loadData() {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (isValidData(parsed)) return normalizeData(parsed);
      localStorage.removeItem(storageKey);
    }
  } catch (error) {
    console.warn("Unable to load stored data", error);
  }
  return clone(window.DEFAULT_MERIDIAN_DATA);
}

function normalizeData(value) {
  const defaults = new Map(window.DEFAULT_MERIDIAN_DATA.meridians.map((item) => [item.id, item]));
  value.meridians = value.meridians.map((meridian) => {
    const fallback = defaults.get(meridian.id);
    return fallback
      ? {
          ...meridian,
          routeImage: meridian.routeImage || fallback.routeImage,
          referenceImage: meridian.referenceImage || fallback.referenceImage,
          color: meridian.color || fallback.color,
          shortName: meridian.shortName || fallback.shortName,
          group: meridian.group || fallback.group,
          organPair: meridian.organPair || fallback.organPair,
          sameNameMeridian: meridian.sameNameMeridian || fallback.sameNameMeridian,
          symptoms: Array.isArray(meridian.symptoms) && meridian.symptoms.length ? meridian.symptoms : fallback.symptoms || []
        }
      : meridian;
  });
  return value;
}

function meridianByName(name) {
  return data.meridians.find((item) => item.name === name || item.shortName === name);
}

function sameNameButtonHtml(meridian) {
  const target = meridianByName(meridian.sameNameMeridian);
  if (!target) return "待补充";
  return `<button class="same-name-button" type="button" data-same-name="${escapeAttr(target.name)}" style="--same-color: ${target.color}">${escapeHtml(target.name)}</button>`;
}

function symptomsHtml(meridian) {
  const symptoms = Array.isArray(meridian.symptoms) ? meridian.symptoms.filter(Boolean) : [];
  if (!symptoms.length) return "";
  return `
    <ul class="info-tags">
      ${symptoms.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
    </ul>
  `;
}

function isValidData(value) {
  return Boolean(
    value &&
      Array.isArray(value.meridians) &&
      value.meridians.length &&
      value.meridians.every((meridian) => meridian.id && meridian.name && Array.isArray(meridian.points))
  );
}

function saveData() {
  localStorage.setItem(storageKey, JSON.stringify(data));
}

function render() {
  syncRouteImages();
  renderMeridianButtons();
  renderActiveInfo();
  renderEditorTabs();
  renderEditorForm();
  updateViewButtons();
  startAnimation();
}

function renderMeridianButtons() {
  meridianList.innerHTML = "";
  const groups = [
    ["lung", "large-intestine", "stomach", "spleen"],
    ["heart", "small-intestine", "bladder", "kidney"],
    ["pericardium", "triple-burner", "gallbladder", "liver"]
  ];
  groups.forEach((group) => {
    const row = document.createElement("div");
    row.className = "meridian-row";
    group.forEach((id) => {
      const meridian = data.meridians.find((item) => item.id === id);
      if (!meridian) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `meridian-button${selectedIds.has(meridian.id) ? " active" : ""}`;
    button.style.color = meridian.color;
    button.innerHTML = `
      <span class="mini-swatch"></span>
      <span class="meridian-name">${escapeHtml(meridian.shortName || meridian.name)}</span>
    `;
    button.addEventListener("click", () => {
      if (selectedIds.has(meridian.id)) selectedIds.delete(meridian.id);
      else selectedIds.add(meridian.id);
      if (!selectedIds.size) selectedIds.add(meridian.id);
      render();
    });
      row.appendChild(button);
    });
    meridianList.appendChild(row);
  });
}

function renderActiveInfo() {
  const active = data.meridians.filter((item) => selectedIds.has(item.id));
  activeInfo.innerHTML = active
    .map((meridian) => {
      return `
        <article class="info-item" style="color: ${meridian.color}">
          <h3>${escapeHtml(meridian.name)}</h3>
          <div class="info-line">
            <span class="info-label">巡行路线：</span>
            <span class="info-value">${escapeHtml(meridian.direction)}</span>
          </div>
          <div class="info-line info-line-stack">
            <span class="info-label">常见问题：</span>
            ${symptomsHtml(meridian) || '<span class="info-value">待补充</span>'}
          </div>
          <div class="info-line">
            <span class="info-label">同名经：</span>
            ${meridian.sameNameMeridian ? sameNameButtonHtml(meridian) : '<span class="info-value">待补充</span>'}
          </div>
        </article>
      `;
    })
    .join("");
  activeInfo.querySelectorAll(".same-name-button").forEach((button) => {
    button.addEventListener("click", () => {
      const target = meridianByName(button.dataset.sameName);
      if (!target) return;
      selectedIds.add(target.id);
      state.panX = 0;
      state.panY = 0;
      state.zoom = 1;
      render();
    });
  });

  const first = active[0];
  referenceImage.src = first?.referenceImage || "";
  referenceImage.style.display = showReference && first?.referenceImage ? "block" : "none";
  toggleReference.textContent = showReference ? "隐藏" : "显示";
}

function setupCanvasSize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawScene() {
  setupCanvasSize();
  const rect = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);
  drawBackdrop(rect);
  const active = data.meridians.filter((item) => selectedIds.has(item.id));
  drawRouteImages(active);
  zoomBadge.textContent = `缩放 ${Math.round(state.zoom * 100)}%`;
  requestAnimationFrame(drawScene);
}

function startAnimation() {
  if (animationStarted) return;
  animationStarted = true;
  requestAnimationFrame(drawScene);
}

function sceneScale() {
  const rect = canvas.getBoundingClientRect();
  return Math.min(rect.width, rect.height) * 0.35 * state.zoom;
}

function toScreen(x, y) {
  const rect = canvas.getBoundingClientRect();
  const scale = sceneScale();
  return {
    x: rect.width / 2 + state.panX + x * scale,
    y: rect.height / 2 + state.panY - y * scale,
    scale
  };
}

function pointToPlane(point) {
  const [x, y, z] = point.position || [0, 0, 0];
  if (currentView === "front") return { x, y };
  if (currentView === "back") return { x: -x, y };
  if (currentView === "left") return { x: z * 1.05, y };
  return { x: -z * 1.05, y };
}

function drawBackdrop(rect) {
  ctx.save();
  const gradient = ctx.createRadialGradient(rect.width / 2, rect.height * 0.42, 40, rect.width / 2, rect.height / 2, rect.width * 0.72);
  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.64, "rgba(247, 250, 252, 1)");
  gradient.addColorStop(1, "rgba(236, 242, 246, 1)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, rect.width, rect.height);
  ctx.strokeStyle = "rgba(80, 105, 120, 0.055)";
  ctx.lineWidth = 1;
  for (let x = 0; x < rect.width; x += 56) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, rect.height);
    ctx.stroke();
  }
  for (let y = 0; y < rect.height; y += 56) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(rect.width, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBodyView() {
  drawPDFBodyView();
}

function drawRouteImages(active) {
  const withImages = active.filter((item) => item.routeImage);
  if (!withImages.length) {
    drawLoadingText("请选择经络");
    return;
  }
  if (withImages.length === 1) {
    const image = routeImages[withImages[0].id];
    drawSingleRouteImage(image, withImages[0].shortName || withImages[0].name);
    return;
  }
  drawRouteGrid(withImages);
}

function drawSingleRouteImage(image, label) {
  const rect = canvas.getBoundingClientRect();
  if (!image?.complete || !image.naturalWidth) {
    drawLoadingText(label);
    return;
  }
  const topOffset = 28;
  const maxWidth = rect.width * 0.86 * state.zoom;
  const maxHeight = rect.height * 0.88 * state.zoom;
  const ratio = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const width = image.naturalWidth * ratio;
  const height = image.naturalHeight * ratio;
  const x = rect.width / 2 - width / 2 + state.panX;
  const y = topOffset + state.panY;
  ctx.save();
  ctx.shadowColor = "rgba(68, 42, 20, 0.18)";
  ctx.shadowBlur = 24;
  ctx.drawImage(image, x, y, width, height);
  ctx.restore();
}

function drawRouteGrid(items) {
  const rect = canvas.getBoundingClientRect();
  const columns = items.length <= 2 ? items.length : 2;
  const rows = Math.ceil(items.length / columns);
  const gap = 32;
  const loaded = items.map((item) => ({ item, image: routeImages[item.id] })).filter(({ image }) => image?.complete && image.naturalWidth);
  if (loaded.length !== items.length) {
    drawLoadingText("素材");
    return;
  }

  const maxItemWidth = Math.min(300, (rect.width - gap * (columns - 1) - 40) / columns);
  const maxItemHeight = Math.min(410, (rect.height - gap * (rows - 1) - 40) / rows);
  const sizes = loaded.map(({ image }) => {
    const ratio = Math.min(maxItemWidth / image.naturalWidth, maxItemHeight / image.naturalHeight);
    return {
      width: image.naturalWidth * ratio,
      height: image.naturalHeight * ratio
    };
  });
  const colWidths = Array.from({ length: columns }, (_, col) =>
    Math.max(...sizes.filter((_, index) => index % columns === col).map((size) => size.width))
  );
  const rowHeights = Array.from({ length: rows }, (_, row) =>
    Math.max(...sizes.filter((_, index) => Math.floor(index / columns) === row).map((size) => size.height))
  );
  const gridWidth = colWidths.reduce((sum, value) => sum + value, 0) + gap * (columns - 1);
  const originX = -gridWidth / 2;
  const originY = 0;
  const topOffset = 28;

  ctx.save();
  ctx.translate(rect.width / 2 + state.panX, topOffset + state.panY);
  ctx.scale(state.zoom, state.zoom);
  loaded.forEach(({ image }, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = originX + colWidths.slice(0, col).reduce((sum, value) => sum + value, 0) + gap * col;
    const y = originY + rowHeights.slice(0, row).reduce((sum, value) => sum + value, 0) + gap * row;
    const size = sizes[index];
    const drawX = x + (colWidths[col] - size.width) / 2;
    const drawY = y + (rowHeights[row] - size.height) / 2;
    drawRouteImageRaw(image, drawX, drawY, size.width, size.height);
  });
  ctx.restore();
}

function drawRouteImageInCell(image, x, y, width, height) {
  ctx.save();
  ctx.shadowColor = "rgba(68, 42, 20, 0.16)";
  ctx.shadowBlur = 18;
  if (image?.complete && image.naturalWidth) {
    const ratio = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * ratio;
    const drawHeight = image.naturalHeight * ratio;
    ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
  }
  ctx.restore();
}

function drawRouteImageRaw(image, x, y, width, height) {
  ctx.save();
  ctx.shadowColor = "rgba(68, 42, 20, 0.16)";
  ctx.shadowBlur = 18;
  ctx.drawImage(image, x, y, width, height);
  ctx.restore();
}

function drawLoadingText(label) {
  const rect = canvas.getBoundingClientRect();
  ctx.save();
  ctx.fillStyle = "#2b2521";
  ctx.font = "700 22px PingFang SC, Microsoft YaHei, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${label} 素材加载中`, rect.width / 2, rect.height / 2);
  ctx.restore();
}

function drawPDFBodyView() {
  const image = bodyImages[currentView];
  if (!image?.complete || !image.naturalWidth) {
    drawFrontBody(currentView === "back");
    return;
  }
  const center = toScreen(0, 0);
  const targetHeight = sceneScale() * 3.25;
  const targetWidth = targetHeight * (image.naturalWidth / image.naturalHeight);
  ctx.save();
  ctx.shadowColor = "rgba(33, 24, 18, 0.2)";
  ctx.shadowBlur = 26;
  ctx.drawImage(image, center.x - targetWidth / 2, center.y - targetHeight / 2, targetWidth, targetHeight);
  ctx.restore();
}

function drawFrontBody(isBack) {
  const fill = "rgba(72, 211, 250, 0.14)";
  const stroke = "rgba(111, 232, 255, 0.88)";
  drawShape(
    [
      [-0.2, 1.0], [-0.48, 0.84], [-0.58, 0.34], [-0.5, -0.24], [-0.34, -0.56],
      [-0.26, -1.58], [-0.05, -1.62], [0, -0.56], [0.05, -1.62], [0.26, -1.58],
      [0.34, -0.56], [0.5, -0.24], [0.58, 0.34], [0.48, 0.84], [0.2, 1.0]
    ],
    fill,
    stroke
  );
  drawLimb([[-0.52, 0.76], [-0.78, 0.22], [-1.02, -0.44], [-1.18, -0.9]], 0.12, fill, stroke);
  drawLimb([[0.52, 0.76], [0.78, 0.22], [1.02, -0.44], [1.18, -0.9]], 0.12, fill, stroke);
  drawHand2D(-1.2, -0.98, -1, fill, stroke);
  drawHand2D(1.2, -0.98, 1, fill, stroke);
  drawHead(0, 1.34, false);
  drawNeck();
  if (isBack) drawBackAnatomy();
  else drawFrontAnatomy();
}

function drawSideBody(side) {
  const fill = "rgba(72, 211, 250, 0.14)";
  const stroke = "rgba(111, 232, 255, 0.88)";
  drawShape(
    [
      [0.04, 1.02], [-0.12, 0.86], [-0.16, 0.2], [-0.12, -0.36], [-0.05, -0.62],
      [-0.08, -1.56], [0.12, -1.6], [0.18, -0.62], [0.33, -0.18], [0.28, 0.5], [0.18, 0.88]
    ].map(([x, y]) => [x * side, y]),
    fill,
    stroke
  );
  drawLimb([[0.1 * side, 0.72], [0.34 * side, 0.18], [0.42 * side, -0.48], [0.3 * side, -0.92]], 0.11, fill, stroke);
  drawHand2D(0.28 * side, -1.0, side, fill, stroke);
  drawHead(0.05 * side, 1.34, true);
  drawNeck(side);
  drawGuide([[-0.02 * side, 0.92], [-0.06 * side, 0.35], [-0.02 * side, -0.45]], "rgba(130, 239, 255, 0.48)", 2);
  drawGuide([[0.14 * side, 0.72], [0.24 * side, 0.32], [0.18 * side, -0.2]], "rgba(130, 239, 255, 0.24)", 1);
  drawGuide([[0.08 * side, -0.62], [0.06 * side, -1.45]], "rgba(130, 239, 255, 0.36)", 1.4);
}

function drawFrontAnatomy() {
  drawGuide([[0, 1.02], [0, 0.55], [0, -0.42]], "rgba(130, 239, 255, 0.5)", 2);
  drawGuide([[-0.38, 0.72], [-0.12, 0.82], [0.12, 0.82], [0.38, 0.72]], "rgba(130, 239, 255, 0.44)", 1.8);
  for (let y = 0.52; y > -0.24; y -= 0.13) {
    drawGuide([[-0.26, y], [0, y + 0.03], [0.26, y]], "rgba(130, 239, 255, 0.22)", 1);
  }
  drawEllipse2D(-0.18, 0.48, 0.16, 0.2, "rgba(230, 72, 94, 0.08)", "rgba(230, 72, 94, 0.16)");
  drawEllipse2D(0.18, 0.48, 0.16, 0.2, "rgba(230, 72, 94, 0.08)", "rgba(230, 72, 94, 0.16)");
  drawEllipse2D(0.08, 0.08, 0.2, 0.12, "rgba(237, 146, 57, 0.08)", "rgba(237, 146, 57, 0.16)");
}

function drawBackAnatomy() {
  drawGuide([[0, 1.04], [0, 0.48], [0, -0.52]], "rgba(130, 239, 255, 0.58)", 2.4);
  for (let y = 0.72; y > -0.18; y -= 0.11) {
    drawGuide([[-0.2, y], [0, y + 0.02], [0.2, y]], "rgba(130, 239, 255, 0.22)", 1);
  }
  drawGuide([[-0.42, 0.66], [-0.22, 0.36], [-0.22, -0.12]], "rgba(130, 239, 255, 0.24)", 1);
  drawGuide([[0.42, 0.66], [0.22, 0.36], [0.22, -0.12]], "rgba(130, 239, 255, 0.24)", 1);
}

function drawShape(points, fill, stroke) {
  ctx.save();
  ctx.shadowColor = "rgba(82, 226, 255, 0.45)";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  points.map(([x, y]) => toScreen(x, y)).forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawLimb(points, width, fill, stroke) {
  const projected = points.map(([x, y]) => toScreen(x, y));
  const left = [];
  const right = [];
  projected.forEach((point, index) => {
    const prev = projected[Math.max(0, index - 1)];
    const next = projected[Math.min(projected.length - 1, index + 1)];
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x) + Math.PI / 2;
    const w = width * point.scale;
    left.push({ x: point.x + Math.cos(angle) * w, y: point.y + Math.sin(angle) * w });
    right.push({ x: point.x - Math.cos(angle) * w, y: point.y - Math.sin(angle) * w });
  });
  ctx.save();
  ctx.shadowColor = "rgba(82, 226, 255, 0.42)";
  ctx.shadowBlur = 16;
  ctx.beginPath();
  left.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  right.reverse().forEach((point) => ctx.lineTo(point.x, point.y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.7;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawHead(x, y, sideView) {
  const point = toScreen(x, y);
  ctx.save();
  ctx.shadowColor = "rgba(82, 226, 255, 0.48)";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  if (sideView) ctx.ellipse(point.x, point.y, 0.21 * point.scale, 0.31 * point.scale, 0, 0, Math.PI * 2);
  else ctx.ellipse(point.x, point.y, 0.23 * point.scale, 0.31 * point.scale, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(72, 211, 250, 0.15)";
  ctx.strokeStyle = "rgba(111, 232, 255, 0.9)";
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  drawGuide([[x - 0.12, y + 0.05], [x + 0.12, y + 0.05]], "rgba(130, 239, 255, 0.22)", 1);
  drawGuide([[x - 0.1, y - 0.08], [x + 0.1, y - 0.08]], "rgba(130, 239, 255, 0.18)", 1);
}

function drawNeck(side = 1) {
  drawGuide([[-0.12 * side, 1.04], [-0.08 * side, 0.86]], "rgba(130, 239, 255, 0.32)", 1);
  drawGuide([[0.12 * side, 1.04], [0.08 * side, 0.86]], "rgba(130, 239, 255, 0.32)", 1);
}

function drawHand2D(x, y, side, fill, stroke) {
  drawShape(
    [
      [x, y + 0.1],
      [x + side * 0.13, y + 0.04],
      [x + side * 0.2, y - 0.12],
      [x + side * 0.04, y - 0.2],
      [x - side * 0.08, y - 0.04]
    ],
    fill,
    stroke
  );
}

function drawGuide(points, color, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.map(([x, y]) => toScreen(x, y)).forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawEllipse2D(x, y, rx, ry, fill, stroke) {
  const point = toScreen(x, y);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, rx * point.scale, ry * point.scale, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMeridian(meridian) {
  const points = meridian.points.filter((point) => point.visible);
  if (points.length < 2) return;
  const projected = points.map((point) => {
    const plane = pointToPlane(point);
    return { ...toScreen(plane.x, plane.y), name: point.name };
  });
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = meridian.color;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = meridian.color;
  ctx.lineWidth = 5 * state.zoom;
  ctx.beginPath();
  projected.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  ctx.shadowBlur = 0;
  projected.forEach((point) => drawPoint(point, meridian.color));
  if (state.zoom >= 1.35) {
    projected.forEach((point) => drawLabel(point, meridian.color));
  }
  drawDirectionArrow(projected, meridian.color);
  ctx.restore();
}

function drawPoint(point, color) {
  ctx.beginPath();
  ctx.fillStyle = "#eefcff";
  ctx.arc(point.x, point.y, 6.5 * state.zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.arc(point.x, point.y, 4.2 * state.zoom, 0, Math.PI * 2);
  ctx.fill();
}

function drawLabel(point, color) {
  const text = point.name;
  ctx.font = `${Math.round(15 * Math.min(state.zoom, 1.9))}px PingFang SC, Microsoft YaHei, sans-serif`;
  const metrics = ctx.measureText(text);
  const w = metrics.width + 14;
  const h = 28;
  const x = point.x + 10;
  const y = point.y - h - 8;
  ctx.fillStyle = "rgba(6, 18, 31, 0.86)";
  roundedRect(x, y, w, h, 7);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#eaffff";
  ctx.fillText(text, x + 7, y + 19);
}

function drawDirectionArrow(points, color) {
  if (points.length < 2) return;
  const end = points[points.length - 1];
  const before = points[points.length - 2];
  const angle = Math.atan2(end.y - before.y, end.x - before.x);
  ctx.save();
  ctx.translate(end.x, end.y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-16, -7);
  ctx.lineTo(-16, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function setupInteractions() {
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") return;
    state.drag = true;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    if (!state.drag) return;
    state.panX += event.clientX - state.lastX;
    state.panY += event.clientY - state.lastY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
  });
  canvas.addEventListener("pointerup", () => {
    state.drag = false;
  });
  canvas.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    state.zoom = clamp(state.zoom * (event.deltaY > 0 ? 0.92 : 1.08), 0.72, 2.8);
  }, { passive: false });
  canvas.addEventListener("touchmove", (event) => {
    if (event.touches.length === 2) {
      event.preventDefault();
      const distance = Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
      if (state.pinchDistance) state.zoom = clamp(state.zoom * (distance / state.pinchDistance), 0.72, 2.8);
      state.pinchDistance = distance;
    }
  }, { passive: false });
  canvas.addEventListener("touchend", () => {
    state.pinchDistance = 0;
  });
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function setupControls() {
  document.querySelectorAll(".view-button").forEach((button) => {
    button.addEventListener("click", () => {
      currentView = button.dataset.view;
      state.panX = 0;
      state.panY = 0;
      state.zoom = 1;
      updateViewButtons();
      renderActiveInfo();
    });
  });
  document.getElementById("clearSelection").addEventListener("click", () => {
    selectedIds.clear();
    render();
  });
  toggleReference.addEventListener("click", () => {
    showReference = !showReference;
    renderActiveInfo();
  });
  document.getElementById("editToggle").addEventListener("click", openEditor);
  document.getElementById("closeEditor").addEventListener("click", closeEditor);
  document.getElementById("exportData").addEventListener("click", exportData);
  document.getElementById("importData").addEventListener("change", importData);
  document.getElementById("resetData").addEventListener("click", () => {
    data = clone(window.DEFAULT_MERIDIAN_DATA);
    saveData();
    editorId = data.meridians[0].id;
    selectedIds = new Set(["lung"]);
    render();
  });
  document.getElementById("addPoint").addEventListener("click", addPoint);
  window.addEventListener("resize", setupCanvasSize);
}

function updateViewButtons() {
  document.querySelectorAll(".view-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === currentView);
  });
}

function openEditor() {
  document.getElementById("editorModal").classList.add("open");
  document.getElementById("editorModal").setAttribute("aria-hidden", "false");
  renderEditorTabs();
  renderEditorForm();
}

function closeEditor() {
  document.getElementById("editorModal").classList.remove("open");
  document.getElementById("editorModal").setAttribute("aria-hidden", "true");
  render();
}

function renderEditorTabs() {
  const tabs = document.getElementById("editorTabs");
  if (!tabs) return;
  tabs.innerHTML = "";
  data.meridians.forEach((meridian) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `editor-tab${meridian.id === editorId ? " active" : ""}`;
    button.textContent = meridian.name;
    button.addEventListener("click", () => {
      editorId = meridian.id;
      renderEditorTabs();
      renderEditorForm();
    });
    tabs.appendChild(button);
  });
}

function renderEditorForm() {
  const meridian = data.meridians.find((item) => item.id === editorId);
  if (!meridian) return;
  bindField("editName", meridian.name, (value) => {
    meridian.name = value;
    meridian.shortName = value.replace(/^手|^足/, "").replace(/[太少阳阴明]+/, "");
    saveData();
    renderMeridianButtons();
    renderActiveInfo();
    renderEditorTabs();
  });
  bindField("editDirection", meridian.direction, (value) => {
    meridian.direction = value;
    saveData();
    renderActiveInfo();
  });
  bindField("editNote", meridian.note || "", (value) => {
    meridian.note = value;
    saveData();
  });
  renderPointRows(meridian);
}

function bindField(id, value, onInput) {
  const field = document.getElementById(id);
  if (field.value !== value) field.value = value;
  field.oninput = () => onInput(field.value);
}

function renderPointRows(meridian) {
  const wrap = document.getElementById("pointsEditor");
  wrap.innerHTML = "";
  meridian.points.forEach((point, index) => {
    const row = document.createElement("div");
    row.className = "point-row";
    row.innerHTML = `
      <input aria-label="编号" value="${escapeAttr(point.code)}" />
      <input aria-label="穴位名称" value="${escapeAttr(point.name)}" />
      <label><input type="checkbox" ${point.visible ? "checked" : ""} /> 显示</label>
      <input aria-label="备注" value="${escapeAttr(point.note || "")}" />
      <button class="move-point" type="button" aria-label="上移穴位">↑</button>
      <button class="move-point" type="button" aria-label="下移穴位">↓</button>
      <button class="delete-point" type="button" aria-label="删除穴位">×</button>
    `;
    const [codeInput, nameInput, noteInput] = [row.children[0], row.children[1], row.children[3]];
    const visibleInput = row.querySelector('input[type="checkbox"]');
    codeInput.addEventListener("input", () => {
      point.code = codeInput.value;
      saveData();
    });
    nameInput.addEventListener("input", () => {
      point.name = nameInput.value;
      saveData();
    });
    visibleInput.addEventListener("change", () => {
      point.visible = visibleInput.checked;
      saveData();
    });
    noteInput.addEventListener("input", () => {
      point.note = noteInput.value;
      saveData();
    });
    const buttons = row.querySelectorAll("button");
    buttons[0].disabled = index === 0;
    buttons[0].addEventListener("click", () => movePoint(meridian, index, -1));
    buttons[1].disabled = index === meridian.points.length - 1;
    buttons[1].addEventListener("click", () => movePoint(meridian, index, 1));
    buttons[2].addEventListener("click", () => {
      meridian.points.splice(index, 1);
      saveData();
      renderPointRows(meridian);
    });
    wrap.appendChild(row);
  });
}

function movePoint(meridian, index, direction) {
  const target = index + direction;
  if (target < 0 || target >= meridian.points.length) return;
  [meridian.points[target], meridian.points[index]] = [meridian.points[index], meridian.points[target]];
  saveData();
  renderPointRows(meridian);
}

function addPoint() {
  const meridian = data.meridians.find((item) => item.id === editorId);
  if (!meridian) return;
  const last = meridian.points[meridian.points.length - 1];
  meridian.points.push({
    code: "",
    name: "新穴位",
    visible: true,
    note: "",
    position: last ? [...last.position] : [0, 0, 0.4]
  });
  saveData();
  renderPointRows(meridian);
}

function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "meridians-data.json";
  link.click();
  URL.revokeObjectURL(url);
}

function importData(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (!isValidData(imported)) throw new Error("invalid");
      data = imported;
      saveData();
      selectedIds = new Set([data.meridians[0]?.id].filter(Boolean));
      editorId = data.meridians[0]?.id;
      render();
    } catch (error) {
      alert("JSON 文件无法读取，请检查格式。");
    }
  };
  reader.readAsText(file);
  event.target.value = "";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("\n", " ");
}

setupControls();
setupInteractions();
render();
