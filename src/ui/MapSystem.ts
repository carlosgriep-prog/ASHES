export type MarkerType = "place" | "danger" | "base" | "resource";
export interface Marker {
  id: number;
  x: number;
  z: number;
  name: string;
  type: MarkerType;
}

const ICONS: Record<MarkerType, string> = {
  place: "📍",
  danger: "⚠️",
  base: "🏠",
  resource: "⭐",
};
const STRUCT_ICONS: Record<string, string> = {
  ruin: "🏛️",
  camp: "⛺",
  shrine: "✨",
};
const KEY = "aotf.map.v1";
const CELL = 6,
  RADIUS = 6; // células de 6 m, raio de 36 m
const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string)
  );
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const cellKey = (cx: number, cz: number) =>
  (cx + 50000) * 100000 + (cz + 50000);

export interface MapOptions {
  canvas: HTMLCanvasElement;
  listEl: HTMLElement;
  typeSel: HTMLSelectElement;
  centerBtn: HTMLElement;
  height: (x: number, z: number) => number;
  structures: (
    x0: number,
    x1: number,
    z0: number,
    z1: number
  ) => { x: number; z: number; kind: string }[];
  player: () => { x: number; z: number; yaw: number };
  onMarker?: () => void;
  biomeColor?: (x: number, z: number) => [number, number, number];
}

export class MapSystem {
  readonly revealed = new Set<number>();
  markers: Marker[] = [];
  private nextId = 1;
  private zoom = 1.2;
  private follow = true;
  private cx = 0;
  private cz = 0;
  private ctx: CanvasRenderingContext2D;
  private colors = new Map<number, string>();
  private lastCell = "";
  private dirty = true;
  private dirtySave = false;
  private visible = false;
  private saveT = 0;
  private drawT = 0;
  private drag: {
    x: number;
    y: number;
    moved: number;
    cx: number;
    cz: number;
  } | null = null;

