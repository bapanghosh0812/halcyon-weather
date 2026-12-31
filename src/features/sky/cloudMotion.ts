/**
 * Lets the clouds of a photograph drift: every point of the picture is moved
 * along the wind, faster overhead than near the horizon, and slowly changes
 * its shape. Before it has gone too far, a second copy half a turn behind takes
 * over in a few seconds; the rest of the time only one is seen, so no cloud
 * ever has a ghost beside it.
 */

const VERTEX = `attribute vec2 p; varying vec2 s; void main() { s = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

/** Seconds until a copy of the picture starts again from the beginning. */
export const TURN_S = 72;

const FRAGMENT = `
precision highp float;
#define TURN ${TURN_S}.
varying vec2 s;
uniform sampler2D a, b;
uniform float mixed, time, strength, horizon, mist;
uniform vec4 fit;
uniform vec2 wind;
uniform vec3 flash;
uniform float mirror;

vec3 plate(vec2 q) { return mix(texture2D(a, q).rgb, texture2D(b, q).rgb, mixed); }
float hash(vec2 q) { return fract(sin(dot(q, vec2(41.7, 289.1))) * 43758.5); }
float noise(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 q = vec2(mix(s.x, 1. - s.x, mirror), 1. - s.y) * fit.xy + fit.zw;
  // Clouds overhead are near and pass quickly; far ones at the horizon hardly move.
  float near = smoothstep(horizon + .04, horizon - .55, q.y);
  float t = time / TURN;
  float curl = sin(q.x * 9. + q.y * 5. + t * 2.) + sin(q.y * 13. - q.x * 4. - t * 1.6);
  // At the sides of the picture nothing can come in, so there the clouds only stretch.
  float side = smoothstep(0., .2, q.x) * smoothstep(1., .8, q.x);
  vec2 way = strength * (wind * (.15 + .85 * near) + vec2(.009, .008) * vec2(curl, cos(q.x * 11. - t * 2.)) * near) * vec2(side, smoothstep(0., .08, q.y));
  float turn = t + .05 * sin(q.x * 6.3 + 1.) + .05 * sin(q.y * 7.1);
  float one = fract(turn), two = fract(turn + .5);
  float over = smoothstep(.43, .57, abs(1. - 2. * one));
  vec3 c = over <= 0. ? plate(q - way * (one - .5)) : mix(plate(q - way * (one - .5)), plate(q - way * (two - .5)), over);
  if (mist > 0.) {
    vec2 m = vec2(q.x * 2.2 - time * .012 * sign(wind.x + .0001), q.y * 5.);
    float veil = noise(m) * .6 + noise(m * 2.3 + 7.) * .4;
    c = mix(c, vec3(dot(c, vec3(.33))) * 1.06 + .02, mist * strength * smoothstep(.35, .85, veil) * .5);
  }
  if (flash.z > 0.) {
    // The light is inside the cloud: thick bright parts glow, gaps stay dark.
    vec2 d = (vec2(mix(s.x, 1. - s.x, mirror), 1. - s.y) - flash.xy) * vec2(1., 1.5);
    float glow = flash.z * exp(-dot(d, d) * 7.);
    float body = dot(c, vec3(.3, .5, .2));
    c += glow * vec3(.72, .8, 1.) * (.1 + 1.9 * body) + flash.z * .05;
  }
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

export interface CloudFrame {
  mixed: number;
  time: number;
  /** 0 is the photograph itself, 1 the clouds in full motion. */
  strength: number;
  /** Shares of the picture the clouds travel before the other copy takes over. */
  wind: readonly [number, number];
  /** Where the horizon is, as a share of the picture's height. */
  horizon: number;
  mist: number;
  /** Place on the screen and strength of a lightning, 0 for none. */
  flash: readonly [number, number, number];
  mirror: boolean;
  /** Which part of the picture the screen shows: width, height, left, top, as shares. */
  fit: readonly [number, number, number, number];
}

const NAMES = ['a', 'b', 'mixed', 'time', 'strength', 'horizon', 'mist', 'fit', 'wind', 'flash', 'mirror'] as const;

export class CloudMotion {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext;
  private readonly at: Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  private readonly textures: WebGLTexture[] = [];
  lost = false;

  constructor(canvas: HTMLCanvasElement, onLost: () => void) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
    if (!gl) throw new Error('WebGL is not available');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', () => {
      this.lost = true;
      onLost();
    });
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('No shader');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, 'p');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'The shader does not link');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.at = Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(program, name)])) as typeof this.at;
    for (const unit of [0, 1]) {
      const texture = gl.createTexture();
      if (!texture) throw new Error('No texture');
      this.textures.push(texture);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.uniform1i(this.at.a, 0);
    gl.uniform1i(this.at.b, 1);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  }

  /** Hands a photograph to the graphics chip, no larger than the moving sky is drawn. */
  async load(unit: 0 | 1, picture: HTMLImageElement, width: number): Promise<void> {
    const bitmap = await createImageBitmap(picture, { resizeWidth: Math.min(width, picture.naturalWidth), resizeQuality: 'high' });
    const { gl } = this;
    if (!this.lost) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[unit]!);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap);
    }
    bitmap.close();
  }

  resize(width: number, height: number): void {
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.gl.viewport(0, 0, width, height);
  }

  draw(frame: CloudFrame): void {
    if (this.lost) return;
    const { gl, at } = this;
    gl.uniform1f(at.mixed, frame.mixed);
    gl.uniform1f(at.time, frame.time);
    gl.uniform1f(at.strength, frame.strength);
    gl.uniform1f(at.horizon, frame.horizon);
    gl.uniform1f(at.mist, frame.mist);
    gl.uniform1f(at.mirror, frame.mirror ? 1 : 0);
    gl.uniform4f(at.fit, ...frame.fit);
    gl.uniform2f(at.wind, ...frame.wind);
    gl.uniform3f(at.flash, ...frame.flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  destroy(): void {
    if (!this.lost) this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.lost = true;
  }
}
