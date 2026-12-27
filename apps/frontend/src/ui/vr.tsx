import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { StereoEffect } from "three/examples/jsm/effects/StereoEffect.js";
import { CELL_METERS, ROW_METERS } from "../../../backend/src/core/map";
import type { Hall } from "../../../backend/src/core/types";
import type { Spot } from "../lib/app";
import { tr } from "../lib/i18n";

const EYE = 1.65;
/** Where a visitor stands to face a booth. Booth faces look towards +z. */
const front = (b: { row: number; col: number }) => new THREE.Vector3(b.col * CELL_METERS, 0, b.row * ROW_METERS + 4.2);

function sign(top: string, bottom: string, background: string, ink: string) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 512, height: 192 });
  const g = canvas.getContext("2d")!;
  g.fillStyle = background;
  g.fillRect(0, 0, 512, 192);
  g.fillStyle = ink;
  g.textAlign = "center";
  g.direction = "rtl";
  g.font = "700 88px Amiri, serif";
  g.fillText(top, 256, 92);
  g.font = "44px Amiri, serif";
  g.fillText(bottom, 256, 164, 480);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Turns the phone's orientation angles into a camera direction. */
function fromDevice(target: THREE.Quaternion, e: DeviceOrientationEvent) {
  const rad = THREE.MathUtils.degToRad;
  target
    .setFromEuler(new THREE.Euler(rad(e.beta ?? 0), rad(e.alpha ?? 0), -rad(e.gamma ?? 0), "YXZ"))
    .multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -rad(screen.orientation?.angle ?? 0)));
}

