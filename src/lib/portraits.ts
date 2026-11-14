import { crc32, deflateSync } from "node:zlib";

type RGB = [number, number, number];
type Ear = "floppy" | "pointed" | "button";

export type PortraitId =
  | "mango"
  | "mango-yard"
  | "pebble"
  | "biscuit"
  | "coco"
  | "luna"
  | "luna-home"
  | "captain";

function hex(value: string): RGB {
  const raw = value.replace("#", "");
  return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
}

class Canvas {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  set(x: number, y: number, color: RGB, alpha = 255) {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) return;
    const index = (py * this.width + px) * 4;
    const src = alpha / 255;
    const dst = this.data[index + 3] / 255;
    const out = src + dst * (1 - src);
    if (out === 0) return;
    for (let channel = 0; channel < 3; channel += 1) {
      this.data[index + channel] = Math.round(
        (color[channel] * src + this.data[index + channel] * dst * (1 - src)) / out,
      );
    }
    this.data[index + 3] = Math.round(out * 255);
  }

  gradient(top: RGB, bottom: RGB) {
    for (let y = 0; y < this.height; y += 1) {
      const t = y / (this.height - 1);
      const color: RGB = [
        Math.round(top[0] + (bottom[0] - top[0]) * t),
        Math.round(top[1] + (bottom[1] - top[1]) * t),
        Math.round(top[2] + (bottom[2] - top[2]) * t),
      ];
      for (let x = 0; x < this.width; x += 1) {
        const grain = ((x * 13 + y * 7) % 9) - 4;
        this.set(x, y, [
          Math.max(0, Math.min(255, color[0] + grain)),
          Math.max(0, Math.min(255, color[1] + grain)),
          Math.max(0, Math.min(255, color[2] + grain)),
        ]);
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: RGB) {
    const x0 = Math.floor(cx - rx - 1);
    const x1 = Math.ceil(cx + rx + 1);
    const y0 = Math.floor(cy - ry - 1);
    const y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const distance = dx * dx + dy * dy;
        if (distance <= 1) this.set(x, y, color);
        else if (distance <= 1.06) this.set(x, y, color, 90);
      }
    }
  }

  polygon(points: Array<[number, number]>, color: RGB) {
    const ys = points.map((point) => point[1]);
    const minY = Math.floor(Math.min(...ys));
    const maxY = Math.ceil(Math.max(...ys));
    for (let y = minY; y <= maxY; y += 1) {
      const xs: number[] = [];
      for (let index = 0; index < points.length; index += 1) {
        const [x1, y1] = points[index];
        const [x2, y2] = points[(index + 1) % points.length];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
          const t = (y - y1) / (y2 - y1);
          xs.push(x1 + t * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let index = 0; index + 1 < xs.length; index += 2) {
        for (let x = Math.floor(xs[index]); x <= Math.ceil(xs[index + 1]); x += 1) {
          this.set(x, y, color);
        }
      }
    }
  }

  toPng() {
    const stride = this.width * 4 + 1;
    const raw = Buffer.alloc(stride * this.height);
    for (let y = 0; y < this.height; y += 1) {
      const row = y * stride;
      raw[row] = 0;
      for (let x = 0; x < this.width; x += 1) {
        const source = (y * this.width + x) * 4;
        const dest = row + 1 + x * 4;
        raw[dest] = this.data[source];
        raw[dest + 1] = this.data[source + 1];
        raw[dest + 2] = this.data[source + 2];
        raw[dest + 3] = this.data[source + 3];
      }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.width, 0);
    ihdr.writeUInt32BE(this.height, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      pngChunk("IHDR", ihdr),
      pngChunk("IDAT", deflateSync(raw)),
      pngChunk("IEND", Buffer.alloc(0)),
    ]);
  }
}

function pngChunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])) >>> 0);
  return Buffer.concat([length, name, data, crc]);
}

function drawEars(canvas: Canvas, ear: Ear, cx: number, cy: number, color: RGB) {
  if (ear === "floppy") {
    canvas.ellipse(cx - 118, cy + 18, 52, 86, color);
    canvas.ellipse(cx + 118, cy + 18, 52, 86, color);
    return;
  }
  if (ear === "pointed") {
    canvas.polygon(
      [
        [cx - 78, cy - 18],
        [cx - 138, cy - 148],
        [cx - 28, cy - 78],
      ],
      color,
    );
    canvas.polygon(
      [
        [cx + 78, cy - 18],
        [cx + 138, cy - 148],
        [cx + 28, cy - 78],
      ],
      color,
    );
    return;
  }
  canvas.ellipse(cx - 86, cy - 96, 40, 46, color);
  canvas.ellipse(cx + 86, cy - 96, 40, 46, color);
}

