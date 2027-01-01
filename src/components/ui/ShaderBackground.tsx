import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

interface ShaderBackgroundProps {
  className?: string;
  intensity?: number;
  isRaining?: boolean;
}

const VERT_SRC = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

// Smooth organic domain-warped mesh shader (inspired by shaders.com gradients)
const FRAG_SRC = `
  precision mediump float;
  uniform vec2 u_resolution;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform float u_rain;

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
    float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
    float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);

    float t = u_time * 0.16;
    vec2 mouseShift = (u_mouse - 0.5) * 0.35;
    p += mouseShift;

    // Domain warping
    vec2 q = vec2(fbm(p + vec2(0.0, 0.0) + t * 0.5), fbm(p + vec2(5.2, 1.3) - t * 0.4));
    vec2 r = vec2(fbm(p + 2.4 * q + vec2(1.7, 9.2) + t * 0.35), fbm(p + 2.4 * q + vec2(8.3, 2.8) + t * 0.28));
    float f = fbm(p + 1.9 * r);

    // Obsidian base + Namma Metro Purple / Green / Cyan / Amber aurora palette
    vec3 colBase = vec3(0.022, 0.026, 0.045);
    vec3 colPurple = vec3(0.39, 0.14, 0.72);
    vec3 colEmerald = mix(vec3(0.04, 0.48, 0.36), vec3(0.07, 0.35, 0.64), u_rain);
    vec3 colAmber = mix(vec3(0.75, 0.34, 0.08), vec3(0.18, 0.48, 0.78), u_rain);

    vec3 col = mix(colBase, colPurple, smoothstep(0.18, 0.85, f) * 0.55);
    col = mix(col, colEmerald, smoothstep(0.25, 0.9, r.x) * 0.42);
    col = mix(col, colAmber, smoothstep(0.55, 1.0, r.y * q.x) * 0.28);

    // Soft top vignette so content glows in center-top and fades seamlessly to obsidian
    float topGlow = smoothstep(1.25, 0.05, length(uv - vec2(0.5, 0.22)));
    col = mix(colBase, col, 0.45 + 0.55 * topGlow);

    float bottomFade = smoothstep(0.0, 0.38, uv.y);
    col = mix(vec3(0.02, 0.024, 0.039), col, bottomFade);

    // Subtle film grain
    float grain = (fract(sin(dot(gl_FragCoord.xy + fract(u_time) * 100.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.028;
    col += grain;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function ShaderBackground({ className, intensity = 1, isRaining = false }: ShaderBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglOk, setWebglOk] = useState(true);
  const rainRef = useRef(isRaining ? 1 : 0);

  useEffect(() => {
    rainRef.current = isRaining ? 1 : 0;
  }, [isRaining]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Respect reduced motion preference to save GPU/battery
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setWebglOk(false);
      return;
    }

    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) {
      setWebglOk(false);
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vert = compile(gl.VERTEX_SHADER, VERT_SRC);
    const frag = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vert || !frag) {
      setWebglOk(false);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setWebglOk(false);
      return;
    }
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglOk(false);
      return;
    }

    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const resLoc = gl.getUniformLocation(program, 'u_resolution');
    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const mouseLoc = gl.getUniformLocation(program, 'u_mouse');
    const rainLoc = gl.getUniformLocation(program, 'u_rain');

    const mouse = { x: 0.5, y: 0.4, tx: 0.5, ty: 0.4 };
    let currentRain = rainRef.current;

    const handleMove = (e: PointerEvent) => {
      mouse.tx = e.clientX / Math.max(1, window.innerWidth);
      mouse.ty = 1 - e.clientY / Math.max(1, window.innerHeight);
    };
    window.addEventListener('pointermove', handleMove, { passive: true });

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      // Render at modest resolution for ultra-smooth silky blur + 60fps
      const scale = 0.65;
      canvas.width = Math.max(320, Math.floor(w * scale));
      canvas.height = Math.max(200, Math.floor(h * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let isVisible = true;
    let isTabActive = !document.hidden;
    const start = performance.now();

    const shouldRun = () => isVisible && isTabActive;

    const render = (now: number) => {
      if (!shouldRun()) {
        rafId = 0;
        return;
      }
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      currentRain += (rainRef.current - currentRain) * 0.03;

      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, (now - start) / 1000);
      gl.uniform2f(mouseLoc, mouse.x, mouse.y);
      gl.uniform1f(rainLoc, currentRain);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = requestAnimationFrame(render);
    };

    const resume = () => {
      if (shouldRun() && rafId === 0) {
        rafId = requestAnimationFrame(render);
      }
    };

    const onVisibility = () => {
      isTabActive = !document.hidden;
      resume();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
              resume();
            },
            { threshold: 0 }
          )
        : null;
    observer?.observe(canvas);

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('resize', resize);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      gl.deleteBuffer(buffer);
    };
  }, []);

  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden="true">
      {webglOk ? (
        <canvas
          ref={canvasRef}
          className="h-full w-full object-cover"
          style={{ opacity: intensity }}
        />
      ) : (
        <div className="absolute inset-0 bg-[#05060a]">
          <div className="animate-aurora absolute -left-24 -top-24 h-[34rem] w-[34rem] rounded-full bg-purple-600/30 blur-[120px]" />
          <div className="animate-aurora-slow absolute right-[-6rem] top-12 h-[30rem] w-[30rem] rounded-full bg-emerald-500/20 blur-[120px]" />
          <div className="animate-aurora absolute bottom-[-8rem] left-1/3 h-[26rem] w-[26rem] rounded-full bg-amber-500/15 blur-[110px]" />
        </div>
      )}
      <div className="bg-grid-subtle absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_80%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#05060a]/30 to-[#05060a]" />
    </div>
  );
}
