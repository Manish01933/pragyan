import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  UNIFIED_OUTER_HEIGHT,
  UNIFIED_OUTER_WIDTH,
  buildClassroomEnvironment,
  type GraphicsQualityTier,
} from '../three/classroomEnvironment';
import type {
  ProfessorAnimationState,
  ProfessorControllerInput,
} from '../three/professorAnimationController';
import { HumanProfessorTeacher } from '../three/humanProfessorTeacher';
import {
  InteractiveWhiteboardController,
  type BoardColorTheme,
  type BoardLivePayload,
} from '../three/whiteboardCanvas';
import type { RobotEmotion, TeachingAction, TeachingLanguage } from '../types/classroom';

export type { BoardColorTheme, GraphicsQualityTier };
export type CameraPreset = 'classroom' | 'whiteboard' | 'teacher';
export type Interactive3DObjectId =
  | 'left_wall_charts'
  | 'right_wall_charts'
  | 'globe';

type ViewportTier = 'mobile' | 'tablet' | 'desktop';

interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

interface ResponsiveClassroomLayout {
  tier: ViewportTier;
  fov: number;
  robotScale: number;
  chairPos: [number, number, number];
  boardAnchor: [number, number];
  boardPos: [number, number, number];
  boardScale: number;
  maxDistance: number;
  presets: Record<CameraPreset, CameraGoal>;
}

/**
 * Computes responsive auto-adjustable classroom & unified blackboard framing for every
 * screen size (mobile portrait/landscape, tablet, laptop, and desktop) so the single
 * unified GURUGYAN AI + blackboard frame occupies ~94-96% classroom width on portrait/tablet
 * and ~65-70% of wall height across all screens, with Professor Nova grounded lower-left.
 */
