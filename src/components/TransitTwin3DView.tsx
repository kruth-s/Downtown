import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Box,
  Building2,
  Camera,
  Eye,
  Gauge,
  Moon,
  Pause,
  Play,
  Sun,
  Sunset,
  TrainFront,
  X,
} from 'lucide-react';
import { SpellBadge, TiltCard } from '@/components/ui/SpellUI';
import {
  METRO_LINE_META,
  METRO_LINE_PATHS,
  METRO_STATIONS,
  PLACES,
} from '@/data/bengaluruData';
import {
  DEFAULT_TIMETABLES,
  computeLiveTrains,
  formatClockFromSec,
  formatCountdown,
  type LiveTrainState,
} from '@/lib/liveMetroEngine';
import { cn } from '@/lib/utils';
import type { MetroLineId } from '@/types/commute';

// Underground stations in Bengaluru CBD (drop beneath y=0 ground plane!)
const UNDERGROUND_STATION_IDS = new Set([
  'ms-majestic',
  'ms-cubbon',
  'ms-mgroad',
  'ms-chickpet',
  'ms-kr-market',
  'ms-mantri',
  'ms-magadi',
]);

const CENTER_LAT = 12.968;
const CENTER_LNG = 77.605;
const SCALE_X = 620;
const SCALE_Z = 650;

function latLngToXZ(lat: number, lng: number): [number, number] {
  return [(lng - CENTER_LNG) * SCALE_X, -(lat - CENTER_LAT) * SCALE_Z];
}

function getStationElevationY(stationId: string): number {
  return UNDERGROUND_STATION_IDS.has(stationId) ? -4.2 : 3.6;
}

const LAKES = [
  { name: 'Bellandur Lake', lat: 12.936, lng: 77.669, rx: 8.5, rz: 4.5 },
  { name: 'Ulsoor Lake', lat: 12.982, lng: 77.620, rx: 4.2, rz: 3.4 },
  { name: 'Hebbal Lake', lat: 13.046, lng: 77.588, rx: 5.0, rz: 3.2 },
  { name: 'Agara Lake', lat: 12.921, lng: 77.641, rx: 4.0, rz: 3.0 },
];

type LightingMood = 'night' | 'dusk' | 'studio';
type CameraPreset = 'city' | 'majestic' | 'itpl' | 'ecity' | 'flythrough';

const MOOD_CONFIG: Record<
  LightingMood,
  {
    bg: number;
    fog: number;
    gridMain: number;
    gridSub: number;
    groundColor: number;
    ambient: number;
    sunColor: number;
    sunIntensity: number;
    buildingColor: number;
    edgeColor: number;
  }
> = {
  night: {
    bg: 0x05070f,
    fog: 0x05070f,
    gridMain: 0x1e293b,
    gridSub: 0x0f172a,
    groundColor: 0x080c17,
    ambient: 0.65,
    sunColor: 0xa78bfa,
    sunIntensity: 1.35,
    buildingColor: 0x131b31,
    edgeColor: 0x38bdf8,
  },
  dusk: {
    bg: 0x120b1f,
    fog: 0x140d22,
    gridMain: 0x3b2a4a,
    gridSub: 0x1f152c,
    groundColor: 0x120c1c,
    ambient: 0.72,
    sunColor: 0xf59e0b,
    sunIntensity: 1.8,
    buildingColor: 0x221734,
    edgeColor: 0xfbbf24,
  },
  studio: {
    bg: 0x0d1526,
    fog: 0x0d1526,
    gridMain: 0x334155,
    gridSub: 0x1e293b,
    groundColor: 0x111a2e,
    ambient: 1.15,
    sunColor: 0xe2e8f0,
    sunIntensity: 1.5,
    buildingColor: 0x1e293b,
    edgeColor: 0x818cf8,
  },
};

function getNowSecOfDay(): number {
  const now = new Date();
  return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
}

