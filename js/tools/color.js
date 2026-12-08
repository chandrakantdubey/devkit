import {
  h,
  button,
  toolbar,
  toolHeader,
  fieldInput,
  createStatus,
  copyButton,
  debounce,
  disposeAll,
  markInvalid,
} from "../ui.js";

export const id = "color";
export const label = "Color";
export const title = "Color";
export const description = "Convert HEX, RGB, and HSL colors.";
export const SAMPLE_COLOR = "#1f6b45";

function trimNumber(value) {
  return String(Math.round(value * 1000) / 1000);
}

function parseNumberToken(token) {
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(token)) return null;
  const value = Number(token);
  return Number.isFinite(value) ? value : null;
}

function parseChannel(token) {
  const percent = token.endsWith("%");
  const value = parseNumberToken(percent ? token.slice(0, -1) : token);
  if (value == null) return null;
  if (percent) {
    if (value < 0 || value > 100) return null;
    return Math.round((value / 100) * 255);
  }
  if (!Number.isInteger(value) || value < 0 || value > 255) return null;
  return value;
}

function parseAlpha(token) {
  if (token == null) return 1;
  const percent = token.endsWith("%");
  const value = parseNumberToken(percent ? token.slice(0, -1) : token);
  if (value == null) return null;
  const alpha = percent ? value / 100 : value;
  if (alpha < 0 || alpha > 1) return null;
  return alpha;
}

function parseHex(input) {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(input);
  if (!match) return null;
  let hex = match[1];
  if (hex.length <= 4) hex = [...hex].map((char) => char + char).join("");
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
    a: hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1,
  };
}

function parseRgb(input) {
  const match = /^rgba?\(\s*([+-]?[\d.]+%?)\s*(?:,|\s)\s*([+-]?[\d.]+%?)\s*(?:,|\s)\s*([+-]?[\d.]+%?)(?:\s*(?:,|\/)\s*([+-]?[\d.]+%?))?\s*\)$/i.exec(input);
  if (!match) return null;
  const channels = match.slice(1, 4).map(parseChannel);
  if (channels.some((channel) => channel == null)) return null;
  const alpha = parseAlpha(match[4]);
  if (alpha == null) return null;
  return { r: channels[0], g: channels[1], b: channels[2], a: alpha };
}

function parseHsl(input) {
  const match = /^hsla?\(\s*([+-]?[\d.]+)(?:deg)?\s*(?:,|\s)\s*([+-]?[\d.]+)%\s*(?:,|\s)\s*([+-]?[\d.]+)%(?:\s*(?:,|\/)\s*([+-]?[\d.]+%?))?\s*\)$/i.exec(input);
  if (!match) return null;
  const hue = parseNumberToken(match[1]);
  const saturation = parseNumberToken(match[2]);
  const lightness = parseNumberToken(match[3]);
  const alpha = parseAlpha(match[4]);
  if (hue == null || saturation == null || lightness == null || alpha == null) return null;
  if (saturation < 0 || saturation > 100 || lightness < 0 || lightness > 100) return null;
  return { ...hslToRgb(hue, saturation, lightness), a: alpha };
}

function hslToRgb(hue, saturation, lightness) {
  const h = ((hue % 360) + 360) % 360;
  const s = saturation / 100;
  const l = lightness / 100;
  if (s === 0) {
    const value = Math.round(l * 255);
    return { r: value, g: value, b: value };
  }
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hp < 1) { r1 = c; g1 = x; }
  else if (hp < 2) { r1 = x; g1 = c; }
  else if (hp < 3) { g1 = c; b1 = x; }
  else if (hp < 4) { g1 = x; b1 = c; }
  else if (hp < 5) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  const m = l - c / 2;
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function rgbToHsl(r, g, b) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === red) h = (green - blue) / d + (green < blue ? 6 : 0);
  else if (max === green) h = (blue - red) / d + 2;
  else h = (red - green) / d + 4;
  return { h: h * 60, s, l };
}