export default function VRHall({
  hall,
  from,
  to,
  wished,
  names,
  onPick,
}: {
  hall: Hall;
  from: Spot;
  to: string;
  wished: string[];
  names: Record<string, string>;
  onPick(code: string): void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const control = useRef({ move: 0, auto: false, sensor: false, stereo: false, turn: 0 });
  const [mode, setMode] = useState({ auto: false, sensor: false, stereo: false, headset: false });
  const [failed, setFailed] = useState(false);
  const xr = useRef<(() => void) | null>(null);
  const restart = useRef<() => void>(() => {});
  const pick = useRef(onPick);
  pick.current = onPick;
  const set = (change: Partial<typeof mode>) => {
    Object.assign(control.current, change);
    setMode((m) => ({ ...m, ...change }));
  };

  useEffect(() => {
    const host = stage.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      return setFailed(true);
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.append(renderer.domElement);
    const stereo = new StereoEffect(renderer);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#eadcc2");
    scene.fog = new THREE.Fog("#eadcc2", 30, 70);
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 120);
    const rig = new THREE.Group(); // the visitor; the camera is their head
    camera.position.y = EYE;
    rig.add(camera);
    scene.add(rig, new THREE.HemisphereLight("#fff8ea", "#7a5336", 2.2));
    const sun = new THREE.DirectionalLight("#ffffff", 0.8);
    sun.position.set(4, 10, 8);
    scene.add(sun);

    const cols = Math.max(7, ...hall.booths.map((b) => b.col + 1));
    const rows = Math.max(1, ...hall.booths.map((b) => b.row + 1));
    const width = (cols + 3) * CELL_METERS,
      depth = (rows + 1) * ROW_METERS;
    const centreX = ((cols - 1) * CELL_METERS) / 2,
      centreZ = ((rows - 1) * ROW_METERS) / 2 + 2;
    const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
      mesh.position.set(x, y, z);
      scene.add(mesh);
      return mesh;
    };
    box(width, 0.1, depth, "#b99b73", centreX, -0.05, centreZ);
    for (const side of [-1, 1]) {
      box(width, 4.5, 0.2, "#d8c299", centreX, 2.25, centreZ + (side * depth) / 2);
      box(0.2, 4.5, depth, "#d8c299", centreX + (side * width) / 2, 2.25, centreZ);
    }

    const targets: THREE.Object3D[] = [];
    for (const b of hall.booths) {
      const at = front(b);
      const z = at.z - 5.2;
      const colour = b.code === to ? "#8c2f22" : wished.includes(b.code) ? "#c98b7d" : "#7a5336";
      const parts = [
        box(3.4, 3, 0.15, "#f4eddd", at.x, 1.5, z - 0.9),
        box(0.12, 3, 1.9, "#e2d2b0", at.x - 1.65, 1.5, z),
        box(0.12, 3, 1.9, "#e2d2b0", at.x + 1.65, 1.5, z),
        box(2.8, 0.95, 0.7, "#593a25", at.x, 0.48, z + 0.55),
      ];
      // A few rows of book spines on the back wall.
      for (let shelf = 0; shelf < 3; shelf++)
        for (let i = 0; i < 11; i++) {
          const height = 0.34 + ((i * 7 + shelf * 3 + b.col) % 4) * 0.04;
          const spine = ["#7a5336", "#3a291f", "#6b3f33", "#8a6a3f", "#3f6b45"][(i + shelf * 2 + b.col) % 5];
          box(0.22, height, 0.12, spine, at.x - 1.3 + i * 0.26, 1.15 + shelf * 0.55 + height / 2 - 0.2, z - 0.76);
        }
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 1.28),
        new THREE.MeshBasicMaterial({ map: sign(b.code, names[b.code] ?? "", colour, "#fbf5e8") }),
      );
      board.position.set(at.x, 3.5, z + 0.96);
      scene.add(board);
      for (const part of [...parts, board]) {
        part.userData.code = b.code;
        targets.push(part);
      }
    }

    // The same walking line as the flat plan: out to the side aisle, along it, then into the row.
    const start = from?.hall === hall.id ? hall.booths.find((b) => b.code === from.code) : undefined;
    const target = hall.booths.find((b) => b.code === to);
    const entrance = new THREE.Vector3(-CELL_METERS, 0, (rows - 1) * ROW_METERS + 6);
    const origin = start ? front(start) : entrance;
    const route: THREE.Vector3[] = [origin];
    if (target) {
      const end = front(target);
      if (!start || start.row !== target.row)
        route.push(new THREE.Vector3(-CELL_METERS, 0, origin.z), new THREE.Vector3(-CELL_METERS, 0, end.z));
      route.push(end);
      const dot = new THREE.CircleGeometry(0.16, 16).rotateX(-Math.PI / 2);
      const paint = new THREE.MeshBasicMaterial({ color: "#8c2f22" });
      for (let i = 1; i < route.length; i++) {
        const steps = Math.floor(route[i - 1].distanceTo(route[i]) / 0.8);
        for (let s = 1; s <= steps; s++) {
          const mesh = new THREE.Mesh(dot, paint);
          mesh.position.lerpVectors(route[i - 1], route[i], s / steps).setY(0.02);
          scene.add(mesh);
        }
      }
    }

    let yaw = 0,
      pitch = 0,
      next = 1;
    restart.current = () => {
      rig.position.copy(origin);
      next = 1;
    };
    restart.current();
    const bounds = (v: THREE.Vector3) => {
      v.x = THREE.MathUtils.clamp(v.x, centreX - width / 2 + 1, centreX + width / 2 - 1);
      v.z = THREE.MathUtils.clamp(v.z, centreZ - depth / 2 + 1, centreZ + depth / 2 - 1);
    };

    const device = new THREE.Quaternion();
    let hasDevice = false;
    const orient = (e: DeviceOrientationEvent) => {
      if (e.alpha === null) return;
      fromDevice(device, e);
      hasDevice = true;
    };
    addEventListener("deviceorientation", orient);

    const canvas = renderer.domElement;
    let drag: { x: number; y: number; moved: number } | null = null;
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      yaw += dx * 0.005;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, -1, 1);
      drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
    };
    const up = (e: PointerEvent) => {
      if (drag && drag.moved < 8 && !control.current.stereo) {
        const r = canvas.getBoundingClientRect();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(
          new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
          camera,
        );
        const code = ray.intersectObjects(targets)[0]?.object.userData.code;
        if (code) pick.current(code);
      }
      drag = null;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    const keys: Record<string, () => void> = {
      ArrowUp: () => (control.current.move = 1),
      ArrowDown: () => (control.current.move = -1),
      ArrowLeft: () => (control.current.turn = 1),
      ArrowRight: () => (control.current.turn = -1),
    };
    const keyDown = (e: KeyboardEvent) => {
      if (keys[e.key]) {
        e.preventDefault();
        keys[e.key]();
      }
    };
    const keyUp = () => {
      control.current.move = 0;
      control.current.turn = 0;
    };
    host.addEventListener("keydown", keyDown);
    host.addEventListener("keyup", keyUp);

    let size = "";
    const clock = new THREE.Clock();
    const direction = new THREE.Vector3();
    const frame = () => {
      const delta = Math.min(clock.getDelta(), 0.1);
      const c = control.current;
      const w = host.clientWidth,
        h = host.clientHeight;
      if (!renderer.xr.isPresenting && size !== `${w}x${h}x${c.stereo}`) {
        size = `${w}x${h}x${c.stereo}`;
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.fov = w < h ? 88 : 70; // a tall phone screen needs a wider view to show a whole booth
        camera.updateProjectionMatrix();
      }
      yaw += c.turn * delta * 1.8;
      if (!renderer.xr.isPresenting) {
        if (c.sensor && hasDevice) camera.quaternion.copy(device);
        else camera.rotation.set(pitch, yaw, 0, "YXZ");
      }
      if (c.auto && next < route.length) {
        const goal = route[next];
        const left = goal.clone().sub(rig.position);
        const step = 3 * delta;
        // Without a sensor or headset, face the way we are walking.
        if (!c.sensor && !renderer.xr.isPresenting && !drag) {
          const heading = next === route.length - 1 && left.length() < 1.5 ? 0 : Math.atan2(-left.x, -left.z);
          yaw += Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)) * Math.min(1, delta * 4);
        }
        if (left.length() <= step) {
          rig.position.copy(goal);
          next++;
        } else rig.position.addScaledVector(left.normalize(), step);
      } else if (c.move) {
        camera.getWorldDirection(direction).setY(0).normalize();
        rig.position.addScaledVector(direction, c.move * 3.5 * delta);
        bounds(rig.position);
      }
      if (c.stereo && !renderer.xr.isPresenting) {
        camera.updateMatrixWorld();
        stereo.setSize(w, h);
        stereo.render(scene, camera);
      } else renderer.render(scene, camera);
    };
    renderer.setAnimationLoop(frame);

    // A real headset, where the browser supports WebXR.
    const webxr = (navigator as any).xr;
    webxr?.isSessionSupported("immersive-vr").then(
      (ok: boolean) => {
        if (!ok) return;
        renderer.xr.enabled = true;
        xr.current = async () => {
          const session = await webxr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
          camera.position.y = 0;
          session.addEventListener("selectstart", () => (control.current.move = 1));
          session.addEventListener("selectend", () => (control.current.move = 0));
          session.addEventListener("end", () => {
            camera.position.y = EYE;
            size = "";
          });
          await renderer.xr.setSession(session);
        };
        setMode((m) => ({ ...m, headset: true }));
      },
      () => {},
    );

    return () => {
      renderer.setAnimationLoop(null);
      removeEventListener("deviceorientation", orient);
      host.removeEventListener("keydown", keyDown);
      host.removeEventListener("keyup", keyUp);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [hall.id, hall.version, from?.hall, from?.code, to, wished.join(), JSON.stringify(names)]);

  // iPhones ask permission before sharing the motion sensor.
  const sensor = async () => {
    const event = window.DeviceOrientationEvent as any;
    if (event?.requestPermission && (await event.requestPermission().catch(() => "denied")) !== "granted") return false;
    return Boolean(event);
  };
  const glasses = async (on: boolean) => {
    if (on) {
      restart.current();
      set({ stereo: true, sensor: await sensor(), auto: true });
      await stage.current!.parentElement!.requestFullscreen?.().catch(() => {});
    } else {
      set({ stereo: false, sensor: false, auto: false });
      if (document.fullscreenElement) await document.exitFullscreen();
    }
  };
  const hold = (move: number) => ({
    onPointerDown: () => {
      set({ auto: false });
      control.current.move = move;
    },
    onPointerUp: () => (control.current.move = 0),
    onPointerLeave: () => (control.current.move = 0),
  });

  if (failed)
    return <p className="box">{tr("جهازك مش بيدعم العرض المجسّم. استخدم الخريطة المسطحة.", "This device cannot show 3D. Use the flat plan.")}</p>;
  return (
    <div className={`vr ${mode.stereo ? "stereo" : ""}`}>
      <div
        ref={stage}
        className="vr-stage"
        tabIndex={0}
        role="application"
        aria-label={tr("جولة داخل الصالة. الأسهم للمشي والالتفاف.", "Walk inside the hall with the arrow keys.")}
      />
      {mode.stereo ? (
        <button className="chip vr-exit" onClick={() => void glasses(false)}>
          {tr("خروج من النظارة", "Leave glasses mode")}
        </button>
      ) : (
        <div className="vr-tools">
          <button className="chip" {...hold(1)}>
            {tr("قدّام", "Forward")}
          </button>
          <button className="chip" {...hold(-1)}>
            {tr("ورا", "Back")}
          </button>
          {to && (
            <button
              className="chip"
              aria-pressed={mode.auto}
              onClick={() => {
                if (!mode.auto) restart.current();
                set({ auto: !mode.auto });
              }}
            >
              {tr("وديني", "Walk me there")}
            </button>
          )}
          <button
            className="chip"
            aria-pressed={mode.sensor}
            onClick={async () => set({ sensor: !mode.sensor && (await sensor()) })}
          >
            {tr("حرّك الموبايل", "Motion look")}
          </button>
          <button className="chip" onClick={() => void glasses(true)}>
            {tr("نظارة VR", "VR glasses")}
          </button>
          {mode.headset && (
            <button className="chip" onClick={() => xr.current?.()}>
              {tr("سماعة الرأس", "Headset")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