  constructor(private o: MapOptions) {
    this.ctx = o.canvas.getContext("2d")!;
    this.load();
    const c = o.canvas;
    c.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      this.drag = {
        x: e.clientX,
        y: e.clientY,
        moved: 0,
        cx: this.cx,
        cz: this.cz,
      };
    });
    window.addEventListener("mousemove", (e) => {
      const d = this.drag;
      if (!d) return;
      const dx = e.clientX - d.x,
        dy = e.clientY - d.y;
      d.moved = Math.max(d.moved, Math.hypot(dx, dy));
      if (d.moved > 4) {
        const k = c.width / c.getBoundingClientRect().width;
        this.follow = false;
        this.cx = d.cx - (dx * k) / this.zoom;
        this.cz = d.cz - (dy * k) / this.zoom;
        this.dirty = true;
      }
    });
    window.addEventListener("mouseup", (e) => {
      const d = this.drag;
      this.drag = null;
      if (d && e.button === 0 && d.moved <= 4 && e.target === c) this.addAt(e);
    });
    c.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom = clamp(this.zoom * (e.deltaY < 0 ? 1.15 : 0.87), 0.5, 5);
        this.dirty = true;
      },
      { passive: false }
    );
    c.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const w = this.toWorld(e);
      let best: Marker | null = null,
        bd = 14 / this.zoom;
      for (const m of this.markers) {
        const d = Math.hypot(m.x - w.x, m.z - w.z);
        if (d < bd) {
          bd = d;
          best = m;
        }
      }
      if (best) this.removeMarker(best.id);
    });
    o.centerBtn.addEventListener("click", () => {
      this.follow = true;
      this.dirty = true;
    });
    o.listEl.addEventListener("click", (e) => {
      const t = (e.target as HTMLElement).closest(
        "[data-c],[data-r],[data-d]"
      ) as HTMLElement | null;
      if (!t) return;
      if (t.dataset.c) {
        const m = this.markers.find((x) => x.id === Number(t.dataset.c));
        if (m) {
          this.follow = false;
          this.cx = m.x;
          this.cz = m.z;
          this.dirty = true;
        }
      } else if (t.dataset.d) this.removeMarker(Number(t.dataset.d));
      else if (t.dataset.r) {
        const m = this.markers.find((x) => x.id === Number(t.dataset.r));
        if (m) {
          const n = window.prompt("Novo nome:", m.name);
          if (n && n.trim()) {
            m.name = n.trim().slice(0, 40);
            this.renderList();
            this.dirty = true;
            this.save();
          }
        }
      }
    });
    window.addEventListener("beforeunload", () => this.save());
  }

  private toWorld(e: MouseEvent): { x: number; z: number } {
    const c = this.o.canvas,
      r = c.getBoundingClientRect();
    const sx = (e.clientX - r.left) * (c.width / r.width),
      sy = (e.clientY - r.top) * (c.height / r.height);
    return {
      x: this.cx + (sx - c.width / 2) / this.zoom,
      z: this.cz + (sy - c.height / 2) / this.zoom,
    };
  }

  private addAt(e: MouseEvent): void {
    const w = this.toWorld(e);
    const type = this.o.typeSel.value as MarkerType;
    const def = `Local ${this.nextId}`;
    const name = window.prompt("Nome do local:", def);
    if (name === null) return;
    this.markers.push({
      id: this.nextId++,
      x: w.x,
      z: w.z,
      name: name.trim().slice(0, 40) || def,
      type,
    });
    this.renderList();
    this.dirty = true;
    this.save();
    this.o.onMarker?.();
  }

  private removeMarker(id: number): void {
    this.markers = this.markers.filter((m) => m.id !== id);
    this.renderList();
    this.dirty = true;
    this.save();
  }

  /** Revela o terreno ao redor do jogador (chamar todo frame; só trabalha ao mudar de célula). */
  reveal(px: number, pz: number): void {
    const cx = Math.floor(px / CELL),
      cz = Math.floor(pz / CELL);
    const k = `${cx},${cz}`;
    if (k === this.lastCell) return;
    this.lastCell = k;
    let added = false;
    for (let dz = -RADIUS; dz <= RADIUS; dz++) {
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        if (dx * dx + dz * dz > RADIUS * RADIUS) continue;
        const key = cellKey(cx + dx, cz + dz);
        if (!this.revealed.has(key)) {
          this.revealed.add(key);
          added = true;
        }
      }
    }
    if (added) {
      this.dirty = true;
      this.dirtySave = true;
    }
  }

  tick(dt: number): void {
    this.saveT += dt;
    if (this.dirtySave && this.saveT > 8) this.save();
    if (this.visible) {
      this.drawT += dt;
      if (this.dirty || this.drawT > 0.25) {
        this.draw();
        this.dirty = false;
        this.drawT = 0;
      }
    }
  }

  open(): void {
    this.visible = true;
    this.follow = true;
    this.dirty = true;
    this.renderList();
    this.draw();
  }
  close(): void {
    this.visible = false;
    this.save();
  }

  private colorAt(x: number, z: number): string {
    const h = this.o.height(x, z);
    const slope = this.o.height(x + CELL, z + CELL) - h;
    const t = clamp((h + 8) / 22, 0, 1);
    const shade = (0.72 + 0.5 * t) * (1 - clamp(slope * 0.04, -0.25, 0.25));
    const b = this.o.biomeColor ? this.o.biomeColor(x, z) : [90, 100, 70];
    return `rgb(${Math.round(Math.min(255, b[0] * shade))},${Math.round(
      Math.min(255, b[1] * shade)
    )},${Math.round(Math.min(255, b[2] * shade))})`;
  }

  draw(): void {
    const { ctx } = this,
      c = this.o.canvas,
      W = c.width,
      H = c.height;
    const p = this.o.player();
    if (this.follow) {
      this.cx = p.x;
      this.cz = p.z;
    }
    const s = this.zoom;
    ctx.fillStyle = "#050507";
    ctx.fillRect(0, 0, W, H);

    const halfW = W / 2 / s,
      halfH = H / 2 / s;
    const c0 = Math.floor((this.cx - halfW) / CELL),
      c1 = Math.floor((this.cx + halfW) / CELL);
    const r0 = Math.floor((this.cz - halfH) / CELL),
      r1 = Math.floor((this.cz + halfH) / CELL);
    const size = Math.ceil(CELL * s) + 1;
    for (let r = r0; r <= r1; r++) {
      for (let col = c0; col <= c1; col++) {
        const key = cellKey(col, r);
        if (!this.revealed.has(key)) continue;
        let color = this.colors.get(key);
        if (!color) {
          color = this.colorAt((col + 0.5) * CELL, (r + 0.5) * CELL);
          this.colors.set(key, color);
        }
        ctx.fillStyle = color;
        ctx.fillRect(
          W / 2 + (col * CELL - this.cx) * s,
          H / 2 + (r * CELL - this.cz) * s,
          size,
          size
        );
      }
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '18px "Segoe UI Emoji", sans-serif';
    for (const st of this.o.structures(
      this.cx - halfW,
      this.cx + halfW,
      this.cz - halfH,
      this.cz + halfH
    )) {
      if (
        !this.revealed.has(
          cellKey(Math.floor(st.x / CELL), Math.floor(st.z / CELL))
        )
      )
        continue;
      ctx.fillText(
        STRUCT_ICONS[st.kind] ?? "❔",
        W / 2 + (st.x - this.cx) * s,
        H / 2 + (st.z - this.cz) * s
      );
    }
    for (const m of this.markers) {
      const sx = W / 2 + (m.x - this.cx) * s,
        sy = H / 2 + (m.z - this.cz) * s;
      ctx.font = '20px "Segoe UI Emoji", sans-serif';
      ctx.fillText(ICONS[m.type], sx, sy);
      ctx.font = "12px Georgia, serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#000";
      ctx.strokeText(m.name, sx, sy + 18);
      ctx.fillStyle = "#f0e0b0";
      ctx.fillText(m.name, sx, sy + 18);
    }

    ctx.save();
    ctx.translate(W / 2 + (p.x - this.cx) * s, H / 2 + (p.z - this.cz) * s);
    ctx.rotate(Math.atan2(-Math.cos(p.yaw), -Math.sin(p.yaw)));
    ctx.fillStyle = "#ffd24a";
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-8, 7);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-8, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.font = "13px Georgia, serif";
    ctx.fillStyle = "#c9b88a";
    ctx.fillText("N", W / 2, 14);
    ctx.textAlign = "left";
    ctx.fillText(
      `x ${Math.round(p.x)}  z ${Math.round(p.z)}  ·  zoom ${s.toFixed(1)}x`,
      10,
      H - 12
    );
  }
  drawMini(c: HTMLCanvasElement): void {
    const ctx =
      this.ctx === undefined ? c.getContext("2d")! : c.getContext("2d")!;
    const W = c.width,
      H = c.height,
      s = 2.2;
    const p = this.o.player();
    ctx.fillStyle = "#050507";
    ctx.fillRect(0, 0, W, H);
    const half = W / 2 / s;
    const c0 = Math.floor((p.x - half) / CELL),
      c1 = Math.floor((p.x + half) / CELL);
    const r0 = Math.floor((p.z - half) / CELL),
      r1 = Math.floor((p.z + half) / CELL);
    const size = Math.ceil(CELL * s) + 1;
    for (let r = r0; r <= r1; r++) {
      for (let col = c0; col <= c1; col++) {
        const key = cellKey(col, r);
        if (!this.revealed.has(key)) continue;
        let color = this.colors.get(key);
        if (!color) {
          color = this.colorAt((col + 0.5) * CELL, (r + 0.5) * CELL);
          this.colors.set(key, color);
        }
        ctx.fillStyle = color;
        ctx.fillRect(
          W / 2 + (col * CELL - p.x) * s,
          H / 2 + (r * CELL - p.z) * s,
          size,
          size
        );
      }
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '13px "Segoe UI Emoji", sans-serif';
    for (const st of this.o.structures(
      p.x - half,
      p.x + half,
      p.z - half,
      p.z + half
    )) {
      if (
        !this.revealed.has(
          cellKey(Math.floor(st.x / CELL), Math.floor(st.z / CELL))
        )
      )
        continue;
      ctx.fillText(
        STRUCT_ICONS[st.kind] ?? "❔",
        W / 2 + (st.x - p.x) * s,
        H / 2 + (st.z - p.z) * s
      );
    }
    for (const m of this.markers)
      ctx.fillText(
        ICONS[m.type],
        W / 2 + (m.x - p.x) * s,
        H / 2 + (m.z - p.z) * s
      );
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(Math.atan2(-Math.cos(p.yaw), -Math.sin(p.yaw)));
    ctx.fillStyle = "#ffd24a";
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-6, 5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  renderList(): void {
    this.o.listEl.innerHTML =
      this.markers.length === 0
        ? '<div style="opacity:.5">Nenhum local salvo. Clique no mapa para marcar.</div>'
        : this.markers
            .map(
              (m) =>
                `<div class="mk"><span data-c="${m.id}">${ICONS[m.type]} ${esc(
                  m.name
                )}</span><i data-r="${m.id}">✎</i><i data-d="${
                  m.id
                }">✕</i></div>`
            )
            .join("");
  }

  private save(): void {
    this.saveT = 0;
    this.dirtySave = false;
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ revealed: [...this.revealed], markers: this.markers })
      );
    } catch {
      /* sem armazenamento */
    }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (Array.isArray(d.revealed))
        for (const k of d.revealed)
          if (typeof k === "number") this.revealed.add(k);
      if (Array.isArray(d.markers)) {
        this.markers = d.markers.filter(
          (m: Marker) =>
            m &&
            typeof m.x === "number" &&
            typeof m.z === "number" &&
            typeof m.name === "string" &&
            m.type in ICONS
        );
        this.nextId = this.markers.reduce((a, m) => Math.max(a, m.id), 0) + 1;
      }
    } catch {
      /* dados corrompidos: ignora */
    }
  }
}