function computeResponsiveLayout(width: number, height: number): ResponsiveClassroomLayout {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const aspect = safeW / safeH;

  const isDesktop = safeW >= 1024 && aspect >= 1.22;
  const isMobile = safeW < 640;
  const tier: ViewportTier = isDesktop ? 'desktop' : isMobile ? 'mobile' : 'tablet';

  if (tier === 'desktop') {
    const fov = 46;
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    const tanHalfH = Math.max(0.25, tanHalfV * aspect);

    const boardScale = 0.92;
    const halfOuterW = UNIFIED_OUTER_WIDTH * boardScale * 0.5;
    const halfOuterH = UNIFIED_OUTER_HEIGHT * boardScale * 0.5;
    const boardPos: [number, number, number] = [0.0, 2.44, -1.96];

    // Frame unified board prominently (~65% vertical viewport, ~69% of front wall height) with Nova visible lower-left
    const distForWidth = halfOuterW / (0.94 * tanHalfH);
    const distForHeight = halfOuterH / (0.61 * tanHalfV);
    const classroomCamZ = THREE.MathUtils.clamp(
      boardPos[2] + Math.max(distForWidth, distForHeight),
      4.15,
      5.4
    );

    const boardZoomDistW = halfOuterW / (0.95 * tanHalfH);
    const boardZoomDistH = halfOuterH / (0.84 * tanHalfV);
    const boardCamZ = THREE.MathUtils.clamp(
      boardPos[2] + Math.max(boardZoomDistW, boardZoomDistH),
      2.2,
      4.4
    );

    return {
      tier,
      fov,
      robotScale: 0.86,
      chairPos: [-1.76, 0, -0.78],
      boardAnchor: [-0.52, -1.2],
      boardPos,
      boardScale,
      maxDistance: Math.max(9.0, classroomCamZ + 2.6),
      presets: {
        classroom: {
          pos: new THREE.Vector3(0.0, 1.84, classroomCamZ),
          target: new THREE.Vector3(0.0, 2.16, boardPos[2]),
        },
        whiteboard: {
          pos: new THREE.Vector3(boardPos[0], boardPos[1], boardCamZ),
          target: new THREE.Vector3(boardPos[0], boardPos[1], boardPos[2]),
        },
        teacher: {
          pos: new THREE.Vector3(-1.6, 1.32, 0.88),
          target: new THREE.Vector3(-1.76, 1.12, -0.78),
        },
      },
    };
  }

  const isPortrait = aspect < 0.9;
  const fov = tier === 'mobile' ? (isPortrait ? 50 : 46) : isPortrait ? 46 : 46;
  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
  const tanHalfH = Math.max(0.16, tanHalfV * aspect);

  const robotScale = tier === 'mobile' ? (isPortrait ? 0.78 : 0.82) : isPortrait ? 0.78 : 0.84;
  const chairPos: [number, number, number] =
    tier === 'mobile'
      ? isPortrait
        ? [-1.36, 0, -0.58]
        : [-1.68, 0, -0.78]
      : isPortrait
      ? [-1.44, 0, -0.62]
      : [-1.68, 0, -0.78];
  const boardAnchor: [number, number] = [-0.46, -1.2];

  const boardScale =
    tier === 'mobile' ? (isPortrait ? 0.88 : 0.9) : isPortrait ? 0.9 : 0.92;
  const boardPos: [number, number, number] =
    tier === 'mobile'
      ? isPortrait
        ? [0.0, 2.38, -1.96]
        : [0.0, 2.4, -1.96]
      : isPortrait
      ? [0.0, 2.4, -1.96]
      : [0.0, 2.42, -1.96];

  const halfOuterW = UNIFIED_OUTER_WIDTH * boardScale * 0.5;
  const halfOuterH = UNIFIED_OUTER_HEIGHT * boardScale * 0.5;

  // Target 94-96% classroom width on portrait/tablet and ~65-70% of wall height
  const hFill = isPortrait ? 0.95 : 0.94;
  const vFill = isPortrait ? 0.65 : 0.62;
  const distForWidth = halfOuterW / (hFill * tanHalfH);
  const distForHeight = halfOuterH / (vFill * tanHalfV);
  const camZ = THREE.MathUtils.clamp(
    boardPos[2] + Math.max(distForWidth, distForHeight),
    4.0,
    isPortrait ? 10.2 : 6.4
  );

  const classroomCamY = isPortrait ? (tier === 'mobile' ? 1.98 : 1.94) : 1.86;
  const classroomTargetY = isPortrait ? (tier === 'mobile' ? 2.12 : 2.16) : 2.14;

  const boardDistW = halfOuterW / (0.96 * tanHalfH);
  const boardDistH = halfOuterH / (0.86 * tanHalfV);
  const boardDist = THREE.MathUtils.clamp(Math.max(boardDistW, boardDistH), 2.4, 9.8);
  const boardCamZ = boardPos[2] + boardDist;

  const teacherDist = THREE.MathUtils.clamp(
    0.42 / (0.68 * tanHalfH),
    1.45,
    isPortrait ? 2.02 : 1.75
  );
  const teacherCamZ = chairPos[2] + teacherDist;

  const maxDistance = Math.max(9.2, camZ + 1.4, boardDist + 1.2);

  return {
    tier,
    fov,
    robotScale,
    chairPos,
    boardAnchor,
    boardPos,
    boardScale,
    maxDistance,
    presets: {
      classroom: {
        pos: new THREE.Vector3(0.0, classroomCamY, camZ),
        target: new THREE.Vector3(0.0, classroomTargetY, boardPos[2]),
      },
      whiteboard: {
        pos: new THREE.Vector3(
          boardPos[0],
          boardPos[1] - (isPortrait ? 0.02 : 0.0),
          boardCamZ
        ),
        target: new THREE.Vector3(
          boardPos[0],
          boardPos[1] - (isPortrait ? 0.06 : 0.02),
          boardPos[2]
        ),
      },
      teacher: {
        pos: new THREE.Vector3(
          chairPos[0] + (isPortrait ? 0.05 : 0.12),
          isPortrait ? 1.26 : 1.3,
          teacherCamZ
        ),
        target: new THREE.Vector3(
          chairPos[0],
          isPortrait ? 1.08 : 1.12,
          chairPos[2]
        ),
      },
    },
  };
}

export function detectInitialQualityTier(): GraphicsQualityTier {
  if (typeof window === 'undefined') return 'balanced';
  try {
    const saved = localStorage.getItem('roboclass_quality_tier') as GraphicsQualityTier | null;
    if (saved === 'high' || saved === 'balanced' || saved === 'performance') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }

  const isTouchMobile =
    window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768;
  const deviceMemory =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
      : 8;
  const cpuCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;

  if (isTouchMobile && (deviceMemory <= 4 || cpuCores <= 4)) {
    return 'performance';
  }
  if (isTouchMobile || deviceMemory <= 4) {
    return 'balanced';
  }
  return 'high';
}

