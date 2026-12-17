import { useEffect, useRef, useState } from "react";
import { Crosshair, Flame, Lightbulb, Pause, Play, Zap } from "lucide-react";
import { WORLD_MAX, WORLD_MIN } from "./city";
import { createAudio, type AudioBus } from "./audio";
import { createView, type View } from "./render";
import {
  acknowledge,
  applySave,
  bossVitals,
  clearSave,
  clockLabel,
  createWorld,
  loadSave,
  missionTitle,
  progressLine,
  saveWorld,
  step,
  type Card,
  type Input,
  type World,
} from "./sim";

type Mode = "title" | "play" | "card" | "pause";

declare global {
  interface Window {
    __controlsTest?: {
      getYaw: () => number;
      getSpeed: () => number;
      setKeys?: (codes: string[]) => void;
    };
  }
}

export function Game() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const hpRef = useRef<HTMLSpanElement | null>(null);
  const lumenRef = useRef<HTMLSpanElement | null>(null);
  const titleRef = useRef<HTMLParagraphElement | null>(null);
  const progRef = useRef<HTMLParagraphElement | null>(null);
  const radioRef = useRef<HTMLParagraphElement | null>(null);
  const clockRef = useRef<HTMLParagraphElement | null>(null);
  const scoreRef = useRef<HTMLParagraphElement | null>(null);
  const bossRef = useRef<HTMLDivElement | null>(null);
  const bossFillRef = useRef<HTMLSpanElement | null>(null);
  const hintRef = useRef<HTMLParagraphElement | null>(null);
  const vignetteRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<World>(createWorld());
  const modeRef = useRef<Mode>("title");
  const keysRef = useRef(new Set<string>());
  const prevRef = useRef(new Set<string>());
  const touch = useRef({
    throttle: 0,
    steer: 0,
    up: false,
    down: false,
    beam: false,
    punchQueued: false,
    dashQueued: false,
    interactQueued: false,
  });
  const mousePunch = useRef(false);
  const stickId = useRef(-1);
  const stickOrigin = useRef({ x: 0, y: 0 });
  const knobRef = useRef<HTMLSpanElement | null>(null);
  const [mode, setMode] = useState<Mode>("title");
  const [card, setCard] = useState<Card | null>(null);
  const [hasSave, setHasSave] = useState(false);

  useEffect(() => {
    setHasSave(!!loadSave());
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view: View = createView(canvas);
    const audio: AudioBus = createAudio();
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let saveT = 0;
    let flying = false;
    let beaming = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      keysRef.current.add(e.code);
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === "Escape") {
        if (modeRef.current === "play") {
          modeRef.current = "pause";
          setMode("pause");
        } else if (modeRef.current === "pause") {
          modeRef.current = "play";
          setMode("play");
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onBlur = () => keysRef.current.clear();
    const onMouse = () => {
      if (modeRef.current === "play") mousePunch.current = true;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    canvas.addEventListener("pointerdown", onMouse);

    window.__controlsTest = {
      getYaw: () => worldRef.current.player.yaw,
      getSpeed: () => worldRef.current.player.speed,
      setKeys: (codes: string[]) => {
        keysRef.current.clear();
        for (const c of codes) keysRef.current.add(c);
      },
    };

    const paintHud = (w: World) => {
      const p = w.player;
      if (hpRef.current) hpRef.current.style.transform = `scaleX(${Math.max(0, p.hp) / 100})`;
      if (lumenRef.current) {
        lumenRef.current.style.transform = `scaleX(${Math.max(0, p.lumen) / 100})`;
        lumenRef.current.dataset.low = p.lumen < 15 ? "1" : "0";
      }
      if (titleRef.current) titleRef.current.textContent = missionTitle(w);
      if (progRef.current) progRef.current.textContent = progressLine(w);
      if (radioRef.current) radioRef.current.textContent = w.radio;
      if (clockRef.current) clockRef.current.textContent = clockLabel(w.clock);
      if (scoreRef.current) scoreRef.current.textContent = `${w.score}`;
      if (hintRef.current) {
        hintRef.current.hidden = !w.nearLamp;
      }
      if (vignetteRef.current) {
        const hurt = p.hp < 35 || p.hurt > 0 ? 0.55 : p.lumen < 12 ? 0.28 : 0;
        vignetteRef.current.style.opacity = String(hurt);
      }
      const boss = bossVitals(w);
      if (bossRef.current) bossRef.current.hidden = !boss;
      if (boss && bossFillRef.current) {
        bossFillRef.current.style.transform = `scaleX(${boss.hp / boss.max})`;
      }
      const mini = miniRef.current;
      if (mini) {
        const ctx = mini.getContext("2d");
        if (ctx) drawMini(ctx, mini.width, w);
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      let dt = (now - last) / 1000;
      last = now;
      if (dt > 0.1) dt = 0.1;
      const w = worldRef.current;
      if (modeRef.current === "play") {
        acc += dt;
        let guard = 0;
        let first = true;
        while (acc >= 1 / 60 && guard++ < 4) {
          const input = readInput(
            keysRef.current,
            prevRef.current,
            touch.current,
            first && mousePunch.current,
          );
          if (!first) {
            input.punch = false;
            input.dash = false;
            input.interact = false;
          } else if (input.punch) {
            audio.punch();
          }
          if (first) {
            mousePunch.current = false;
            touch.current.punchQueued = false;
            touch.current.dashQueued = false;
            touch.current.interactQueued = false;
          }
          const fxBefore = w.fx.length;
          step(w, input, 1 / 60);
          if (w.fx.slice(fxBefore).some((f) => f.kind === "boom")) audio.boom();
          if (first && input.interact && w.nearLamp) audio.pickup();
          first = false;
          acc -= 1 / 60;
        }
        prevRef.current = new Set(keysRef.current);
        if (w.card && modeRef.current === "play") {
          modeRef.current = "card";
          setCard(w.card);
          setMode("card");
          audio.ui();
        }
        saveT += dt;
        if (saveT > 8) {
          saveT = 0;
          saveWorld(w);
        }
        const nowFly = w.player.y > 1.2 && w.player.lumen > 0;
        if (nowFly !== flying) {
          flying = nowFly;
          audio.fly(nowFly);
        }
        if (w.beaming !== beaming) {
          beaming = w.beaming;
          audio.beam(beaming);
        }
      } else {
        acc = 0;
        if (flying) {
          flying = false;
          audio.fly(false);
        }
        if (beaming) {
          beaming = false;
          audio.beam(false);
        }
      }
      view.update(w, dt, modeRef.current === "title" ? "title" : "play");
      if (modeRef.current !== "title") paintHud(w);
    };
    raf = requestAnimationFrame(frame);
    const onResize = () => view.resize();
    window.addEventListener("resize", onResize);

    const api = { audio };
    (canvas as HTMLCanvasElement & { __audio?: AudioBus }).__audio = api.audio;

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);
      canvas.removeEventListener("pointerdown", onMouse);
      audio.beam(false);
      audio.fly(false);
      view.dispose();
      delete window.__controlsTest;
    };
  }, []);

  function boot(continueSave: boolean) {
    const audio = (canvasRef.current as HTMLCanvasElement & { __audio?: AudioBus } | null)?.__audio;
    audio?.unlock();
    const w = createWorld();
    if (continueSave) {
      const saved = loadSave();
      if (saved) applySave(w, saved);
    } else {
      clearSave();
      setHasSave(false);
    }
    worldRef.current = w;
    modeRef.current = "play";
    setCard(null);
    setMode("play");
  }

  function closeCard() {
    const w = worldRef.current;
    acknowledge(w);
    saveWorld(w);
    setHasSave(true);
    modeRef.current = "play";
    setCard(null);
    setMode("play");
  }

  return (
    <div className="game-root">
      <canvas ref={canvasRef} className="game-canvas" />
      <div ref={vignetteRef} className="vignette" />

      {mode !== "title" && (
        <div className="hud">
          <header className="hud-top">
            <div className="identity">
              <p className="eyebrow">Aurel Kane · Halden Ward</p>
              <p className="who">Night analyst. Gold hour.</p>
              <div className="meter">
                <span className="meter-label">Body</span>
                <i className="track">
                  <span ref={hpRef} className="fill fill-hp" />
                </i>
              </div>
              <div className="meter">
                <span className="meter-label">Lumen · Umbra Debt</span>
                <i className="track">
                  <span ref={lumenRef} className="fill fill-lumen" />
                </i>
              </div>
              <p className="debt">Go dark and you are mortal. Stand in a lamp. Press E.</p>
            </div>
            <div className="mission">
              <p ref={titleRef} className="mission-title" />
              <p ref={progRef} className="mission-prog" />
              <p ref={radioRef} className="radio" />
              <p ref={hintRef} className="lamp-hint" hidden>
                <Lightbulb size={16} /> Streetlamp — E drinks it
              </p>
            </div>
            <div className="stats">
              <p ref={clockRef} className="clock" />
              <p className="score-label">
                Score <span ref={scoreRef}>0</span>
              </p>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  modeRef.current = "pause";
                  setMode("pause");
                }}
                aria-label="Pause"
              >
                <Pause size={18} />
              </button>
            </div>
          </header>
          <div ref={bossRef} className="boss" hidden>
            <span>Director Marrow · Null Engine</span>
            <i className="track">
              <span ref={bossFillRef} className="fill fill-boss" />
            </i>
          </div>
          <canvas ref={miniRef} className="minimap" width={168} height={168} />
          <p className="controls-legend">
            W S move · A D turn · Space fly · C drop · J punch · K beam · Shift dash · E light
          </p>
          <div className="touch-layer">
            <div
              className="stick"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                stickId.current = e.pointerId;
                stickOrigin.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerMove={(e) => {
                if (e.pointerId !== stickId.current) return;
                const dx = e.clientX - stickOrigin.current.x;
                const dy = e.clientY - stickOrigin.current.y;
                const steer = Math.max(-1, Math.min(1, -dx / 46));
                const throttle = Math.max(-1, Math.min(1, -dy / 46));
                touch.current.steer = steer;
                touch.current.throttle = throttle;
                if (knobRef.current) {
                  knobRef.current.style.transform = `translate(${Math.max(-36, Math.min(36, dx))}px, ${Math.max(-36, Math.min(36, dy))}px)`;
                }
              }}
              onPointerUp={(e) => {
                if (e.pointerId !== stickId.current) return;
                stickId.current = -1;
                touch.current.steer = 0;
                touch.current.throttle = 0;
                if (knobRef.current) knobRef.current.style.transform = "translate(0px, 0px)";
              }}
            >
              <span ref={knobRef} className="knob" />
            </div>
            <div className="touch-actions">
              <button type="button" onPointerDown={() => (touch.current.up = true)} onPointerUp={() => (touch.current.up = false)} onPointerLeave={() => (touch.current.up = false)}>
                Fly
              </button>
              <button type="button" onPointerDown={() => (touch.current.down = true)} onPointerUp={() => (touch.current.down = false)} onPointerLeave={() => (touch.current.down = false)}>
                Drop
              </button>
              <button type="button" onPointerDown={() => (touch.current.punchQueued = true)}>
                <Crosshair size={16} /> Punch
              </button>
              <button type="button" onPointerDown={() => (touch.current.beam = true)} onPointerUp={() => (touch.current.beam = false)} onPointerLeave={() => (touch.current.beam = false)}>
                <Flame size={16} /> Beam
              </button>
              <button type="button" onPointerDown={() => (touch.current.dashQueued = true)}>
                <Zap size={16} /> Dash
              </button>
              <button type="button" onPointerDown={() => (touch.current.interactQueued = true)}>
                <Lightbulb size={16} /> Light
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === "title" && (
        <div className="overlay title-card">
          <p className="eyebrow">Halden Ward · 2:07 a.m.</p>
          <h1>The Gold Hour</h1>
          <p className="deck">
            Aurel Kane is 24, night shift, Umbra Consolidated. He was walking home when a gold shard
            the size of a briefcase hit the overpass and stayed in his ribs. The crimson is the shirt
            that would not burn. The cape is an emergency foil blanket that fused to his shoulders.
            He is not from the sky.
          </p>
          <p className="weak">
            Weakness — Umbra Debt. Flight, the heat beam, and the skin that shrugs off bullets are
            borrowed from streetlamps. Let the lumen go dark and he is just a man on a bad street.
          </p>
          <div className="title-actions">
            <button type="button" className="primary" onClick={() => boot(false)}>
              <Play size={18} /> Start
            </button>
            {hasSave && (
              <button type="button" className="ghost" onClick={() => boot(true)}>
                Continue
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "card" && card && (
        <div className="overlay modal">
          <p className="eyebrow">{card.kind === "down" ? "Down" : card.kind === "ending" ? "Ending" : "Ward report"}</p>
          <h2>{card.title}</h2>
          <p>{card.body}</p>
          <button type="button" className="primary" onClick={closeCard}>
            {card.kind === "down" ? "Get up" : card.kind === "ending" ? "Keep the ward" : "Continue"}
          </button>
        </div>
      )}

      {mode === "pause" && (
        <div className="overlay modal">
          <p className="eyebrow">Paused</p>
          <h2>The street can wait</h2>
          <p>Aurel is still under the lamps. Marrow is still in the spire until you finish the walk.</p>
          <div className="title-actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                modeRef.current = "play";
                setMode("play");
              }}
            >
              Resume
            </button>
            <button type="button" className="ghost" onClick={() => boot(false)}>
              New night
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function readInput(
  keys: Set<string>,
  prev: Set<string>,
  touch: {
    throttle: number;
    steer: number;
    up: boolean;
    down: boolean;
    beam: boolean;
    punchQueued: boolean;
    dashQueued: boolean;
    interactQueued: boolean;
  },
  mousePunch: boolean,
): Input {
  let throttle = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) + (keys.has("KeyS") || keys.has("ArrowDown") ? -1 : 0);
  let steer = (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + (keys.has("KeyD") || keys.has("ArrowRight") ? -1 : 0);
  throttle = Math.max(-1, Math.min(1, throttle + touch.throttle));
  steer = Math.max(-1, Math.min(1, steer + touch.steer));
  const edge = (code: string) => keys.has(code) && !prev.has(code);
  return {
    throttle,
    steer,
    up: keys.has("Space") || touch.up,
    down: keys.has("KeyC") || keys.has("ControlLeft") || touch.down,
    beam: keys.has("KeyK") || touch.beam,
    punch: edge("KeyJ") || touch.punchQueued || mousePunch,
    dash: edge("ShiftLeft") || edge("ShiftRight") || touch.dashQueued,
    interact: edge("KeyE") || touch.interactQueued,
  };
}

function drawMini(ctx: CanvasRenderingContext2D, size: number, w: World) {
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#12151c";
  ctx.fillRect(0, 0, size, size);
  const span = WORLD_MAX - WORLD_MIN;
  const px = (x: number) => ((x - WORLD_MIN) / span) * size;
  const pz = (z: number) => ((z - WORLD_MIN) / span) * size;
  ctx.strokeStyle = "#3a342c";
  ctx.lineWidth = 2;
  for (let i = -4; i <= 4; i++) {
    const g = i * 70;
    ctx.beginPath();
    ctx.moveTo(px(WORLD_MIN), pz(g));
    ctx.lineTo(px(WORLD_MAX), pz(g));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px(g), pz(WORLD_MIN));
    ctx.lineTo(px(g), pz(WORLD_MAX));
    ctx.stroke();
  }
  if (w.objective) {
    ctx.fillStyle = "#e4b15a";
    ctx.beginPath();
    ctx.arc(px(w.objective.x), pz(w.objective.z), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const p = w.player;
  ctx.save();
  ctx.translate(px(p.x), pz(p.z));
  ctx.rotate(p.yaw);
  ctx.fillStyle = "#d6453d";
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4, 5);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