function toHex({ r, g, b, a }) {
  const body = [r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("");
  if (a >= 0.999) return `#${body}`;
  return `#${body}${Math.round(a * 255).toString(16).padStart(2, "0")}`;
}

function formatRgb({ r, g, b, a }) {
  if (a >= 0.999) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${trimNumber(a)})`;
}

function formatHsl({ r, g, b, a }) {
  const hsl = rgbToHsl(r, g, b);
  const h = Math.round(hsl.h) % 360;
  const s = Math.round(hsl.s * 100);
  const l = Math.round(hsl.l * 100);
  if (a >= 0.999) return `hsl(${h}, ${s}%, ${l}%)`;
  return `hsla(${h}, ${s}%, ${l}%, ${trimNumber(a)})`;
}

const COLOR_ERROR = "Use HEX (#1f6b45), RGB (rgb(31, 107, 69)), or HSL (hsl(152, 55%, 27%)).";

export function convertColor(input) {
  if (typeof input !== "string") return { ok: false, error: "Input must be text." };
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, empty: true, error: "Enter a HEX, RGB, or HSL color." };
  const parsed = parseHex(trimmed) || parseRgb(trimmed) || parseHsl(trimmed);
  if (!parsed) return { ok: false, error: COLOR_ERROR };
  return {
    ok: true,
    ...parsed,
    hex: toHex(parsed),
    rgb: formatRgb(parsed),
    hsl: formatHsl(parsed),
  };
}

function paint(canvas, hex) {
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!hex) {
    canvas.setAttribute("aria-label", "No color");
    return;
  }
  context.fillStyle = hex;
  context.fillRect(0, 0, canvas.width, canvas.height);
  canvas.setAttribute("aria-label", `Swatch of ${hex}`);
}

export function mount(container, ctx) {
  const bag = [];
  const status = createStatus("color-status");
  const hex = fieldInput({ id: "color-hex", label: "HEX" });
  const rgb = fieldInput({ id: "color-rgb", label: "RGB" });
  const hsl = fieldInput({ id: "color-hsl", label: "HSL" });
  const fields = { hex, rgb, hsl };
  const canvas = h("canvas", {
    class: "swatch",
    width: "160",
    height: "48",
    role: "img",
    "aria-label": "No color",
  });
  hex.input.setAttribute("aria-describedby", "color-status");

  function setFieldValidity(source, invalid) {
    for (const name of Object.keys(fields)) {
      markInvalid(fields[name].input, invalid && name === source, "color-status");
    }
  }

  function apply(source) {
    const result = convertColor(fields[source].input.value);
    if (!result.ok) {
      paint(canvas, null);
      setFieldValidity(source, !result.empty);
      status.set(result.error, result.empty ? "neutral" : "error");
      return;
    }
    setFieldValidity(source, false);
    if (source !== "hex") hex.input.value = result.hex;
    if (source !== "rgb") rgb.input.value = result.rgb;
    if (source !== "hsl") hsl.input.value = result.hsl;
    paint(canvas, result.hex);
    status.set(`${result.hex} · ${result.rgb} · ${result.hsl}`, "ok");
  }

  function normalize(source) {
    const result = convertColor(fields[source].input.value);
    if (result.ok) fields[source].input.value = result[source];
  }

  const schedules = [];
  for (const source of Object.keys(fields)) {
    const schedule = debounce(() => apply(source), 80, bag);
    schedules.push(schedule);
    fields[source].input.addEventListener("input", schedule);
    fields[source].input.addEventListener("blur", () => normalize(source));
    bag.push(() => fields[source].input.removeEventListener("input", schedule));
  }

  function cancelLive() {
    for (const schedule of schedules) schedule.cancel();
  }

  function load(value) {
    cancelLive();
    const result = convertColor(value);
    if (!result.ok) {
      setFieldValidity("hex", true);
      status.set(result.error, "error");
      return;
    }
    setFieldValidity("hex", false);
    hex.input.value = result.hex;
    rgb.input.value = result.rgb;
    hsl.input.value = result.hsl;
    paint(canvas, result.hex);
    status.set(`${result.hex} · ${result.rgb} · ${result.hsl}`, "ok");
  }

  const view = h("article", { class: "tool", "aria-labelledby": "tool-title" }, [
    toolHeader({ index: ctx.index, id, title, description }),
    toolbar([
      button("Sample", { onClick: () => load(SAMPLE_COLOR) }),
      button("Clear", {
        onClick: () => {
          cancelLive();
          hex.input.value = "";
          rgb.input.value = "";
          hsl.input.value = "";
          paint(canvas, null);
          setFieldValidity("hex", false);
          status.set("Enter a HEX, RGB, or HSL color.");
          hex.input.focus();
        },
      }),
    ]),
    h("p", { class: "hint", text: "Accepts #RGB, #RRGGBB, rgb(), and hsl(). Named colors such as “red” are not converted. Alpha is kept when it is present." }),
    canvas,
    h("div", { class: "stack" }, [hex.wrap, rgb.wrap, hsl.wrap]),
    h("div", { class: "tool-foot" }, [
      status.el,
      copyButton(() => {
        if (!hex.input.value || !rgb.input.value || !hsl.input.value) return "";
        return `${hex.input.value}  ${rgb.input.value}  ${hsl.input.value}`;
      }, status),
    ]),
  ]);

  container.replaceChildren(view);
  status.set("Enter a HEX, RGB, or HSL color.");
  return disposeAll(bag);
}
