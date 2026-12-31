import type { CustomLayerInterface, Map as MapLibre } from 'maplibre-gl';
import type { Field } from './field.ts';

/**
 * Paints a field over the map on the graphics chip. The strength itself is
 * smoothed and blended between two moments, and only then turned into colour,
 * so rain has clean, soft edges at street level and flows from one picture to
 * the next instead of flickering.
 */

const VERTEX = `#version 300 es
out vec2 at;
void main() {
  at = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_from, u_to, u_colours;
uniform vec4 u_fromBox, u_toBox;
uniform vec2 u_fromSize, u_toSize, u_fade;
uniform float u_mix, u_opacity;
in vec2 at;
out vec4 colour;

// A cubic B-spline through four reads of the already blended texture.
vec2 soft(sampler2D field, vec2 uv, vec2 size) {
  vec2 p = uv * size - 0.5;
  vec2 f = fract(p);
  p -= f;
  vec2 g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0;
  vec2 w1 = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f);
  vec2 w2 = 2.0 / 3.0 - 0.5 * g * g * (2.0 - g);
  vec2 w3 = f * f * f / 6.0;
  vec2 s0 = w0 + w1, s1 = w2 + w3;
  vec2 a = (p - 0.5 + w1 / s0) / size, b = (p + 1.5 + w3 / s1) / size;
  return mix(mix(texture(field, b).rg, texture(field, vec2(a.x, b.y)).rg, s0.x),
             mix(texture(field, vec2(b.x, a.y)).rg, texture(field, a).rg, s0.x), s0.y);
}

vec3 read(sampler2D field, vec4 box, vec2 size, float fade) {
  vec2 uv = mix(box.xy, box.zw, vec2(at.x, 1.0 - at.y));
  vec2 edge = min(uv, 1.0 - uv);
  float inside = min(edge.x, edge.y);
  if (inside <= 0.0) return vec3(0.0);
  return vec3(soft(field, uv, size), fade > 0.0 ? smoothstep(0.0, fade, inside) : 1.0);
}

vec4 paint(vec2 field) {
  float level = (field.r * 255.0 + 0.5) / 512.0;
  vec4 plain = texture(u_colours, vec2(level, 0.5));
  vec4 snow = texture(u_colours, vec2(level + 0.5, 0.5));
  vec4 c = mix(plain, snow, field.r > 0.0 ? clamp(field.g / field.r, 0.0, 1.0) : 0.0);
  return vec4(c.rgb * c.a, c.a);
}

void main() {
  vec3 a = read(u_from, u_fromBox, u_fromSize, u_fade.x);
  vec3 b = read(u_to, u_toBox, u_toSize, u_fade.y);
  // Where only one of the two has data, that one fades instead of being mixed with nothing.
  vec2 field = a.z > 0.0 && b.z > 0.0 ? mix(a.xy, b.xy, u_mix) : a.z > 0.0 ? a.xy : b.xy;
  colour = paint(field) * mix(a.z, b.z, u_mix) * u_opacity;
}`;

const UNIFORMS = ['u_from', 'u_to', 'u_colours', 'u_fromBox', 'u_toBox', 'u_fromSize', 'u_toSize', 'u_fade', 'u_mix', 'u_opacity'] as const;

interface Slot {
  texture: WebGLTexture;
  field: Field | null;
}

