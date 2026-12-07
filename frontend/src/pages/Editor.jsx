import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../lib/api";
import { Rnd } from "react-rnd";
import { toast } from "react-toastify";
import "./Editor.css";
import Select from "react-select";

import { toPng, toJpeg } from "html-to-image";
import jsPDF from "jspdf";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";

const MAX_OVERFLOW_PX = 76;

// === Rel/px konverziók (panel méretéhez képest) ===
function toRel(px, panel) {
  const { x = 0, y = 0, w = 0, h = 0 } = px || {};
  const PW = Math.max(1, panel.w || 1);
  const PH = Math.max(1, panel.h || 1);
  return {
    x: x / PW,
    y: y / PH,
    w: w / PW,
    h: h / PH,
  };
}

function toPx(rel, panel) {
  const { x = 0, y = 0, w = 0, h = 0 } = rel || {};
  const PW = Math.max(1, panel.w || 1);
  const PH = Math.max(1, panel.h || 1);
  return {
    x: Math.round(x * PW),
    y: Math.round(y * PH),
    w: Math.round(w * PW),
    h: Math.round(h * PH),
  };
}

/* =================== ASSET BEÁLLÍTÁS =================== */
const bgMods = import.meta.glob("/src/assets/bg/*.{png,jpg,jpeg,webp,svg}", {
  eager: true,
  import: "default",
});
const avatarMods = import.meta.glob(
  "/src/assets/avatars/*.{png,jpg,jpeg,webp,svg}",
  { eager: true, import: "default" }
);
const bubbleMods = import.meta.glob(
  "/src/assets/bubbles/*.{png,jpg,jpeg,webp,svg}",
  { eager: true, import: "default" }
);

const BACKGROUNDS = Object.values(bgMods);
const AVATARS = Object.values(avatarMods);
const BUBBLES = Object.values(bubbleMods);


const LAYOUTS = {
  4: { rows: 2, cols: 2 },
  6: { rows: 2, cols: 3 },
  9: { rows: 3, cols: 3 },
};

/* =================== RND FOGANTYÚK =================== */
const HANDLE = 10;
const baseHandle = {
  width: HANDLE,
  height: HANDLE,
  background: "#fff",
  border: "2px solid #111",
  borderRadius: "3px",
};
const resizeHandleStyles = {
  topLeft: { ...baseHandle, left: -HANDLE / 2, top: -HANDLE / 2 },
  topRight: { ...baseHandle, right: -HANDLE / 2, top: -HANDLE / 2 },
  bottomLeft: { ...baseHandle, left: -HANDLE / 2, bottom: -HANDLE / 2 },
  bottomRight: { ...baseHandle, right: -HANDLE / 2, bottom: -HANDLE / 2 },
  left: { width: 6, background: "transparent", cursor: "ew-resize" },
  right: { width: 6, background: "transparent", cursor: "ew-resize" },
  top: { height: 6, background: "transparent", cursor: "ns-resize" },
  bottom: { height: 6, background: "transparent", cursor: "ns-resize" },
};

/* =================== EGYÉB =================== */
const DEFAULT_INSETS_PX = { top: 18, right: 22, bottom: 26, left: 22 }; // csak régi/egyéb itemeknél
// Ezekre kattintva NE induljon drag:
const DRAG_CANCEL =
  ".item-toolbar, .left-rail-toolbar, .left-rail-toolbar *, .tb-btn, .text-input";

// Előre definiált betűcsaládok a dropdownhoz
const FONT_OPTIONS = [
  { label: "Comic", value: '"Comic Sans MS","Comic Neue",cursive' },
  { label: "Impact", value: 'Impact,Haettenschweiler,"Arial Narrow Bold",sans-serif' },
  { label: "Bangers", value: '"Bangers",system-ui,cursive' },
];


const rsStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: 36,
    borderRadius: 8,
    borderColor: state.isFocused ? "#000" : "#ccc",
    boxShadow: "none",
    ":hover": { borderColor: "#000" },
    fontSize: 14,
  }),
  singleValue: (base) => ({
    ...base,
    fontFamily: base?.data?.value || "inherit",
  }),
  option: (base, { data, isFocused, isSelected }) => ({
    ...base,
    fontFamily: data.value, // előnézet a listában
    backgroundColor: isSelected ? "#111" : isFocused ? "#eee" : "#fff",
    color: isSelected ? "#fff" : "#111",
    cursor: "pointer",
  }),
  menu: (base) => ({ ...base, zIndex: 9999 }),
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
};

function loadImageRatio(src, cb) {
  const im = new Image();
  im.onload = () => cb(im.naturalWidth / im.naturalHeight || 1);
  im.onerror = () => cb(1);
  im.src = src;
}

const ensureState = (prev, layoutKey = "4") => {
  const safe = typeof prev === "object" && prev ? { ...prev } : {};
  const { rows, cols } =
    LAYOUTS[String(safe.layout || layoutKey)] || LAYOUTS["4"];
  const need = rows * cols;
  safe.layout = String(safe.layout || layoutKey);
  let panels = Array.isArray(safe.panels) ? [...safe.panels] : [];
  panels = panels.slice(0, need);
  while (panels.length < need) panels.push({ background: null, items: [] });
  panels = panels.map((p) => {
    const bg = p?.background;
    let background = null;
    if (bg)
      background =
        typeof bg === "string"
          ? { src: bg, x: 0, y: 0, scale: 1 }
          : { src: bg.src, x: bg.x ?? 0, y: bg.y ?? 0, scale: bg.scale ?? 1 };
    return { background, items: Array.isArray(p?.items) ? p.items : [] };
  });
  return { ...safe, panels };
};