export function TransitTwin3DView() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mood, setMood] = useState<LightingMood>('night');
  const [xray, setXray] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 5 | 20>(5);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('city');
  const [selectedTrainId, setSelectedTrainId] = useState<string | null>(null);
  const [labels, setLabels] = useState<{ id: string; text: string; x: number; y: number; kind: 'park' | 'hub' }[]>([]);

  const [simSec, setSimSec] = useState<number>(() => {
    const now = getNowSecOfDay();
    if (now < 5.2 * 3600 || now > 23.2 * 3600) return 18 * 3600 + 40 * 60;
    return now;
  });

  const simSecRef = useRef(simSec);
  const speedRef = useRef(speedMultiplier);
  const playingRef = useRef(isPlaying);
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const xrayRef = useRef(xray);
  const moodRef = useRef(mood);
  const selectedIdRef = useRef<string | null>(selectedTrainId);

  useEffect(() => { simSecRef.current = simSec; }, [simSec]);
  useEffect(() => { speedRef.current = speedMultiplier; }, [speedMultiplier]);
  useEffect(() => { playingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { presetRef.current = cameraPreset; }, [cameraPreset]);
  useEffect(() => { xrayRef.current = xray; }, [xray]);
  useEffect(() => { moodRef.current = mood; }, [mood]);
  useEffect(() => { selectedIdRef.current = selectedTrainId; }, [selectedTrainId]);

  const trainsSnapshot = useMemo(
    () => computeLiveTrains({ simSecOfDay: simSec, timetables: DEFAULT_TIMETABLES }),
    [simSec]
  );

  const selectedTrain: LiveTrainState | null = useMemo(
    () => trainsSnapshot.find((t) => t.id === selectedTrainId) ?? null,
    [trainsSnapshot, selectedTrainId]
  );

  // Tick HUD clock every second smoothly
  useEffect(() => {
    if (!isPlaying) return;
    const t = window.setInterval(() => {
      setSimSec((prev) => (prev + speedMultiplier) % 86400);
    }, 1000);
    return () => window.clearInterval(t);
  }, [isPlaying, speedMultiplier]);

  // Ref for triggering camera target jumps
  const cameraTargetRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);

  const applyCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    if (preset === 'city') {
      cameraTargetRef.current = { pos: new THREE.Vector3(96, 86, 118), look: new THREE.Vector3(10, 0, -4) };
    } else if (preset === 'majestic') {
      const [x, z] = latLngToXZ(12.9756, 77.5728);
      cameraTargetRef.current = { pos: new THREE.Vector3(x + 28, 16, z + 34), look: new THREE.Vector3(x + 6, -3.5, z) };
    } else if (preset === 'itpl') {
      const [x, z] = latLngToXZ(12.9854, 77.7364);
      cameraTargetRef.current = { pos: new THREE.Vector3(x - 32, 26, z + 42), look: new THREE.Vector3(x, 4, z) };
    } else if (preset === 'ecity') {
      const [x, z] = latLngToXZ(12.8452, 77.6602);
      cameraTargetRef.current = { pos: new THREE.Vector3(x - 36, 30, z + 38), look: new THREE.Vector3(x, 4, z) };
    } else {
      cameraTargetRef.current = null;
    }
  };

  // Core Three.js scene lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 580;

    const scene = new THREE.Scene();
    const initMood = MOOD_CONFIG[moodRef.current];
    scene.background = new THREE.Color(initMood.bg);
    scene.fog = new THREE.FogExp2(initMood.fog, 0.0029);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 900);
    camera.position.set(96, 86, 118);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 18;
    controls.maxDistance = 300;
    controls.target.set(10, 0, -4);
    controls.update();

    // Lights
    const ambientLight = new THREE.AmbientLight(0xc4b5fd, initMood.ambient);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(initMood.sunColor, initMood.sunIntensity);
    dirLight.position.set(80, 140, 70);
    scene.add(dirLight);
    const rimLight = new THREE.PointLight(0x10b981, 1.4, 240);
    rimLight.position.set(-60, 40, -50);
    scene.add(rimLight);

    // Translucent ground plane (lets underground Majestic tunnel shine through!)
    const groundGeo = new THREE.PlaneGeometry(340, 300);
    const groundMat = new THREE.MeshStandardMaterial({
      color: initMood.groundColor,
      roughness: 0.92,
      metalness: 0.1,
      transparent: true,
      opacity: xrayRef.current ? 0.56 : 0.96,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // Subtle city blueprint grid
    const gridHelper = new THREE.GridHelper(320, 40, initMood.gridMain, initMood.gridSub);
    gridHelper.position.y = 0.05;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.5;
    scene.add(gridHelper);

    // Subterranean CBD cutaway box highlighting Majestic underground zone
    const [mjX, mjZ] = latLngToXZ(12.9756, 77.590);
    const tunnelCutGeo = new THREE.BoxGeometry(56, 5.5, 28);
    const tunnelCutMat = new THREE.MeshBasicMaterial({
      color: 0x7c3aed,
      transparent: true,
      opacity: 0.08,
      wireframe: false,
      depthWrite: false,
    });
    const tunnelCut = new THREE.Mesh(tunnelCutGeo, tunnelCutMat);
    tunnelCut.position.set(mjX, -3.6, mjZ);
    scene.add(tunnelCut);
    const tunnelEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(tunnelCutGeo),
      new THREE.LineBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.35 })
    );
    tunnelEdges.position.copy(tunnelCut.position);
    scene.add(tunnelEdges);

    // Lakes
    LAKES.forEach((lk) => {
      const [lx, lz] = latLngToXZ(lk.lat, lk.lng);
      const geo = new THREE.CircleGeometry(1, 24);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0369a1,
        emissiveIntensity: 0.4,
        roughness: 0.25,
        metalness: 0.7,
        transparent: true,
        opacity: 0.58,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.set(lk.rx, lk.rz, 1);
      mesh.position.set(lx, 0.14, lz);
      scene.add(mesh);
    });

    // Metro viaducts (elevated & dipping underground smoothly!)
    const stationMap = new Map(METRO_STATIONS.map((s) => [s.id, s]));
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.7,
      metalness: 0.3,
    });

    (Object.entries(METRO_LINE_PATHS) as [MetroLineId, string[]][]).forEach(([line, ids]) => {
      const colorHex = new THREE.Color(METRO_LINE_META[line].color);
      const pts: THREE.Vector3[] = [];
      ids.forEach((id) => {
        const st = stationMap.get(id);
        if (!st) return;
        const [x, z] = latLngToXZ(st.lat, st.lng);
        const y = getStationElevationY(id);
        pts.push(new THREE.Vector3(x, y, z));

        // Elevated station platform deck + pillar
        const isUG = UNDERGROUND_STATION_IDS.has(id);
        if (!isUG) {
          const pillarGeo = new THREE.CylinderGeometry(0.28, 0.36, y, 8);
          const pillar = new THREE.Mesh(pillarGeo, pillarMat);
          pillar.position.set(x, y / 2, z);
          scene.add(pillar);
        }

        const stGeo = new THREE.CylinderGeometry(st.isInterchange ? 1.55 : 0.9, st.isInterchange ? 1.55 : 0.9, 0.65, 16);
        const stMat = new THREE.MeshStandardMaterial({
          color: st.isInterchange ? 0xffffff : colorHex,
          emissive: colorHex,
          emissiveIntensity: st.isInterchange ? 1.2 : 0.65,
          roughness: 0.3,
        });
        const stMesh = new THREE.Mesh(stGeo, stMat);
        stMesh.position.set(x, y, z);
        scene.add(stMesh);
      });

      if (pts.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25);
        const tubeGeo = new THREE.TubeGeometry(curve, 140, 0.48, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.85,
          roughness: 0.3,
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        scene.add(tube);

        // Soft glowing casing underneath viaduct
        const glowGeo = new THREE.TubeGeometry(curve, 140, 0.95, 8, false);
        const glowMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        });
        scene.add(new THREE.Mesh(glowGeo, glowMat));
      }
    });

    // Extruded 3D Tech Park skyline clusters!
    const buildingMeshes: { mesh: THREE.Mesh; edge: THREE.LineSegments }[] = [];
    const techParks = PLACES.filter((p) => p.kind === 'techpark');
    const labelAnchors: { id: string; text: string; pos: THREE.Vector3; kind: 'park' | 'hub' }[] = [];

    techParks.forEach((tp, idx) => {
      const [bx, bz] = latLngToXZ(tp.lat, tp.lng);
      const group = new THREE.Group();
      group.position.set(bx, 0, bz);

      // Cluster of 4–6 architectural towers per campus
      const towerCount = idx < 3 ? 6 : 4;
      let maxH = 0;
      for (let i = 0; i < towerCount; i++) {
        const angle = (i / towerCount) * Math.PI * 2 + idx * 0.4;
        const rad = i === 0 ? 0 : 2.6 + (i % 2) * 1.6;
        const w = i === 0 ? 3.2 : 1.9 + (i % 3) * 0.45;
        const d = i === 0 ? 2.6 : 1.8 + ((i + 1) % 2) * 0.6;
        const h = i === 0 ? 15 + (idx % 3) * 4.5 : 7.5 + ((idx * 3 + i * 5) % 8);
        maxH = Math.max(maxH, h);

        const bGeo = new THREE.BoxGeometry(w, h, d);
        const bMat = new THREE.MeshStandardMaterial({
          color: initMood.buildingColor,
          emissive: 0x1d4ed8,
          emissiveIntensity: i === 0 ? 0.25 : 0.12,
          roughness: 0.3,
          metalness: 0.65,
        });
        const mesh = new THREE.Mesh(bGeo, bMat);
        mesh.position.set(Math.cos(angle) * rad, h / 2, Math.sin(angle) * rad);
        group.add(mesh);

        const edge = new THREE.LineSegments(
          new THREE.EdgesGeometry(bGeo),
          new THREE.LineBasicMaterial({ color: initMood.edgeColor, transparent: true, opacity: i === 0 ? 0.72 : 0.35 })
        );
        edge.position.copy(mesh.position);
        group.add(edge);
        buildingMeshes.push({ mesh, edge });

        // Luminous rooftop beacon on main tower
        if (i === 0) {
          const cap = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.85, 0.35, d * 0.85),
            new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x38bdf8 : 0xa855f7 })
          );
          cap.position.set(mesh.position.x, h + 0.18, mesh.position.z);
          group.add(cap);
        }
      }

      // Base glowing campus pad
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(6.8, 7.2, 0.25, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12 })
      );
      pad.position.y = 0.12;
      group.add(pad);

      scene.add(group);
      labelAnchors.push({
        id: tp.id,
        text: tp.shortName,
        pos: new THREE.Vector3(bx, maxH + 3.2, bz),
        kind: 'park',
      });
    });

    // Add Majestic hub label
    labelAnchors.push({
      id: 'hub-majestic',
      text: 'Majestic (Underground)',
      pos: new THREE.Vector3(mjX - 8, 5.5, mjZ),
      kind: 'hub',
    });

    // Glowing 3D Train Capsules pool
    const trainGroup = new THREE.Group();
    scene.add(trainGroup);
    const trainMeshes = new Map<string, { group: THREE.Group; body: THREE.Mesh; id: string }>();

    const makeTrainCapsule = (colorHex: string, id: string) => {
      const g = new THREE.Group();
      const col = new THREE.Color(colorHex);
      const bodyGeo = new THREE.CapsuleGeometry(0.68, 2.8, 6, 12);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: col,
        emissiveIntensity: 1.9,
        roughness: 0.15,
        metalness: 0.4,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.rotation.x = Math.PI / 2;
      body.userData = { trainId: id };
      g.add(body);

      // Soft outer energy halo
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(1.45, 10, 10),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      );
      g.add(halo);

      // Warm headlight beam
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
      );
      head.position.set(0, 0.15, 1.9);
      g.add(head);

      return { group: g, body, id };
    };

    // Click raycasting for selecting 3D trains!
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const meshes = Array.from(trainMeshes.values()).map((t) => t.body);
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData?.trainId;
        if (hitId) setSelectedTrainId(hitId);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize observer
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 580;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation Loop
    let rafId = 0;
    let lastTime = performance.now();
    let smoothSimSec = simSecRef.current;
    let labelTick = 0;
    const tmpV = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // Sync smoothly with lighting mood & X-ray state
      const mc = MOOD_CONFIG[moodRef.current];
      scene.background = new THREE.Color(mc.bg);
      (scene.fog as THREE.FogExp2).color.setHex(mc.fog);
      groundMat.color.setHex(mc.groundColor);
      groundMat.opacity = xrayRef.current ? 0.44 : 0.95;
      tunnelCutMat.opacity = xrayRef.current ? 0.14 : 0.0;
      (tunnelEdges.material as THREE.LineBasicMaterial).opacity = xrayRef.current ? 0.55 : 0.08;
      ambientLight.intensity = mc.ambient;
      dirLight.color.setHex(mc.sunColor);
      dirLight.intensity = mc.sunIntensity;
      buildingMeshes.forEach(({ mesh, edge }) => {
        (mesh.material as THREE.MeshStandardMaterial).color.setHex(mc.buildingColor);
        (edge.material as THREE.LineBasicMaterial).color.setHex(mc.edgeColor);
      });

      // Advance simulation continuously at 60fps for ultra-fluid gliding train capsules!
      if (playingRef.current) {
        smoothSimSec = (smoothSimSec + dt * speedRef.current) % 86400;
      } else {
        smoothSimSec = simSecRef.current;
      }

      const liveTrains = computeLiveTrains({
        simSecOfDay: smoothSimSec,
        timetables: DEFAULT_TIMETABLES,
      });

      const activeIds = new Set(liveTrains.map((t) => t.id));
      trainMeshes.forEach((obj, id) => {
        if (!activeIds.has(id)) {
          trainGroup.remove(obj.group);
          trainMeshes.delete(id);
        }
      });

      liveTrains.forEach((t) => {
        let entry = trainMeshes.get(t.id);
        if (!entry) {
          entry = makeTrainCapsule(t.color, t.id);
          trainGroup.add(entry.group);
          trainMeshes.set(t.id, entry);
        }
        const [tx, tz] = latLngToXZ(t.lat, t.lng);
        // Smoothly interpolate height between elevated viaduct (+3.6) and underground tunnel (-4.2)
        const yFrom = getStationElevationY(t.currentStation.id);
        const yTo = getStationElevationY(t.nextStation.id);
        const segLen = Math.hypot(
          t.nextStation.lat - t.currentStation.lat,
          t.nextStation.lng - t.currentStation.lng
        ) || 1;
        const distDone = Math.hypot(
          t.lat - t.currentStation.lat,
          t.lng - t.currentStation.lng
        );
        const frac = Math.max(0, Math.min(1, distDone / segLen));
        const ty = yFrom + (yTo - yFrom) * frac + 0.72;

        entry.group.position.set(tx, ty, tz);
        const [nx, nz] = latLngToXZ(t.nextStation.lat, t.nextStation.lng);
        entry.group.lookAt(nx, ty, nz);

        const isSel = selectedIdRef.current === t.id;
        entry.group.scale.setScalar(isSel ? 1.55 : 1.0);
      });

      // Camera presets & cinematic orbit flythrough
      if (presetRef.current === 'flythrough') {
        const ang = now * 0.00014;
        camera.position.x = Math.cos(ang) * 128 + 10;
        camera.position.z = Math.sin(ang) * 128 - 4;
        camera.position.y = 58 + Math.sin(ang * 2) * 14;
        controls.target.set(10, 0, -4);
      } else if (cameraTargetRef.current) {
        camera.position.lerp(cameraTargetRef.current.pos, 0.06);
        controls.target.lerp(cameraTargetRef.current.look, 0.06);
        if (camera.position.distanceTo(cameraTargetRef.current.pos) < 0.8) {
          cameraTargetRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Throttle 2D projected label updates to ~15fps for low React overhead
      labelTick++;
      if (labelTick % 4 === 0) {
        const w = container.clientWidth || 900;
        const h = container.clientHeight || 580;
        const projected = labelAnchors
          .map((anc) => {
            tmpV.copy(anc.pos).project(camera);
            if (tmpV.z > 1) return null;
            return {
              id: anc.id,
              text: anc.text,
              kind: anc.kind,
              x: (tmpV.x * 0.5 + 0.5) * w,
              y: (-tmpV.y * 0.5 + 0.5) * h,
            };
          })
          .filter(Boolean) as { id: string; text: string; x: number; y: number; kind: 'park' | 'hub' }[];
        setLabels(projected);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  const isSelectedUnderground =
    selectedTrain && UNDERGROUND_STATION_IDS.has(selectedTrain.currentStation.id);

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <TiltCard maxTilt={0.8} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <SpellBadge variant="purple">
                <Box className="h-3 w-3" />
                Three.js WebGL 3D Engine
              </SpellBadge>
              <SpellBadge variant="emerald">
                {trainsSnapshot.length} Glowing Capsules Live
              </SpellBadge>
              <SpellBadge variant="sky">Underground CBD Cutaway</SpellBadge>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              3D Bengaluru Transit Digital Twin
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Orbit, tilt, and zoom across extruded Bengaluru Tech Parks, elevated Metro viaducts, and the <strong className="text-purple-200">Majestic underground tunnel</strong>. Click any glowing train capsule to inspect live telemetry.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-white/15 bg-black/55 px-3 py-2 font-mono text-xs font-bold text-emerald-300">
              {formatClockFromSec(simSec)} IST
            </div>
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition',
                isPlaying
                  ? 'border-amber-400/40 bg-amber-500/20 text-amber-100'
                  : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100'
              )}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <div className="flex rounded-xl border border-white/12 bg-black/45 p-0.5 text-[11px] font-mono">
              {([1, 5, 20] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeedMultiplier(sp)}
                  className={cn(
                    'rounded-lg px-2 py-1 transition cursor-pointer',
                    speedMultiplier === sp ? 'bg-violet-500/30 text-white font-bold' : 'text-zinc-400'
                  )}
                >
                  {sp}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Camera + Mood + X-Ray Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 mr-1 flex items-center gap-1">
              <Camera className="h-3 w-3" /> Camera:
            </span>
            {(
              [
                { id: 'city', label: 'City Isometric' },
                { id: 'majestic', label: 'Majestic Tunnel' },
                { id: 'itpl', label: 'ITPL Elevated' },
                { id: 'ecity', label: 'E-City Spine' },
                { id: 'flythrough', label: 'Auto Flythrough' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyCameraPreset(p.id)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer',
                  cameraPreset === p.id
                    ? 'border-violet-400/55 bg-violet-500/20 text-violet-100'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setXray((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition cursor-pointer',
                xray
                  ? 'border-purple-400/50 bg-purple-500/20 text-purple-200'
                  : 'border-white/10 bg-white/[0.04] text-zinc-400'
              )}
            >
              <Eye className="h-3 w-3" />
              Underground X-Ray {xray ? 'ON' : 'OFF'}
            </button>

            <div className="flex rounded-full border border-white/12 bg-black/45 p-0.5 text-[11px]">
              {(
                [
                  { id: 'night', icon: <Moon className="h-3 w-3" />, label: 'Night' },
                  { id: 'dusk', icon: <Sunset className="h-3 w-3" />, label: 'Dusk' },
                  { id: 'studio', icon: <Sun className="h-3 w-3" />, label: 'Studio' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMood(m.id)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 transition cursor-pointer',
                    mood === m.id ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-zinc-200'
                  )}
                >
                  {m.icon}
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </TiltCard>

      {/* 3D WebGL Canvas Stage */}
      <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#05070f] shadow-2xl">
        <div ref={mountRef} className="h-[540px] lg:h-[660px] w-full cursor-grab active:cursor-grabbing" />

        {/* Projected 2D Tech Park & Hub Labels */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {labels.map((lb) => (
            <div
              key={lb.id}
              style={{ transform: `translate(-50%, -100%) translate(${lb.x}px, ${lb.y}px)` }}
              className="absolute left-0 top-0"
            >
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold whitespace-nowrap backdrop-blur-md shadow-lg',
                  lb.kind === 'hub'
                    ? 'border-purple-400/50 bg-purple-950/85 text-purple-200'
                    : 'border-sky-400/35 bg-[#080c17]/80 text-sky-200'
                )}
              >
                {lb.kind === 'park' && <Building2 className="h-2.5 w-2.5 text-sky-300" />}
                {lb.text}
              </span>
            </div>
          ))}
        </div>

        {/* Floating Selected 3D Train Telemetry Card */}
        {selectedTrain && (
          <div className="absolute right-4 top-4 w-[290px] rounded-2xl border border-white/15 bg-[#080c17]/92 p-4 shadow-2xl backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="rounded px-2 py-0.5 font-mono text-xs font-bold text-white"
                    style={{ backgroundColor: selectedTrain.color }}
                  >
                    {selectedTrain.code}
                  </span>
                  <span className="text-[11px] font-semibold text-zinc-200">
                    {selectedTrain.lineName}
                  </span>
                </div>
                <div className="text-xs font-bold text-white mt-1.5">
                  To {selectedTrain.headsign}
                </div>
              </div>
              <button
                onClick={() => setSelectedTrainId(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono mb-3">
              <div className="rounded-xl bg-black/45 p-2 border border-white/[0.07]">
                <div className="text-[9px] text-zinc-500 flex items-center gap-1">
                  <Gauge className="h-2.5 w-2.5 text-sky-300" /> Speed
                </div>
                <div className="font-bold text-white mt-0.5">{selectedTrain.speedKmh} km/h</div>
              </div>
              <div className="rounded-xl bg-black/45 p-2 border border-white/[0.07]">
                <div className="text-[9px] text-zinc-500">Elevation</div>
                <div className={cn('font-bold mt-0.5', isSelectedUnderground ? 'text-purple-300' : 'text-emerald-300')}>
                  {isSelectedUnderground ? '-14m Tunnel' : '+12m Viaduct'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Next Stops</div>
              {selectedTrain.upcomingStops.slice(0, 3).map((st) => (
                <div
                  key={st.station.id}
                  className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="text-zinc-200 truncate">{st.station.shortName}</span>
                  <span className="font-mono font-bold text-emerald-300 shrink-0 ml-2">
                    {st.isCurrentStop ? 'NOW' : formatCountdown(st.etaSec)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bottom Legend */}
        <div className="pointer-events-none absolute bottom-4 left-4 flex flex-wrap items-center gap-3 rounded-xl border border-white/12 bg-[#080c17]/88 px-3.5 py-2 text-[10px] font-medium text-zinc-300 backdrop-blur-md">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#a855f7]" />
            Purple Viaduct
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#10b981]" />
            Green Viaduct
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
            Yellow Viaduct
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="flex items-center gap-1 text-zinc-400">
            <TrainFront className="h-3 w-3 text-sky-300" />
            Drag to orbit · Scroll to zoom · Click glowing capsule
          </span>
        </div>
      </div>
    </div>
  );
}