export class FieldLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map: MapLibre | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vertices: WebGLVertexArrayObject | null = null;
  private places = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  private slots: [Slot, Slot] | null = null;
  private colours: { texture: WebGLTexture; data: Uint8Array | null } | null = null;
  private wanted: Uint8Array;
  private from: Field | null = null;
  private to: Field | null = null;
  private began = 0;
  private lasts = 0;
  private opacity: number;

  constructor(colours: Uint8Array, opacity: number, id = 'weather') {
    this.id = id;
    this.wanted = colours;
    this.opacity = opacity;
  }

  onAdd(map: MapLibre, gl: WebGL2RenderingContext): void {
    this.map = map;
    this.gl = gl;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    this.program = program;
    this.vertices = gl.createVertexArray();
    for (const name of UNIFORMS) this.places[name] = gl.getUniformLocation(program, name);
    const texture = () => {
      const made = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, made);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
      return made;
    };
    this.slots = [
      { texture: texture(), field: null },
      { texture: texture(), field: null },
    ];
    this.colours = { texture: texture(), data: null };
  }

  onRemove(): void {
    const { gl } = this;
    if (gl && this.program) {
      gl.deleteProgram(this.program);
      gl.deleteVertexArray(this.vertices);
      for (const slot of this.slots ?? []) gl.deleteTexture(slot.texture);
      if (this.colours) gl.deleteTexture(this.colours.texture);
    }
    this.program = this.gl = this.map = this.slots = this.colours = null;
  }

  /** Another layer: what is on screen means nothing in its colours, so it goes. */
  setColours(colours: Uint8Array): void {
    this.wanted = colours;
    this.from = this.to = null;
    this.map?.triggerRepaint();
  }

  /** The field on screen, or on its way there. */
  get showing(): Field | null {
    return this.to;
  }

  /** Flows from what is on screen to another field in `ms`; null clears the map. */
  show(field: Field | null, ms: number): void {
    const done = this.lasts ? (performance.now() - this.began) / this.lasts : 1;
    this.from = done < 0.4 ? this.from : this.to;
    this.to = field;
    this.began = performance.now();
    this.lasts = ms;
    this.map?.triggerRepaint();
  }

  /** Puts a field on the chip, in the slot that is not needed for the other one. */
  private slotOf(field: Field, other: Field | null): Slot {
    const gl = this.gl as WebGL2RenderingContext;
    const slots = this.slots as [Slot, Slot];
    const here = slots.find((slot) => slot.field === field);
    if (here) return here;
    const slot = slots[0].field && slots[0].field === other ? slots[1] : slots[0];
    slot.field = field;
    gl.bindTexture(gl.TEXTURE_2D, slot.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, field.width, field.height, 0, gl.RG, gl.UNSIGNED_BYTE, field.data);
    return slot;
  }

  render(gl: WebGL2RenderingContext): void {
    const { map, program, colours } = this;
    if (!map || !program || !this.slots || !colours) return;
    const passed = this.lasts ? Math.min(1, (performance.now() - this.began) / this.lasts) : 1;
    // One field alone fades in or out by itself.
    const from = passed < 1 ? this.from : this.to;
    const { to } = this;
    const [a, b] = [from ?? to, to ?? from];
    if (!a || !b) return;
    const strength = from && to ? 1 : to ? passed : 1 - passed;
    if (strength > 0) {
      gl.activeTexture(gl.TEXTURE0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (colours.data !== this.wanted) {
        gl.bindTexture(gl.TEXTURE_2D, colours.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.wanted);
        colours.data = this.wanted;
      }
      const slots = [this.slotOf(a, b), this.slotOf(b, a)] as const;
      gl.useProgram(program);
      gl.bindVertexArray(this.vertices);
      const box = this.screen(map);
      [slots[0].texture, slots[1].texture, colours.texture].forEach((texture, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(this.places[UNIFORMS[unit]!], unit);
      });
      const place = (name: 'u_fromBox' | 'u_toBox', f: Field) => {
        // The same world lies side by side at small scales; the copy nearest to the view is the one to show.
        const turn = Math.round((box.west + box.east) / 2 - (f.west + f.east) / 2);
        const [w, h] = [f.east - f.west, f.south - f.north];
        gl.uniform4f(this.places[name], (box.west - turn - f.west) / w, (box.north - f.north) / h, (box.east - turn - f.west) / w, (box.south - f.north) / h);
      };
      place('u_fromBox', a);
      place('u_toBox', b);
      gl.uniform2f(this.places.u_fromSize, a.width, a.height);
      gl.uniform2f(this.places.u_toSize, b.width, b.height);
      gl.uniform2f(this.places.u_fade, a.fade, b.fade);
      gl.uniform1f(this.places.u_mix, passed);
      gl.uniform1f(this.places.u_opacity, strength * this.opacity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }
    if (passed < 1) map.triggerRepaint();
  }

  /** The part of the world square on screen. The map never turns or tilts, so two corners say it all. */
  private screen(map: MapLibre): { west: number; north: number; east: number; south: number } {
    const { clientWidth, clientHeight } = map.getContainer();
    return worldBox(map, clientWidth, clientHeight);
  }
}

export function worldBox(map: MapLibre, width: number, height: number): { west: number; north: number; east: number; south: number } {
  const world = (point: [number, number]) => {
    const { lng, lat } = map.unproject(point);
    return { x: (lng + 180) / 360, y: (1 - Math.asinh(Math.tan((Math.max(-85.06, Math.min(85.06, lat)) * Math.PI) / 180)) / Math.PI) / 2 };
  };
  const [nw, se] = [world([0, 0]), world([width, height])];
  return { west: nw.x, north: nw.y, east: se.x < nw.x ? se.x + 1 : se.x, south: se.y };
}