/* =================== KOMPONENS =================== */
function Editor() {

  const { comicId } = useParams();
  const navigate = useNavigate();

  const [comic, setComic] = useState(null);
  const [content, setContent] = useState(() =>
    ensureState({ layout: "4", panels: [] }, "4")
  );
  const [active, setActive] = useState(0);
  // aktív fül állapota
  const [tab, setTab] = useState("backgrounds"); 
  const [selected, setSelected] = useState(null); // { panelIdx, id } | null
  const [editing, setEditing] = useState(null); // { panelIdx, id } | null

  const textRefs = useRef({});

  // UNDO/REDO history
  const historyRef = useRef({ past: [], future: [] });
  const prevContentRef = useRef(null);
  const restoringRef = useRef(false);

  // az első tartalom beállítása után töltjük fel a prev-et
  useEffect(() => {
    prevContentRef.current = content;
  }, []);

  // minden content változásnál push-olunk a past stackbe (kivéve ha épp undo/redo)
  useEffect(() => {
    if (restoringRef.current) {
      restoringRef.current = false;
      prevContentRef.current = content;
      return;
    }
    if (prevContentRef.current) {
      historyRef.current.past.push(JSON.stringify(prevContentRef.current));
      historyRef.current.future = [];
    }
    prevContentRef.current = content;
  }, [content]);

  const canUndo = () => historyRef.current.past.length > 0;
  const canRedo = () => historyRef.current.future.length > 0;

  const undo = () => {
    if (!canUndo()) return;
    const prevJSON = historyRef.current.past.pop();
    historyRef.current.future.push(JSON.stringify(content));
    restoringRef.current = true;
    setContent(JSON.parse(prevJSON));
  };

  const redo = () => {
    if (!canRedo()) return;
    const nextJSON = historyRef.current.future.pop();
    historyRef.current.past.push(JSON.stringify(content));
    restoringRef.current = true;
    setContent(JSON.parse(nextJSON));
  };

  // Duplikálás
  const duplicateItem = (panelIdx, id) => {
    const shiftRel = toRel(
      { x: 12, y: 12, w: 0, h: 0 },
      { w: cellPx, h: cellPx }
    );

    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[panelIdx] || { items: [] };
      const items = [...(p.items || [])];
      const i = items.findIndex((it) => it.id === id);
      if (i === -1) return prev;

      const src = items[i];
      const maxZ = items.reduce((m, it) => Math.max(m, it.z || 1), 1);
      const clone = {
        ...src,
        id: "it_" + Math.random().toString(36).slice(2, 8),
        x: (src.x || 0) + shiftRel.x,
        y: (src.y || 0) + shiftRel.y,
        z: maxZ + 1,
      };
      items.splice(i + 1, 0, clone);
      panels[panelIdx] = { ...p, items };
      return { ...safe, panels };
    });
  };

  // Billentyűs finommozgatás (Arrow-k) – max ~1 cm túllógás engedélyezve
  const nudgeSelected = (dx, dy) => {
    if (!selected) return;

    // px -> relatív lépés (a cella/panel négyzetéhez viszonyítva)
    const panelSize = { w: cellPx, h: cellPx };
    const dxRel = (dx || 0) / Math.max(1, panelSize.w);
    const dyRel = (dy || 0) / Math.max(1, panelSize.h);

    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[selected.panelIdx] || { items: [] };

      // ~2 cm-nyi relatív túllógás engedélyezése
      const overflowRelX = MAX_OVERFLOW_PX / Math.max(1, panelSize.w);
      const overflowRelY = MAX_OVERFLOW_PX / Math.max(1, panelSize.h);
      const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

      p.items = (p.items || []).map((it) => {
        if (it.id !== selected.id) return it;

        const wRel = it.w ?? 0;
        const hRel = it.h ?? 0;

        // x,y: bal-felső sarok – ezért a jobb/alsó korlátból levonjuk a méretet
        const minX = -overflowRelX;
        const minY = -overflowRelY;
        const maxX = 1 - wRel + overflowRelX;
        const maxY = 1 - hRel + overflowRelY;

        return {
          ...it,
          x: clamp((it.x ?? 0) + dxRel, minX, maxX),
          y: clamp((it.y ?? 0) + dyRel, minY, maxY),
        };
      });

      panels[selected.panelIdx] = p;
      return { ...safe, panels };
    });
  };

  // Text style módosítások
  const setTextProp = (panelIdx, id, patch) => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[panelIdx] || { items: [] };
      p.items = (p.items || []).map((it) =>
        it.id === id ? { ...it, ...patch } : it
      );
      panels[panelIdx] = p;
      return { ...safe, panels };
    });
  };

  // Minden elemhez: rotation / flip
  const transformItem = (panelIdx, id, patch) => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[panelIdx] || { items: [] };
      p.items = (p.items || []).map((it) =>
        it.id === id ? { ...it, ...patch } : it
      );
      panels[panelIdx] = p;
      return { ...safe, panels };
    });
  };

  // Zoom + Pan
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const canvasRef = useRef(null);
  const canvasInnerRef = useRef(null);

  const [cellPx, setCellPx] = useState(200);

  const backgrounds = useMemo(() => BACKGROUNDS, []);
  const avatars = useMemo(() => AVATARS, []);
  const bubbles = useMemo(() => BUBBLES, []);

  /* ===== Globális scroll tiltás ===== */
  useEffect(() => {
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const contentBox = document.querySelector(".content-box");
    const prevContentOverflow = contentBox ? contentBox.style.overflowY : null;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    if (contentBox) contentBox.style.overflowY = "hidden";
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      if (contentBox && prevContentOverflow !== null)
        contentBox.style.overflowY = prevContentOverflow;
    };
  }, []);

  /* ===== BETÖLTÉS ===== */
  useEffect(() => {
    (async () => {
      try {
        const res = await api.get(`/api/comics/${comicId}`);
        setComic(res.data);
        const c = res.data.content
          ? JSON.parse(res.data.content)
          : { layout: "4", panels: [] };
        setContent(ensureState(c, c.layout || "4"));
        setActive(0);
        setSelected(null);
        setEditing(null);
      } catch {
        toast.error("Could not load comic");
      }
    })();
  }, [comicId]);

  /* ===== Cellaméret ===== */
  useEffect(() => {
    if (!canvasRef.current) return;
    const GAP = 16,
      PAD = 22;
    const compute = () => {
      const rect = canvasRef.current.getBoundingClientRect();
      const availW = rect.width - PAD * 2;
      const availH = rect.height - PAD * 2;
      const cellW =
        (availW - GAP * (LAYOUTS[content.layout].cols - 1)) /
        LAYOUTS[content.layout].cols;
      const cellH =
        (availH - GAP * (LAYOUTS[content.layout].rows - 1)) /
        LAYOUTS[content.layout].rows;
      setCellPx(Math.max(40, Math.floor(Math.min(cellW, cellH))));
    };
    const ro = new ResizeObserver(compute);
    ro.observe(canvasRef.current);
    compute();
    return () => ro.disconnect();
  }, [content.layout]);

  /* ===== Zoom ===== */
  const clampZoom = (z) => Math.min(3, Math.max(0.4, +z.toFixed(3)));
  const applyZoomAroundCenter = (newZoom) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = rect.width / 2;
    const my = rect.height / 2;
    const contentX = (mx - offset.x) / zoom;
    const contentY = (my - offset.y) / zoom;
    const clamped = clampZoom(newZoom);
    setZoom(clamped);
    setOffset({ x: mx - contentX * clamped, y: my - contentY * clamped });
  };
  const zoomIn = () => applyZoomAroundCenter(zoom * 1.1);
  const zoomOut = () => applyZoomAroundCenter(zoom * 0.9);

  // Layout változtatásnál csak a state strukturáját igazítjuk és a rel értékeket 0..1 közé klampoljuk
  useEffect(() => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = (safe.panels || []).map((p) => {
        const items = (p.items || []).map((it) => {
          // ha még px-ben lenne tárolva (régi adatok), konvertáljuk relre a cellPx alapán
          const looksPx =
            (typeof it.x === "number" && it.x > 1) ||
            (typeof it.w === "number" && it.w > 1);
          let rel = it;
          if (looksPx) {
            rel = {
              ...rel,
              ...toRel(
                { x: it.x, y: it.y, w: it.w, h: it.h },
                { w: cellPx, h: cellPx }
              ),
            };
          }
          // klamp 0..1 tartományra
          const clamp01 = (v) => Math.max(0, Math.min(1, v ?? 0));
          return {
            ...rel,
            x: clamp01(rel.x),
            y: clamp01(rel.y),
            w: Math.max(0.02, clamp01(rel.w)),
            h: Math.max(0.02, clamp01(rel.h)),
          };
        });
        return { ...p, items };
      });
      return { ...safe, panels };
    });
  }, [content.layout, cellPx]);

  /* ===== Pan ===== */
  const panStartPos = useRef(null);
  const handlePanMouseDown = (e) => {
    if (e.button !== 0) return;

    // Ha BÁRMELY interaktív elemre kattint (panel/item/toolbar), ne induljon pan
    const inInteractive = e.target.closest(
      ".panel, .item, .react-rnd, .bubble-item, .left-rail-toolbar, .zoom-controls"
    );
    if (inInteractive) return;

    // <- Fehér vászon: töröljük a kiválasztást ÉS az aktív panelt
    setSelected(null);
    setEditing(null);
    setActive(null);

    e.preventDefault();
    panStartPos.current = {
      sx: e.clientX,
      sy: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
    setIsPanning(true);
  };

  const handlePanMouseMove = (e) => {
    if (!isPanning || !panStartPos.current) return;
    const { sx, sy, ox, oy } = panStartPos.current;
    setOffset({ x: ox + (e.clientX - sx), y: oy + (e.clientY - sy) });
  };
  const handlePanMouseUp = () => {
    setIsPanning(false);
    panStartPos.current = null;
  };

  /* ====== setContent műveletek ====== */

  // Text elem szöveg
  const onTextChange = (panelIdx, id, text) => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[panelIdx] || { items: [] };
      p.items = (p.items || []).map((it) =>
        it.id === id ? { ...it, text } : it
      );
      panels[panelIdx] = p;
      return { ...safe, panels };
    });
  };

  // Text elem betűméret
  const onFontSize = (panelIdx, id, delta) => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[panelIdx] || { items: [] };
      p.items = (p.items || []).map((it) =>
        it.id === id
          ? { ...it, fontSize: Math.max(10, (it.fontSize || 24) + delta) }
          : it
      );
      panels[panelIdx] = p;
      return { ...safe, panels };
    });
  };

  // Rétegezés
  const bringToFront = (panelIdx, id) => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[panelIdx] || { items: [] };
      const items = [...(p.items || [])];
      const i = items.findIndex((it) => it.id === id);
      if (i === -1) return prev;
      const maxZ = items.reduce((m, it) => Math.max(m, it.z || 1), 1);
      items[i] = { ...items[i], z: maxZ + 1 };
      panels[panelIdx] = { ...p, items };
      return { ...safe, panels };
    });
  };
  const sendToBack = (panelIdx, id) => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[panelIdx] || { items: [] };
      const items = [...(p.items || [])];
      const i = items.findIndex((it) => it.id === id);
      if (i === -1) return prev;
      const updated = items.map((it, idx) =>
        idx === i ? { ...it, z: 1 } : { ...it, z: (it.z || 1) + 1 }
      );
      panels[panelIdx] = { ...p, items: updated };
      return { ...safe, panels };
    });
  };

  // Elem törlés
  const removeItem = (panelIdx, id) => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[panelIdx] || { background: null, items: [] };
      p.items = (p.items || []).filter((it) => it.id !== id);
      panels[panelIdx] = p;
      return { ...safe, panels };
    });
    setSelected(null);
    setEditing(null);
  };

  // Panel módosítás
  const setPanel = (idx, update) => {
    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[idx] || { background: null, items: [] };
      panels[idx] = { ...p, ...update };
      return { ...safe, panels };
    });
  };

  const addItemToActive = (item) => {
    if (active == null) {
      toast.info("You have to choose a field to insert elements.");
      return;
    }

    const id = "it_" + Math.random().toString(36).slice(2, 8);
    const panelSize = { w: cellPx, h: cellPx }; // panel négyzet, CSS szerint

    // default px mértékek (ezekből lesz rel)
    const defaults =
      item.type === "text"
        ? { w: 200, h: 80 }
        : item.type === "bubble"
        ? { w: 200, h: 200 }
        : { w: 160, h: 80 };

    const startPx = { x: 12, y: 12, ...defaults };
    const startRel = toRel(startPx, panelSize);

    setContent((prev) => {
      const safe = ensureState(prev, content.layout);
      const panels = [...safe.panels];
      const p = panels[active] || { background: null, items: [] };
      const currentMaxZ = Math.max(
        0,
        ...(p.items || []).map((it) => it.z || 1)
      );

      if (item.type === "text") {
        const draft = {
          id,
          ...startRel,
          type: "text",
          text: item.text ?? "Text",
          fontFamily: item.fontFamily ?? '"Comic Sans MS","Comic Neue",cursive',
          fontWeight: item.fontWeight ?? 700,
          fontSize: item.fontSize ?? 24,
          color: item.color ?? "#0b0d10",
          align: item.align ?? "center",
          z: currentMaxZ + 1,
        };
        p.items = [...(p.items || []), draft];
      } else if (item.type === "bubble") {
        const draft = {
          id,
          ...startRel,
          type: "bubble",
          ratio: 1,
          z: currentMaxZ + 1,
          src: item.src,
        };
        p.items = [...(p.items || []), draft];
      } else {
        p.items = [
          ...(p.items || []),
          {
            id,
            ...startRel,
            ...item,
            insets: DEFAULT_INSETS_PX,
            z: currentMaxZ + 1,
          },
        ];
      }

      panels[active] = p;
      return { ...safe, panels };
    });

    if (item.type === "bubble") {
      loadImageRatio(item.src, (ratio) => {
        setContent((prev) => {
          const safe = ensureState(prev, content.layout);
          const panels = [...safe.panels];
          const p = panels[active] || { background: null, items: [] };
          const items = [...(p.items || [])];
          const i = items.findIndex((v) => v.id === id);
          if (i === -1) return prev;
          const it = { ...items[i] };
          it.ratio = ratio || 1;

          // tartsa az arányt rel-ben: A h = w / ratio (rel w és h ugyanahhoz a panelhez viszonyul)
          const px = toPx({ w: it.w, h: it.h }, { w: cellPx, h: cellPx });
          const newHpx = Math.max(60, Math.round(px.w / it.ratio));
          const rel = toRel(
            { w: px.w, h: newHpx, x: px.x || 12, y: px.y || 12 },
            { w: cellPx, h: cellPx }
          );
          items[i] = { ...it, ...rel };
          panels[active] = { ...p, items };
          return { ...safe, panels };
        });
      });
    }
  };

  /* ===== Mentés ===== */
  const save = useCallback(async () => {
    try {
      await api.put(`/api/comics/${comicId}/content`, { content });
      toast.success("Saved");
    } catch {
      toast.error("Save failed");
    }
  }, [comicId, content]);

  const changeLayout = (key) => {
    if (key === content.layout) return;
    setContent((prev) => ensureState({ ...prev, layout: key }, key));
    setActive(0);
    setSelected(null);
    setEditing(null);
  };

  /* ===== EXPORT JPEG/PDF ===== */
  const downloadDataUrl = (dataUrl, filename) => {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    a.click();
    a.remove();
  };

