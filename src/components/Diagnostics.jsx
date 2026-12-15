import React, { useEffect, useRef, useState } from 'react';

const bytesOf = () => {
  try {
    let total = 0;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      total += (key?.length || 0) + (window.localStorage.getItem(key)?.length || 0);
    }
    return total;
  } catch (error) {
    return 0;
  }
};

const gpuName = () => {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 'no WebGL';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return String(name).slice(0, 42);
  } catch (error) {
    return 'unknown';
  }
};

export default function Diagnostics() {
  const [fps, setFps] = useState(0);
  const [stats, setStats] = useState({ canvases: 0, storage: 0, gpu: '—' });
  const frames = useRef(0);
  const last = useRef(0);
  const raf = useRef(0);

  useEffect(() => {
    const tick = (now) => {
      frames.current += 1;
      if (!last.current) last.current = now;
      if (now - last.current >= 700) {
        setFps(Math.round((frames.current * 1000) / (now - last.current)));
        frames.current = 0;
        last.current = now;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    const gpu = gpuName();
    setStats(current => ({ ...current, gpu }));
    const timer = setInterval(() => {
      setStats(current => ({
        ...current,
        canvases: document.querySelectorAll('canvas').length,
        storage: bytesOf(),
      }));
    }, 900);
    return () => {
      cancelAnimationFrame(raf.current);
      clearInterval(timer);
    };
  }, []);

  const connection = typeof navigator !== 'undefined' ? navigator.connection : null;

  const rows = [
    ['Frame rate', `${fps} fps`],
    ['WebGL canvases', String(stats.canvases)],
    ['GPU', stats.gpu],
    ['Device pixel ratio', String(window.devicePixelRatio || 1)],
    ['Local storage', `${(stats.storage / 1024).toFixed(1)} kB`],
    ['Network', navigator.onLine ? (connection?.effectiveType || 'online') : 'offline'],
    ['Viewport', `${window.innerWidth}×${window.innerHeight}`],
    ['User agent', navigator.userAgent.includes('Mobile') ? 'mobile' : 'desktop'],
  ];

  return (
    <div className="diag">
      {rows.map(([label, value]) => (
        <div className="diag__row" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