function drawPortrait(spec: {
  bgTop: string;
  bgBottom: string;
  ear: Ear;
  earColor: string;
  head: string;
  snout: string;
  eye: string;
  nose: string;
  collar: string;
  body: string;
  bandana?: boolean;
}) {
  const canvas = new Canvas(640, 480);
  canvas.gradient(hex(spec.bgTop), hex(spec.bgBottom));
  const cx = 320;
  const cy = 214;
  drawEars(canvas, spec.ear, cx, cy, hex(spec.earColor));
  canvas.ellipse(cx, 390, 168, 78, hex(spec.body));
  canvas.ellipse(cx, 360, 92, 36, hex(spec.snout));
  canvas.ellipse(cx, cy, 116, 104, hex(spec.head));
  canvas.ellipse(cx, cy + 46, 62, 44, hex(spec.snout));
  canvas.ellipse(cx - 40, cy - 6, 13, 16, hex(spec.eye));
  canvas.ellipse(cx + 40, cy - 6, 13, 16, hex(spec.eye));
  canvas.ellipse(cx - 36, cy - 12, 4, 4, [255, 250, 245]);
  canvas.ellipse(cx + 44, cy - 12, 4, 4, [255, 250, 245]);
  canvas.ellipse(cx, cy + 40, 15, 11, hex(spec.nose));
  canvas.ellipse(cx, cy + 118, 74, 18, hex(spec.collar));
  canvas.ellipse(cx, cy + 108, 68, 14, hex(spec.head));
  canvas.ellipse(cx + 8, cy + 128, 9, 11, hex("#f3d48a"));
  if (spec.bandana) {
    canvas.polygon(
      [
        [cx - 34, cy + 78],
        [cx + 34, cy + 78],
        [cx, cy + 132],
      ],
      hex(spec.collar),
    );
  }
  return canvas.toPng();
}

const PORTRAITS: Record<PortraitId, Parameters<typeof drawPortrait>[0]> = {
  mango: {
    bgTop: "#f8e2b8",
    bgBottom: "#e39a55",
    ear: "floppy",
    earColor: "#c47a32",
    head: "#e8b15a",
    snout: "#f6d7a6",
    eye: "#3a2a1c",
    nose: "#6b3a24",
    collar: "#1e5c62",
    body: "#d99245",
  },
  "mango-yard": {
    bgTop: "#d7ebc4",
    bgBottom: "#7ea15a",
    ear: "floppy",
    earColor: "#c47a32",
    head: "#e8b15a",
    snout: "#f6d7a6",
    eye: "#3a2a1c",
    nose: "#6b3a24",
    collar: "#b55238",
    body: "#d99245",
    bandana: true,
  },
  pebble: {
    bgTop: "#d5dde3",
    bgBottom: "#8ea0ae",
    ear: "pointed",
    earColor: "#6d7882",
    head: "#9aa6b0",
    snout: "#e7ecef",
    eye: "#243038",
    nose: "#3d4650",
    collar: "#b55238",
    body: "#7f8c98",
  },
  biscuit: {
    bgTop: "#f6efe2",
    bgBottom: "#e4c89a",
    ear: "floppy",
    earColor: "#3d342c",
    head: "#c4844a",
    snout: "#f7f1e6",
    eye: "#2c241c",
    nose: "#2c241c",
    collar: "#8f4030",
    body: "#a87440",
  },
  coco: {
    bgTop: "#f6d5cf",
    bgBottom: "#d9897c",
    ear: "button",
    earColor: "#2a2422",
    head: "#332c2a",
    snout: "#d7a574",
    eye: "#1a1412",
    nose: "#1a1412",
    collar: "#e2b43a",
    body: "#2a2422",
  },
  luna: {
    bgTop: "#d5e4ef",
    bgBottom: "#6f93ad",
    ear: "pointed",
    earColor: "#3a2e24",
    head: "#c49255",
    snout: "#2e2722",
    eye: "#1c1612",
    nose: "#1c1612",
    collar: "#2f6a4a",
    body: "#8d6840",
  },
  "luna-home": {
    bgTop: "#efe4d4",
    bgBottom: "#c9a27a",
    ear: "pointed",
    earColor: "#3a2e24",
    head: "#c49255",
    snout: "#2e2722",
    eye: "#1c1612",
    nose: "#1c1612",
    collar: "#1e5c62",
    body: "#8d6840",
  },
  captain: {
    bgTop: "#e7f0ea",
    bgBottom: "#b7c9bc",
    ear: "floppy",
    earColor: "#efe8dc",
    head: "#f7f4ee",
    snout: "#c5c0b8",
    eye: "#3a342c",
    nose: "#6a645c",
    collar: "#243e66",
    body: "#ece6dc",
  },
};

export function renderPortrait(id: PortraitId) {
  return drawPortrait(PORTRAITS[id]);
}