const withExportMode = async (exporter) => {
  // 1) minden kijelölés/szerkesztés/aktív panel KI
  setSelected(null);
  setEditing(null);
  setActive(null);

  // várjunk, hogy a React state tényleg leérjen és a DOM frissüljön
  await new Promise((r) => requestAnimationFrame(r));
  // kényszerített reflow (biztosan eltűnjön a sárga outline is)
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  canvasInnerRef.current && canvasInnerRef.current.offsetHeight;
  await new Promise((r) => requestAnimationFrame(r)); // még egy frame

  const el = canvasInnerRef.current;
  if (!el) return;

  // 2) export-mode FEL
  el.classList.add('export-mode');
  await new Promise((r) => requestAnimationFrame(r)); // CSS érvényesüljön

  try {
    await exporter(el);
  } finally {
    // 3) export-mode LE
    el.classList.remove('export-mode');
  }
};


const exportJPEG = async () => {
  await withExportMode(async (node) => {
    const dataUrl = await toJpeg(node, {
      pixelRatio: 2,
      quality: 0.95,
      cacheBust: true,
    });
    downloadDataUrl(dataUrl, "comic.jpg");
  });
};

const exportPDF = async () => {
  await withExportMode(async (node) => {
    const dataUrl = await toPng(node, { pixelRatio: 2, cacheBust: true });
    const pdf = new jsPDF({ orientation: "portrait", unit: "px", format: "a4" });

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 24;

    const img = new Image();
    img.onload = () => {
      const ratio = img.width / img.height;
      let w = pageW - margin * 2;
      let h = w / ratio;
      if (h > pageH - margin * 2) { h = pageH - margin * 2; w = h * ratio; }
      pdf.addImage(dataUrl, "PNG", (pageW - w) / 2, (pageH - h) / 2, w, h);
      pdf.save("comic.pdf");
    };
    img.src = dataUrl;
  });
};


  const resetView = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  /* ===== Gyorsbillentűk ===== */
  useEffect(() => {
    const isTyping = () => {
      const ae = document.activeElement;
      return !!(
        ae &&
        (ae.tagName === "INPUT" ||
          ae.tagName === "TEXTAREA" ||
          ae.isContentEditable)
      );
    };
    const onKey = (e) => {
      // Save
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
        return;
      }

      // Undo / Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === "y" ||
          (e.shiftKey && e.key.toLowerCase() === "z"))
      ) {
        e.preventDefault();
        redo();
        return;
      }

      // Delete
      if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        // ha épp textet gépel, ne töröljünk
        const ae = document.activeElement;
        const typing = !!(
          ae &&
          (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")
        );
        if (typing) return;
        e.preventDefault();
        removeItem(selected.panelIdx, selected.id);
        return;
      }

      // Billentyűs finommozgatás – NYILAK
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        // ha épp szöveget szerkesztesz VAGY beviteli mezőben a fókusz, akkor
        // NE mozgassunk elemet – engedjük a kurzormozgást
        const ae = document.activeElement;
        const typing = !!(
          ae &&
          (ae.tagName === "INPUT" ||
            ae.tagName === "TEXTAREA" ||
            ae.isContentEditable)
        );
        if (editing || typing) return;

        if (!selected) return;
        const step = e.shiftKey ? 10 : 1;
        if (e.key === "ArrowUp") nudgeSelected(0, -step);
        if (e.key === "ArrowDown") nudgeSelected(0, step);
        if (e.key === "ArrowLeft") nudgeSelected(-step, 0);
        if (e.key === "ArrowRight") nudgeSelected(step, 0);
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, save, editing]);

  /* ===== Auto-save ===== */
  useEffect(() => {
    const t = setTimeout(() => {
      api.put(`/api/comics/${comicId}/content`, { content }).catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
  }, [content, comicId]);

  /* ===== Edit mód ===== */
  const startEdit = (panelIdx, id) => {
    setSelected({ panelIdx, id });
    setEditing({ panelIdx, id });
    requestAnimationFrame(() => {
      const el = textRefs.current[id];
      if (el?.focus) {
        el.focus();
        if (el.setSelectionRange) {
          const len = el.value?.length ?? 0;
          el.setSelectionRange(len, len);
        }
      }
    });
  };
  const stopEdit = () => setEditing(null);

  /* =================== RENDER =================== */
  const layout = LAYOUTS[content.layout] || LAYOUTS["4"];
  const panelCount = layout.rows * layout.cols;

  return (
    <DndProvider backend={HTML5Backend}>
    {/* 3.Vezérlőpanel */}
    <div className="editor">
      <div className="editor-topbar">
        <div className="layout-pills">
          {["4", "6", "9"].map((k) => (
            <button
              key={k}
              className={`pill ${content.layout === k ? "active" : ""}`}
              onClick={() => changeLayout(k)}
            >
              {k} panels
            </button>
          ))}
        </div>
        <div className="actions">
          <button className="btn btn-grey" onClick={() => navigate("/create")}>
            BACK TO MENU
          </button>
          <button className="btn" onClick={undo} disabled={!canUndo()}>
            Undo
          </button>
          <button className="btn" onClick={redo} disabled={!canRedo()}>
            Redo
          </button>
          <button className="btn" onClick={resetView}>
            Reset view
          </button>
          <button className="btn" onClick={exportJPEG}>
            Export JPG
          </button>
          <button className="btn" onClick={exportPDF}>
            Export PDF
          </button>
          <button className="btn btn-yellow" onClick={save}>
            SAVE
          </button>
        </div>
      </div>

    {/*  1. Eszköztár  */}

      <div className="editor-main">
        <aside className="editor-sidebar">
          <div className="sidebar-card">
            {/* Gombfülek */}
            <div className="tabs">
              <button className={tab === "backgrounds" ? "active" : ""} onClick={() => setTab("backgrounds")}> Backgrounds</button>
              <button className={tab === "avatars" ? "active" : ""} onClick={() => setTab("avatars")} >Avatars</button>
              <button className={tab === "bubbles" ? "active" : ""} onClick={() => setTab("bubbles")} >Bubbles</button>
              <button  className={tab === "text" ? "active" : ""} onClick={() => setTab("text")} >Text</button>
            </div>

            {/* feltételes renderelés */}
            <div className="asset-box">
              {tab === "backgrounds" && (
                <div className="thumb-grid">
                  {backgrounds.map((src) => (
                    <img key={src}  src={src}  alt="" draggable={false} onClick={() => { if (active == null) {
                          toast.info(
                            "You have to choose a field to insert elements."
                          );
                          return;
                        }
                        setPanel(active, {  background: { src, x: 0, y: 0, scale: 1 },  });  }}
                    />
                  ))}
                </div>
              )}

              {tab === "avatars" && (
                <div className="thumb-grid">
                  {avatars.map((src) => (
                    <img key={src}  src={src} alt="" draggable={false} onClick={() => addItemToActive({ type: "avatar", src })}
                    />
                  ))}
                </div>
              )}

              {tab === "bubbles" && (
                <div className="thumb-grid">
                  {bubbles.map((src) => (
                    <img key={src} src={src}  alt=""  draggable={false} onClick={() => addItemToActive({ type: "bubble", src })}
                    />
                  ))}
                </div>
              )}

              {tab === "text" && (
                <div className="thumb-grid">
                  <button
                    onClick={() =>
                      addItemToActive({
                        type: "text",
                        text: "Text",
                        fontFamily: FONT_OPTIONS[0].value,
                        fontWeight: 700,
                        fontSize: 24,
                        color: "#0b0d10",
                        align: "center",
                      })
                    }
                    style={{
                      height: 48,
                      border: "1px solid #ccc",
                      borderRadius: 8,
                      background: "#fff",
                      fontFamily: FONT_OPTIONS[0].value,
                      fontSize: 18,
                      lineHeight: "46px",
                      cursor: "pointer",
                    }}
                  >
                    Text
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>
      
      {/* 2. Vászon */}
        <section className="stage">
          <div className="stage-header" />
          <div
            ref={canvasRef}
            className={`editor-canvas ${isPanning ? "panning" : ""}`}
          >
            <div
              ref={canvasInnerRef}
              className="canvas-inner"
              onMouseDown={handlePanMouseDown}
              onMouseMove={handlePanMouseMove}
              onMouseUp={handlePanMouseUp}
              onMouseLeave={handlePanMouseUp}
            >
              <div className="zoom-controls">
                <button onClick={zoomOut} aria-label="Zoom out">
                  −
                </button>
                <span className="zoom-label">{Math.round(zoom * 100)}%</span>
                <button onClick={zoomIn} aria-label="Zoom in">
                  +
                </button>
              </div>

              {/* BAL OLDALI MINI TOOLBAR (kiválasztott elemhez) */}
              {selected &&
                (() => {
                  const p = content.panels?.[selected.panelIdx];
                  const it = p?.items?.find((x) => x.id === selected.id);
                  if (!it) return null;
                  return (
                    <div
                      className="left-rail-toolbar"
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      {/* Törlés / Duplikálás */}
                      <div className="lr-group">
                        <button
                          className="tb-btn tb-close"
                          title="Delete"
                          onClick={() => removeItem(selected.panelIdx, it.id)}
                        >
                          ×
                        </button>
                        <button
                          className="tb-btn"
                          title="Duplicate"
                          onClick={() =>
                            duplicateItem(selected.panelIdx, it.id)
                          }
                        >
                          ⧉
                        </button>
                      </div>

                      {/* Rétegezés */}
                      <div className="lr-group">
                        <button
                          className="tb-btn"
                          title="Bring to front"
                          onClick={() => bringToFront(selected.panelIdx, it.id)}
                        >
                          ▲
                        </button>
                        <button
                          className="tb-btn"
                          title="Send to back"
                          onClick={() => sendToBack(selected.panelIdx, it.id)}
                        >
                          ▼
                        </button>
                      </div>

                      {/* Forgatás / Flip */}
                      <div className="lr-group">
                        <button
                          className="tb-btn"
                          title="Rotate -15°"
                          onClick={() =>
                            transformItem(selected.panelIdx, it.id, {
                              rotate: (it.rotate || 0) - 15,
                            })
                          }
                        >
                          ↺
                        </button>
                        <button
                          className="tb-btn"
                          title="Rotate +15°"
                          onClick={() =>
                            transformItem(selected.panelIdx, it.id, {
                              rotate: (it.rotate || 0) + 15,
                            })
                          }
                        >
                          ↻
                        </button>
                      </div>

                      <div className="lr-group">
                        <button
                          className="tb-btn"
                          title="Flip Horizontal"
                          onClick={() =>
                            transformItem(selected.panelIdx, it.id, {
                              flipX: !it.flipX,
                            })
                          }
                        >
                          ⇋
                        </button>
                        <button
                          className="tb-btn"
                          title="Flip Vertical"
                          onClick={() =>
                            transformItem(selected.panelIdx, it.id, {
                              flipY: !it.flipY,
                            })
                          }
                        >
                          ⇵
                        </button>
                      </div>

                      {/* Csak TEXT esetén: méret, font, B/I */}
                      {it.type === "text" && (
                        <>
                          <div className="lr-group">
                            <button
                              className="tb-btn"
                              title="Smaller"
                              onClick={() =>
                                onFontSize(selected.panelIdx, it.id, -2)
                              }
                            >
                              A−
                            </button>
                            <button
                              className="tb-btn"
                              title="Larger"
                              onClick={() =>
                                onFontSize(selected.panelIdx, it.id, +2)
                              }
                            >
                              A+
                            </button>
                          </div>

                          <div className="lr-group">
                            <button
                              className="tb-btn"
                              title="Bold"
                              onClick={() =>
                                setTextProp(selected.panelIdx, it.id, {
                                  fontWeight: it.fontWeight === 700 ? 400 : 700,
                                })
                              }
                            >
                              B
                            </button>
                            <button
                              className="tb-btn"
                              title="Italic"
                              onClick={() =>
                                setTextProp(selected.panelIdx, it.id, {
                                  fontStyle:
                                    it.fontStyle === "italic"
                                      ? "normal"
                                      : "italic",
                                })
                              }
                            >
                              I
                            </button>
                          </div>

                          {/* FONT OPTIONS — csak TEXT-nél */}
                          <div className="lr-group"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => e.stopPropagation()}
                            >
                          <Select
                              instanceId={`font-${it.id}`}
                              classNamePrefix="rs"              
                              options={FONT_OPTIONS}           
                              value={{
                                label: (() => {
                                  const match = FONT_OPTIONS.find(o => o.value === (it.fontFamily || FONT_OPTIONS[0].value));
                                  return match?.label || FONT_OPTIONS[0].label;
                                })(),
                                value: it.fontFamily || FONT_OPTIONS[0].value,
                              }}
                              onChange={(opt) => {
                                if (!opt) return;
                                setTextProp(selected.panelIdx, it.id, {
                                  fontFamily: opt.value,
                                  fontFamilyLabel: opt.label,
                                });
                              }}
                              styles={rsStyles}
                              menuPortalTarget={document.body}  
                              isSearchable={false}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

              <div
                className="canvas-content"
                style={{
                  transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                  transformOrigin: "0 0",
                }}
              >
                <div className="panels"
                  style={{ "--cell": `${cellPx}px`, "--cols": layout.cols }}
                >
                  {Array.from({ length: panelCount }).map((_, idx) => {
                    const p = content.panels?.[idx] || { background: null, items: [], };
                    const isActive = active === idx;

                    return (
                      <div
                        key={idx}
                        className={`panel ${isActive ? "active" : ""}`}
                        onMouseDown={() => {
                          setActive(idx);
                          setSelected(null);
                          setEditing(null);
                        }}
                      >
                        {/* Background */}
                        <div className="panel-inner"
                          style={{
                            backgroundImage: p.background?.src
                              ? `url(${p.background.src})`
                              : "none",
                            backgroundPosition: p.background
                              ? `${p.background.x || 0}px ${
                                  p.background.y || 0
                                }px`
                              : "center",
                            backgroundSize: p.background?.scale
                              ? `${(p.background.scale || 1) * 100}% auto`
                              : "cover",
                          }}
                        >
                          {/*  Remove background  */}
                          {isActive && p.background?.src && (
                            <button
                              type="button"
                              className="bg-remove"
                              data-tip="Remove background"
                              title="Remove background"
                              aria-label="Remove background"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                setPanel(idx, { background: null });
                              }}
                            >
                              ×
                            </button>
                          )}

                          {p.items?.map((it) => {
                            const isSel =
                              selected?.id === it.id &&
                              selected?.panelIdx === idx;
                            const isEdit =
                              editing?.id === it.id &&
                              editing?.panelIdx === idx;

                            return (
                              <Rnd
                                bounds={false}
                                size={(() => { const { w, h } = toPx({ w: it.w, h: it.h },{ w: cellPx, h: cellPx } ); 
                                  return { width: w, height: h };
                                })()}
                                position={(() => {  const { x, y } = toPx({ x: it.x, y: it.y }, { w: cellPx, h: cellPx } );
                                  return { x, y };
                                })()}
                                /*  DRAG: max 2 cm  */
                                onDragStop={(e, d) => { e.stopPropagation();

                                  const node = d.node;
                                  const panel = node.closest(".panel-inner");
                                  const panelW = panel?.clientWidth ?? 0;
                                  const panelH = panel?.clientHeight ?? 0;

                                  const w = node.offsetWidth;
                                  const h = node.offsetHeight;

                                  const minX = -MAX_OVERFLOW_PX;
                                  const minY = -MAX_OVERFLOW_PX;
                                  const maxX = panelW - w + MAX_OVERFLOW_PX;
                                  const maxY = panelH - h + MAX_OVERFLOW_PX;

                                  const clamp = (v, lo, hi) =>
                                    Math.min(Math.max(v, lo), hi);
                                  const nextXpx = clamp(d.x, minX, maxX);
                                  const nextYpx = clamp(d.y, minY, maxY);

                                  let nx = nextXpx / (cellPx?.w || cellPx);
                                  let ny = nextYpx / (cellPx?.h || cellPx);
                                  try {
                                    if (typeof fromPx === "function") {
                                      const back = fromPx(
                                        { x: nextXpx, y: nextYpx },
                                        { w: cellPx, h: cellPx }
                                      );
                                      nx = back.x;
                                      ny = back.y;
                                    }
                                  } catch {}

                                  setContent((prev) => {
                                    const safe = ensureState(
                                      prev,
                                      prev.layout ?? "4"
                                    );
                                    const panels = [...safe.panels];
                                    const p = {
                                      ...(panels[idx] || {
                                        background: null,
                                        items: [],
                                      }),
                                    };
                                    p.items = (p.items || []).map((item) =>
                                      item.id === it.id
                                        ? { ...item, x: nx, y: ny }
                                        : item
                                    );
                                    panels[idx] = p;
                                    return { ...safe, panels };
                                  });
                                }}
                                /*  RESIZE */
                                onResizeStop={(e, __, ref, ___, pos) => {
                                  e.stopPropagation();

                                  const panel = ref.closest(".panel-inner");
                                  const panelW = panel?.clientWidth ?? 0;
                                  const panelH = panel?.clientHeight ?? 0;

                                  const wpx = ref.offsetWidth;
                                  const hpx = ref.offsetHeight;

                                  const minX = -MAX_OVERFLOW_PX;
                                  const minY = -MAX_OVERFLOW_PX;
                                  const maxX = panelW - wpx + MAX_OVERFLOW_PX;
                                  const maxY = panelH - hpx + MAX_OVERFLOW_PX;

                                  const clamp = (v, lo, hi) =>
                                    Math.min(Math.max(v, lo), hi);
                                  const nextXpx = clamp(pos.x, minX, maxX);
                                  const nextYpx = clamp(pos.y, minY, maxY);

                                  // px -> model egység
                                  let nx = nextXpx / (cellPx?.w || cellPx);
                                  let ny = nextYpx / (cellPx?.h || cellPx);
                                  let nw = wpx / (cellPx?.w || cellPx);
                                  let nh = hpx / (cellPx?.h || cellPx);
                                  try {
                                    if (typeof fromPx === "function") {
                                      const backPos = fromPx(
                                        { x: nextXpx, y: nextYpx },
                                        { w: cellPx, h: cellPx }
                                      );
                                      const backSz = fromPx(
                                        { w: wpx, h: hpx },
                                        { w: cellPx, h: cellPx }
                                      );
                                      nx = backPos.x;
                                      ny = backPos.y;
                                      nw = backSz.w;
                                      nh = backSz.h;
                                    }
                                  } catch {}

                                  setContent((prev) => {
                                    const safe = ensureState(
                                      prev,
                                      prev.layout ?? "4"
                                    );
                                    const panels = [...safe.panels];
                                    const p = {
                                      ...(panels[idx] || {
                                        background: null,
                                        items: [],
                                      }),
                                    };
                                    p.items = (p.items || []).map((item) =>
                                      item.id === it.id
                                        ? {
                                            ...item,
                                            w: nw,
                                            h: nh,
                                            x: nx,
                                            y: ny,
                                          }
                                        : item
                                    );
                                    panels[idx] = p;
                                    return { ...safe, panels };
                                  });
                                }}
                                className={`item ${it.type} ${
                                  isSel ? "selected" : ""
                                } ${isEdit ? "editing" : ""}`}
                                enableResizing={
                                  isSel && !isEdit
                                    ? {
                                        top: true,
                                        right: true,
                                        bottom: true,
                                        left: true,
                                        topLeft: true,
                                        topRight: true,
                                        bottomLeft: true,
                                        bottomRight: true,
                                      }
                                    : false
                                }
                                disableDragging={!isSel || isEdit}
                                lockAspectRatio={
                                  it.type === "bubble"
                                    ? it.ratio || true
                                    : false
                                }
                                onMouseDown={(e) => {
                                  e.stopPropagation();
                                  setSelected({ panelIdx: idx, id: it.id });
                                }}
                                onDoubleClick={(e) => {
                                  if (it.type === "text") {
                                    e.stopPropagation();
                                    startEdit(idx, it.id);
                                  }
                                }}
                                onClick={(e) => e.stopPropagation()}
                                resizeHandleStyles={
                                  isSel && !isEdit
                                    ? resizeHandleStyles
                                    : undefined
                                }
                                style={{ zIndex: it.z || 1 }}
                                cancel={DRAG_CANCEL}
                                scale={zoom}
                              >
                                {/* RENDER (változatlan) */}
                                {it.type === "avatar" && (
                                  <img
                                    src={it.src}
                                    alt=""
                                    draggable={false}
                                    style={{
                                      width: "100%",
                                      height: "100%",
                                      objectFit: "contain",
                                      pointerEvents: "none",
                                      transform: `rotate(${
                                        it.rotate || 0
                                      }deg) scaleX(${
                                        it.flipX ? -1 : 1
                                      }) scaleY(${it.flipY ? -1 : 1})`,
                                      transformOrigin: "center",
                                    }}
                                  />
                                )}

                                {it.type === "bubble" && (
                                  <div
                                    className="bubble-item"
                                    draggable={false}
                                  >
                                    <img
                                      src={it.src}
                                      alt=""
                                      draggable={false}
                                      style={{
                                        width: "100%",
                                        height: "100%",
                                        objectFit: "contain",
                                        pointerEvents: "none",
                                        transform: `rotate(${
                                          it.rotate || 0
                                        }deg) scaleX(${
                                          it.flipX ? -1 : 1
                                        }) scaleY(${it.flipY ? -1 : 1})`,
                                        transformOrigin: "center",
                                      }}
                                    />
                                  </div>
                                )}

                                {it.type === "text" && (
                                  <div
                                    className="text-item"
                                    draggable={false}
                                    style={{ width: "100%", height: "100%" }}
                                  >
                                    {!isEdit && (
                                      <div
                                        className="text-display"
                                        style={{
                                          position: "absolute",
                                          inset: 0,
                                          padding: 6,
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          whiteSpace: "pre-wrap",
                                          wordBreak: "break-word",
                                          overflow: "hidden",
                                          textAlign: it.align || "center",
                                          fontFamily: it.fontFamily,
                                          fontWeight: it.fontWeight,
                                          fontStyle: it.fontStyle || "normal",
                                          fontSize: it.fontSize,
                                          lineHeight: 1.2,
                                          color: it.color,
                                          transform: `rotate(${
                                            it.rotate || 0
                                          }deg) scaleX(${
                                            it.flipX ? -1 : 1
                                          }) scaleY(${it.flipY ? -1 : 1})`,
                                          transformOrigin: "center",
                                          textShadow: it.outline
                                            ? "0 1px 0 #fff, 1px 0 0 #fff, 0 -1px 0 #fff, -1px 0 0 #fff, 1px 1px 0 #fff, -1px 1px 0 #fff, 1px -1px 0 #fff, -1px -1px 0 #fff"
                                            : it.shadow
                                            ? "0 3px 8px rgba(0,0,0,.35)"
                                            : "none",
                                        }}
                                      >
                                        {it.text}
                                      </div>
                                    )}
                                    {isEdit && (
                                      <textarea
                                        ref={(el) => {
                                          textRefs.current[it.id] = el;
                                        }}
                                        className="text-input"
                                        autoFocus
                                        dir="ltr"
                                        value={it.text ?? ""}
                                        onChange={(e) =>
                                          onTextChange(
                                            idx,
                                            it.id,
                                            e.target.value
                                          )
                                        }
                                        onBlur={stopEdit}
                                        style={{
                                          position: "absolute",
                                          inset: 0,
                                          padding: 6,
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          whiteSpace: "pre-wrap",
                                          wordBreak: "break-word",
                                          overflow: "hidden",
                                          textAlign: it.align || "center",
                                          fontFamily: it.fontFamily,
                                          fontWeight: it.fontWeight,
                                          fontStyle: it.fontStyle || "normal",
                                          fontSize: it.fontSize,
                                          lineHeight: 1.2,
                                          color: it.color,
                                          transform: `rotate(${
                                            it.rotate || 0
                                          }deg) scaleX(${
                                            it.flipX ? -1 : 1
                                          }) scaleY(${it.flipY ? -1 : 1})`,
                                          transformOrigin: "center",
                                          textShadow: it.outline
                                            ? "0 1px 0 #fff, 1px 0 0 #fff, 0 -1px 0 #fff, -1px 0 0 #fff, 1px 1px 0 #fff, -1px 1px 0 #fff, 1px -1px 0 #fff, -1px -1px 0 #fff"
                                            : it.shadow
                                            ? "0 3px 8px rgba(0,0,0,.35)"
                                            : "none",
                                        }}
                                      />
                                    )}
                                  </div>
                                )}
                              </Rnd>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </DndProvider>
  );
}

export default Editor;