export interface ClassroomSceneHandle {
  applyWhiteboardAction: (action: TeachingAction) => void;
  clearWhiteboard: (heading?: string) => void;
  setLanguageWelcome: (language: TeachingLanguage) => void;
  setBoardColorTheme: (theme: BoardColorTheme) => void;
  getBoardLivePayload: () => BoardLivePayload;
}

export interface ClassroomScene3DProps {
  cameraPreset: CameraPreset;
  onCameraPresetChange: (preset: CameraPreset) => void;
  qualityTier: GraphicsQualityTier;
  boardColorTheme?: BoardColorTheme;
  robotState: ProfessorAnimationState;
  robotEmotion: RobotEmotion;
  isSpeaking: boolean;
  studentSpeaking?: boolean;
  initialLanguage?: TeachingLanguage;
  activeSubject?: string;
  audioAmplitudeRef: React.MutableRefObject<number>;
  sceneHandleRef: React.MutableRefObject<ClassroomSceneHandle | null>;
  splitBoardActive?: boolean;
  onInspect3DObject?: (objectId: Interactive3DObjectId) => void;
  onBoardStateChange?: (payload: BoardLivePayload) => void;
}

const _rayPointer = new THREE.Vector2();

export function ClassroomScene3D({
  cameraPreset,
  onCameraPresetChange,
  qualityTier,
  boardColorTheme = 'black',
  robotState,
  robotEmotion,
  isSpeaking,
  studentSpeaking = false,
  initialLanguage = 'English',
  activeSubject,
  audioAmplitudeRef,
  sceneHandleRef,
  splitBoardActive = false,
  onInspect3DObject,
  onBoardStateChange,
}: ClassroomScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoveredObjectLabel, setHoveredObjectLabel] = useState<string | null>(null);
  const updateSubjectThemeRef = useRef<((subject?: string) => void) | null>(null);
  const activeSubjectRef = useRef<string | undefined>(activeSubject);
  const boardColorThemeRef = useRef<BoardColorTheme>(boardColorTheme);
  const whiteboardControllerRef = useRef<InteractiveWhiteboardController | null>(null);

  const controllerInputRef = useRef<ProfessorControllerInput>({
    state: robotState,
    emotion: robotEmotion,
    speaking: isSpeaking,
    studentSpeaking,
    audioAmplitude: 0,
    boardTargetX: 0,
    boardTargetY: 0,
  });

  const activePresetRef = useRef<CameraPreset>(cameraPreset);
  const splitBoardActiveRef = useRef<boolean>(splitBoardActive);
  const transitionActiveRef = useRef<boolean>(false);
  const onPresetChangeRef = useRef(onCameraPresetChange);
  const onInspectRef = useRef(onInspect3DObject);
  const onBoardStateChangeRef = useRef(onBoardStateChange);

  useEffect(() => {
    controllerInputRef.current.state = robotState;
    controllerInputRef.current.emotion = robotEmotion;
    controllerInputRef.current.speaking = isSpeaking;
    controllerInputRef.current.studentSpeaking = studentSpeaking;
  }, [robotState, robotEmotion, isSpeaking, studentSpeaking]);

  useEffect(() => {
    onPresetChangeRef.current = onCameraPresetChange;
  }, [onCameraPresetChange]);

  useEffect(() => {
    onInspectRef.current = onInspect3DObject;
  }, [onInspect3DObject]);

  useEffect(() => {
    onBoardStateChangeRef.current = onBoardStateChange;
  }, [onBoardStateChange]);

  useEffect(() => {
    boardColorThemeRef.current = boardColorTheme;
    whiteboardControllerRef.current?.setBoardColorTheme(boardColorTheme);
  }, [boardColorTheme]);

  useEffect(() => {
    activePresetRef.current = cameraPreset;
    transitionActiveRef.current = true;
  }, [cameraPreset]);

  useEffect(() => {
    splitBoardActiveRef.current = splitBoardActive;
    transitionActiveRef.current = true;
  }, [splitBoardActive]);

  useEffect(() => {
    activeSubjectRef.current = activeSubject;
    updateSubjectThemeRef.current?.(activeSubject);
  }, [activeSubject]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const isPerfMode = qualityTier === 'performance';
    const isHighMode = qualityTier === 'high';

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isPerfMode,
        powerPreference: isPerfMode ? 'default' : 'high-performance',
      });
    } catch {
      setWebglError(
        'WebGL is unavailable on this browser. Please enable hardware acceleration to view the 3D classroom.'
      );
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const getMaxDpr = (_w: number) => {
      if (isSoftwareGl) return 1;
      if (isPerfMode) return 1.75;
      return 2.25;
    };

    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, getMaxDpr(initW)));
    renderer.shadowMap.enabled = !isSoftwareGl && !isPerfMode;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(initW, initH);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x072b32);
    scene.fog = new THREE.Fog(0x072b32, 18, 42);

    // Studio Environment IBL Reflections for metallic silver, gold foil, brass & clearcoat ceramic
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    let currentLayout = computeResponsiveLayout(initW, initH);

    const camera = new THREE.PerspectiveCamera(
      currentLayout.fov,
      initW / initH,
      0.2,
      36
    );
    const resolveActiveGoal = (layout: ResponsiveClassroomLayout): CameraGoal => {
      if (splitBoardActiveRef.current) {
        const [cx, , cz] = layout.chairPos;
        if (layout.tier === 'desktop') {
          return {
            pos: new THREE.Vector3(cx + 0.22, 1.38, cz + 2.15),
            target: new THREE.Vector3(cx, 1.06, cz),
          };
        }
        return {
          pos: new THREE.Vector3(cx + 0.08, 1.34, cz + 1.95),
          target: new THREE.Vector3(cx, 1.18, cz),
        };
      }
      return layout.presets[activePresetRef.current];
    };

    const getSplitViewOffset = (w: number, h: number): { x: number; y: number } => {
      if (!splitBoardActiveRef.current) return { x: 0, y: 0 };
      if (w >= 1024) {
        // Smart board occupies left 63%; center teacher in right 37% pane (center at 81.5% width)
        return { x: -w * 0.315, y: 0 };
      }
      // Mobile/tablet top live teacher strip center (~12.5% height)
      return { x: 0, y: h * 0.34 };
    };

    const initOffset = getSplitViewOffset(initW, initH);
    let currentOffsetX = initOffset.x;
    let currentOffsetY = initOffset.y;
    let viewOffsetApplied = false;
    const applyCameraOffset = (w: number, h: number, ox: number, oy: number) => {
      if (Math.abs(ox) < 0.5 && Math.abs(oy) < 0.5) {
        if (viewOffsetApplied) {
          camera.clearViewOffset();
          camera.updateProjectionMatrix();
          viewOffsetApplied = false;
        }
        return;
      }
      camera.setViewOffset(w, h, Math.round(ox), Math.round(oy), w, h);
      viewOffsetApplied = true;
    };

    const initialGoal = resolveActiveGoal(currentLayout);
    camera.position.copy(initialGoal.pos);
    applyCameraOffset(initW, initH, currentOffsetX, currentOffsetY);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initialGoal.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.45;
    controls.maxDistance = currentLayout.maxDistance;
    controls.maxPolarAngle = Math.PI * 0.53;
    controls.minPolarAngle = Math.PI * 0.24;
    controls.minAzimuthAngle = -Math.PI * 0.34;
    controls.maxAzimuthAngle = Math.PI * 0.34;
    controls.enablePan = false;
    controls.enableRotate = !splitBoardActiveRef.current;
    controls.enableZoom = !splitBoardActiveRef.current;

    const handleControlStart = () => {
      transitionActiveRef.current = false;
    };
    controls.addEventListener('start', handleControlStart);

    // === DEEP TEAL GREEN, WARM NATURAL OAK, WARM IVORY & METALLIC GOLD LIGHTING RIG ===
    const hemiLight = new THREE.HemisphereLight(0xfaf3e3, 0x10363c, 0.96);
    hemiLight.position.set(0, 5.2, 0);
    scene.add(hemiLight);

    // Crisp Warm Daylight Key Light casting soft shadows across Professor Nova & tiled floor
    const studioKeyLight = new THREE.DirectionalLight(0xfff1d6, 1.3);
    studioKeyLight.position.set(-2.2, 4.3, 3.6);
    studioKeyLight.castShadow = !isSoftwareGl && !isPerfMode;
    const shadowRes = isHighMode ? 2048 : 1024;
    studioKeyLight.shadow.mapSize.set(shadowRes, shadowRes);
    studioKeyLight.shadow.camera.near = 0.5;
    studioKeyLight.shadow.camera.far = 14;
    studioKeyLight.shadow.camera.left = -4.8;
    studioKeyLight.shadow.camera.right = 4.8;
    studioKeyLight.shadow.camera.top = 4.5;
    studioKeyLight.shadow.camera.bottom = -3.5;
    studioKeyLight.shadow.bias = -0.0004;
    studioKeyLight.shadow.normalBias = 0.02;
    scene.add(studioKeyLight);

    // Neutral Warm-Ivory Fill Balance (keeps floor warm-grey & walls deep teal, avoids turquoise tint)
    const cyanFillLight = new THREE.DirectionalLight(0xeae6dd, 0.42);
    cyanFillLight.position.set(3.4, 3.6, 2.8);
    scene.add(cyanFillLight);

    // Warm Golden Rim Light tracing metallic board frame & natural oak panels
    const rimLight = new THREE.DirectionalLight(0xf2c975, 0.58);
    rimLight.position.set(0.0, 3.6, -2.6);
    scene.add(rimLight);

    // Warm Circular LED Ceiling Bounce Light
    const deskShowcaseLight = new THREE.PointLight(0xffefd0, 1.0, 9.0, 1.3);
    deskShowcaseLight.position.set(0, 3.65, 0.65);
    scene.add(deskShowcaseLight);

    if (!isSoftwareGl && isHighMode) {
      RectAreaLightUniformsLib.init();
      const ceilingSoftbox = new THREE.RectAreaLight(0xffefc7, 1.45, 3.2, 2.0);
      ceilingSoftbox.position.set(0.15, 4.35, -0.35);
      ceilingSoftbox.lookAt(0, 1.2, -0.4);
      scene.add(ceilingSoftbox);
    }

    // Build 3D Classroom Environment & Ultra-Crisp 4K Interactive Blackboard
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const maxTextureSize = isSoftwareGl ? 2048 : renderer.capabilities.maxTextureSize || 4096;
    const whiteboard = new InteractiveWhiteboardController(
      maxAnisotropy,
      initialLanguage,
      (payload) => {
        onBoardStateChangeRef.current?.(payload);
      },
      maxTextureSize,
      boardColorThemeRef.current
    );
    whiteboardControllerRef.current = whiteboard;
    const {
      roomGroup,
      boardGroup,
      chairGroup,
      whiteboardSurfaceMesh,
      interactiveTargets,
      updateSubjectTheme,
      disposables,
    } = buildClassroomEnvironment(whiteboard.texture, maxAnisotropy, {
      qualityTier,
      lowEndMobile: isPerfMode,
    });
    updateSubjectThemeRef.current = updateSubjectTheme;
    updateSubjectTheme(activeSubjectRef.current);
    scene.add(roomGroup);

    // Genuine animated 3D teacher (moving hands, gesturing, walking, blinking & lip-syncing)
    const professor = new HumanProfessorTeacher(maxAnisotropy, isPerfMode);
    scene.add(professor.group);

    // Gentle idle rotation on the 3D Earth Globe
    const globeMesh = interactiveTargets.globeMesh;

    const applySceneLayout = (layout: ResponsiveClassroomLayout, snapCamera: boolean) => {
      currentLayout = layout;
      boardGroup.position.set(layout.boardPos[0], layout.boardPos[1], layout.boardPos[2]);
      boardGroup.scale.setScalar(layout.boardScale);

      chairGroup.position.set(layout.chairPos[0], layout.chairPos[1], layout.chairPos[2]);
      chairGroup.scale.setScalar(layout.robotScale);

      professor.setResponsiveLayout(
        layout.robotScale,
        layout.chairPos[0],
        layout.chairPos[2],
        layout.boardAnchor[0],
        layout.boardAnchor[1],
        snapCamera
      );

      controls.maxDistance = layout.maxDistance;
      if (snapCamera) {
        const goal = resolveActiveGoal(layout);
        camera.position.copy(goal.pos);
        controls.target.copy(goal.target);
        controls.update();
      } else {
        transitionActiveRef.current = true;
      }
    };

    applySceneLayout(currentLayout, true);

    sceneHandleRef.current = {
      applyWhiteboardAction: (action) => whiteboard.applyAction(action),
      clearWhiteboard: (heading) => whiteboard.clear(heading),
      setLanguageWelcome: (lang) => whiteboard.loadLanguageWelcome(lang),
      setBoardColorTheme: (theme) => whiteboard.setBoardColorTheme(theme),
      getBoardLivePayload: () => ({
        snapshot: whiteboard.getSnapshot(),
        diagramDataUrl: whiteboard.getDiagramDataUrl(),
      }),
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // === INTERACTIVE 3D OBJECT RAYCASTING (Click & Hover Inspection) ===
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const resolveHitInteractiveTarget = (): {
      kind: 'whiteboard' | 'teacher' | Interactive3DObjectId;
      label: string;
    } | null => {
      if (raycaster.intersectObject(professor.group, true).length > 0) {
        return {
          kind: 'teacher',
          label: 'Professor Nova — Click to Focus',
        };
      }
      if (raycaster.intersectObject(whiteboardSurfaceMesh, false).length > 0) {
        return {
          kind: 'whiteboard',
          label: 'Interactive Chalk Blackboard — Click to Zoom',
        };
      }
      if (
        interactiveTargets.leftWallChartsMesh &&
        raycaster.intersectObject(interactiveTargets.leftWallChartsMesh, false).length > 0
      ) {
        return {
          kind: 'left_wall_charts',
          label: 'Solar System, Human Anatomy & Periodic Table — Click to Study',
        };
      }
      if (
        interactiveTargets.rightWallChartsMesh &&
        raycaster.intersectObject(interactiveTargets.rightWallChartsMesh, false).length > 0
      ) {
        return {
          kind: 'right_wall_charts',
          label: 'ISRO, BrahMos, Math & Physics Wall Charts — Click to Study',
        };
      }
      if (
        interactiveTargets.globeMesh &&
        raycaster.intersectObject(interactiveTargets.globeMesh, false).length > 0
      ) {
        return {
          kind: 'globe',
          label: '3D Earth Globe — Click for Geography & World GK',
        };
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 75) return;
      lastHoverCheck = now;

      const rect = renderer.domElement.getBoundingClientRect();
      _rayPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayPointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayPointer, camera);

      const hit = resolveHitInteractiveTarget();
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        setHoveredObjectLabel(hit.label);
      } else {
        renderer.domElement.style.cursor = '';
        setHoveredObjectLabel(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _rayPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _rayPointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayPointer, camera);

      const hit = resolveHitInteractiveTarget();
      if (!hit) return;

      if (hit.kind === 'whiteboard') {
        onPresetChangeRef.current(
          activePresetRef.current === 'whiteboard' ? 'classroom' : 'whiteboard'
        );
      } else if (hit.kind === 'teacher') {
        onPresetChangeRef.current(
          activePresetRef.current === 'teacher' ? 'classroom' : 'teacher'
        );
      } else {
        onInspectRef.current?.(hit.kind);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D viewport paused while graphics memory resets. Restoring...');
    };
    const onContextRestored = () => {
      setWebglError(null);
      syncViewportSize();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const syncViewportSize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const nextLayout = computeResponsiveLayout(w, h);
      const tierChanged = nextLayout.tier !== currentLayout.tier;

      camera.aspect = w / h;
      camera.fov = nextLayout.fov;
      const targetOff = getSplitViewOffset(w, h);
      currentOffsetX = targetOff.x;
      currentOffsetY = targetOff.y;
      if (Math.abs(currentOffsetX) >= 0.5 || Math.abs(currentOffsetY) >= 0.5) {
        camera.setViewOffset(w, h, Math.round(currentOffsetX), Math.round(currentOffsetY), w, h);
        viewOffsetApplied = true;
      } else {
        camera.clearViewOffset();
        viewOffsetApplied = false;
        camera.updateProjectionMatrix();
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, getMaxDpr(w)));
      renderer.setSize(w, h);
      applySceneLayout(nextLayout, tierChanged);
      renderer.render(scene, camera);
    };
    const resizeObserver = new ResizeObserver(syncViewportSize);
    resizeObserver.observe(container);
    window.addEventListener('resize', syncViewportSize);
    window.addEventListener('orientationchange', syncViewportSize);

    let frameId = 0;
    let disposed = false;
    let pausedByTabHidden = document.hidden;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      if (disposed || pausedByTabHidden) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || pausedByTabHidden) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed || pausedByTabHidden) return;
      const delta = Math.min(clock.getDelta(), 0.1);

      whiteboard.update(delta);

      if (globeMesh) {
        globeMesh.rotation.y += delta * 0.25;
      }

      controllerInputRef.current.audioAmplitude = audioAmplitudeRef.current;
      controllerInputRef.current.boardTargetX = whiteboard.state.penNormalizedX;
      controllerInputRef.current.boardTargetY = whiteboard.state.penNormalizedY;
      professor.update(delta, controllerInputRef.current);

      controls.enableRotate = !splitBoardActiveRef.current;
      controls.enableZoom = !splitBoardActiveRef.current;

      if (container) {
        const cw = Math.max(1, container.clientWidth);
        const ch = Math.max(1, container.clientHeight);
        const targetOff = getSplitViewOffset(cw, ch);
        const nextOx = THREE.MathUtils.damp(currentOffsetX, targetOff.x, 6.2, delta);
        const nextOy = THREE.MathUtils.damp(currentOffsetY, targetOff.y, 6.2, delta);
        if (Math.abs(nextOx - currentOffsetX) > 0.35 || Math.abs(nextOy - currentOffsetY) > 0.35) {
          currentOffsetX = nextOx;
          currentOffsetY = nextOy;
          applyCameraOffset(cw, ch, currentOffsetX, currentOffsetY);
        } else if (
          Math.abs(targetOff.x) < 0.5 &&
          Math.abs(targetOff.y) < 0.5 &&
          viewOffsetApplied
        ) {
          currentOffsetX = 0;
          currentOffsetY = 0;
          applyCameraOffset(cw, ch, 0, 0);
        }
      }

      if (transitionActiveRef.current) {
        const goal = resolveActiveGoal(currentLayout);
        const dampLambda = 5.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, dampLambda, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, dampLambda, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, dampLambda, delta);

        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          goal.target.x,
          dampLambda,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          goal.target.y,
          dampLambda,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          goal.target.z,
          dampLambda,
          delta
        );

        if (
          camera.position.distanceTo(goal.pos) < 0.015 &&
          controls.target.distanceTo(goal.target) < 0.015
        ) {
          camera.position.copy(goal.pos);
          controls.target.copy(goal.target);
          transitionActiveRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const onVisibilityChange = () => {
      pausedByTabHidden = document.hidden;
      if (!pausedByTabHidden && !disposed) {
        clock.getDelta();
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!pausedByTabHidden) {
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      window.removeEventListener('resize', syncViewportSize);
      window.removeEventListener('orientationchange', syncViewportSize);
      controls.removeEventListener('start', handleControlStart);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      professor.dispose();
      whiteboard.dispose();
      envRT.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      updateSubjectThemeRef.current = null;
      sceneHandleRef.current = null;
    };
  }, [audioAmplitudeRef, initialLanguage, qualityTier, sceneHandleRef]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#072b32]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Quiet Desktop Interactive 3D Object Hover Label */}
      {hoveredObjectLabel && (
        <div className="pointer-events-none fixed top-[calc(3.4rem+env(safe-area-inset-top))] left-1/2 z-10 hidden -translate-x-1/2 sm:block">
          <div className="rounded-lg border border-amber-400/55 bg-[#062329]/95 px-3 py-1 text-xs font-medium text-amber-100 shadow-lg">
            {hoveredObjectLabel}
          </div>
        </div>
      )}

      {webglError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#062329]/92 p-6 text-center">
          <div className="max-w-md rounded-xl border border-amber-500/35 bg-[#093239] p-6">
            <h2 className="font-display text-lg font-semibold text-white">
              3D Classroom Fallback Notice
            </h2>
            <p className="mt-2 text-sm text-stone-200">{webglError}</p>
            <p className="mt-3 text-xs text-stone-300">
              You can still ask Professor Nova questions using the microphone or text dock below.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default ClassroomScene3D;
