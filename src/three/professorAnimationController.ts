import * as THREE from 'three';
import type { RobotEmotion, RobotGesture } from '../types/classroom';

export type ProfessorAnimationState =
  | 'IDLE'
  | 'WELCOME'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'EXPLAINING'
  | 'WRITING'
  | 'CELEBRATING';

export const ALL_PROFESSOR_ANIMATION_STATES: ProfessorAnimationState[] = [
  'IDLE',
  'WELCOME',
  'LISTENING',
  'THINKING',
  'SPEAKING',
  'EXPLAINING',
  'WRITING',
  'CELEBRATING',
];

export type VisemeShape = 'sil' | 'aa' | 'ee' | 'oo' | 'fv' | 'mbp';

export interface VisemeFrame {
  mouthOpen: number; // 0..1 vertical jaw/lip opening
  mouthWidth: number; // 0.7..1.25 horizontal lip stretch
  smileAmount: number; // 0..1 natural warm smile curve
  viseme: VisemeShape;
  isPhonemeSynced: boolean;
}

export interface ProfessorControllerInput {
  state: ProfessorAnimationState;
  emotion: RobotEmotion;
  speaking: boolean;
  studentSpeaking?: boolean;
  audioAmplitude: number; // 0..1 from Web Audio AnalyserNode
  boardTargetX: number; // -1..1 normalized board X
  boardTargetY: number; // -1..1 normalized board Y
}

export interface ProfessorPoseTarget {
  // Root world transform (seated naturally behind wooden teacher desk vs standing at blackboard)
  rootX: number;
  rootZ: number;
  rootYaw: number;
  standFactor: number; // 0 = seated in chair, 1 = standing upright
  walkStride: number; // sinusoidal leg swing while transitioning position

  // Spine, Neck & Head
  torsoYaw: number;
  torsoPitch: number;
  torsoRoll: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  eyeGazeX: number; // -1..1 looking left/right toward student vs board
  eyeGazeY: number; // -1..1 looking up/down

  // Arms (left = viewer's left / desk side; right = viewer's right / blackboard gesture side)
  leftShoulderX: number;
  leftShoulderZ: number;
  leftElbowX: number;
  leftHandSpread: number;

  rightShoulderX: number;
  rightShoulderZ: number;
  rightElbowX: number;
  rightHandMode: 'relaxed' | 'open' | 'point' | 'hold_chalk';
  showChalk: boolean;

  // Facial Expression & Speech Lip-Sync
  faceEmotion: RobotEmotion;
  browLiftLeft: number; // -0.5..1
  browLiftRight: number; // -0.5..1
  viseme: VisemeFrame;
}

// Classroom anchor coordinates behind the wooden teacher desk
export const CHAIR_ANCHOR = { x: -0.78, z: -0.58, yaw: 0.12 };
export const BOARD_ANCHOR = { x: -0.36, z: -1.18, yaw: 0.56 };

/**
 * Maps teaching gesture metadata cleanly into the 8-state professor animation controller.
 */
export function mapGestureToAnimationState(
  gesture: RobotGesture,
  speaking: boolean,
  emotion: RobotEmotion
): ProfessorAnimationState {
  if (gesture === 'wave') return 'WELCOME';
  if (gesture === 'write_board') return 'WRITING';
  if (gesture === 'point_board') return 'EXPLAINING';
  if (gesture === 'celebrate' || emotion === 'celebrating') return 'CELEBRATING';
  if (emotion === 'thinking') return 'THINKING';
  if (gesture === 'listen') return 'LISTENING';
  if (speaking || gesture === 'explain') return 'SPEAKING';
  return 'IDLE';
}

export class ProfessorAnimationController {
  private elapsed = 0;
  private chairAnchor = { ...CHAIR_ANCHOR };
  private boardAnchor = { ...BOARD_ANCHOR };
  private currentRootX = CHAIR_ANCHOR.x;
  private currentRootZ = CHAIR_ANCHOR.z;
  private currentStand = 0;
  private walkPhase = 0;

  public setAnchors(
    chair: { x: number; z: number; yaw?: number },
    board: { x: number; z: number; yaw?: number },
    snapImmediately = false
  ) {
    this.chairAnchor = {
      x: chair.x,
      z: chair.z,
      yaw: chair.yaw ?? CHAIR_ANCHOR.yaw,
    };
    this.boardAnchor = {
      x: board.x,
      z: board.z,
      yaw: board.yaw ?? BOARD_ANCHOR.yaw,
    };
    if (snapImmediately || this.currentStand < 0.15) {
      this.currentRootX = this.chairAnchor.x;
      this.currentRootZ = this.chairAnchor.z;
    }
  }

  public computePose(delta: number, input: ProfessorControllerInput): ProfessorPoseTarget {
    this.elapsed += delta;
    const t = this.elapsed;
    const st = input.state;
    const amp = input.speaking ? Math.max(0.14, input.audioAmplitude) : 0;

    // Stand smoothly to write on blackboard or explain a far-right diagram; otherwise sit naturally behind desk
    const wantsStanding =
      st === 'WRITING' || (st === 'EXPLAINING' && Math.abs(input.boardTargetX) > 0.38);
    const targetRootX = wantsStanding ? this.boardAnchor.x : this.chairAnchor.x;
    const targetRootZ = wantsStanding ? this.boardAnchor.z : this.chairAnchor.z;
    const targetStand = wantsStanding ? 1 : 0;

    const prevX = this.currentRootX;
    const prevZ = this.currentRootZ;
    const moveSpeed = wantsStanding ? 2.6 : 2.4;

    this.currentStand = THREE.MathUtils.damp(this.currentStand, targetStand, 3.6, delta);
    const canMoveHorizontal = wantsStanding ? this.currentStand > 0.34 : true;
    if (canMoveHorizontal) {
      this.currentRootX = THREE.MathUtils.damp(this.currentRootX, targetRootX, moveSpeed, delta);
      this.currentRootZ = THREE.MathUtils.damp(this.currentRootZ, targetRootZ, moveSpeed, delta);
    }

    const moveDist = Math.hypot(this.currentRootX - prevX, this.currentRootZ - prevZ);
    const moveVelocity = delta > 0.0001 ? moveDist / delta : 0;
    const isWalking = moveVelocity > 0.06;
    if (isWalking) {
      this.walkPhase += delta * Math.min(9.5, 4.2 + moveVelocity * 4.2);
    }
    const walkStride = isWalking
      ? Math.sin(this.walkPhase) * Math.min(0.42, moveVelocity * 0.38)
      : 0;

    // Natural seated female professor posture on the classroom executive chair (no front desk)
    let rootYaw = wantsStanding ? this.boardAnchor.yaw : this.chairAnchor.yaw;
    let torsoYaw = Math.sin(t * 0.55) * 0.028;
    let torsoPitch = Math.sin(t * 1.45) * 0.014; // Subtle natural breathing
    let torsoRoll = 0;
    let headYaw = -0.05 + Math.sin(t * 0.65) * 0.045;
    let headPitch = Math.sin(t * 1.1) * 0.02;
    let headRoll = Math.sin(t * 0.5) * 0.022;
    let eyeGazeX = Math.sin(t * 0.45) * 0.14;
    let eyeGazeY = 0.04;

    // Left arm resting gracefully on the chair armrest / lap
    let leftShoulderX = -0.34;
    let leftShoulderZ = -0.06;
    let leftElbowX = -1.08;
    let leftHandSpread = 0.34;

    // Right arm resting gracefully on chair armrest / poised to gesture
    let rightShoulderX = -0.42;
    let rightShoulderZ = 0.08;
    let rightElbowX = -1.04;
    let rightHandMode: ProfessorPoseTarget['rightHandMode'] = 'open';
    let showChalk = false;
    let faceEmotion: RobotEmotion = input.emotion;
    let browLiftLeft = 0.12;
    let browLiftRight = 0.12;
    let smileAmount = 0.58;

    switch (st) {
      case 'IDLE': {
        faceEmotion = 'friendly';
        torsoRoll = Math.sin(t * 0.42) * 0.012;
        leftShoulderX = -0.32 + Math.sin(t * 0.85) * 0.02;
        leftShoulderZ = -0.05;
        leftElbowX = -1.06;
        rightShoulderX = -0.36 + Math.sin(t * 0.95) * 0.03;
        rightShoulderZ = 0.06 + Math.cos(t * 0.8) * 0.025;
        rightElbowX = -1.04 + Math.sin(t * 0.95) * 0.025;
        rightHandMode = 'relaxed';
        smileAmount = 0.62;
        browLiftLeft = 0.16;
        browLiftRight = 0.16;
        break;
      }

      case 'WELCOME': {
        faceEmotion = 'friendly';
        rootYaw = this.chairAnchor.yaw - 0.06;
        torsoYaw = -0.03;
        torsoPitch = -0.02;
        headYaw = -0.04;
        headRoll = 0.06 + Math.sin(t * 2.0) * 0.025;
        eyeGazeX = 0;
        eyeGazeY = 0.05;
        // Friendly Indian classroom greeting / welcoming open-palm wave
        rightShoulderX = -1.36 + Math.sin(t * 3.8) * 0.12;
        rightShoulderZ = 0.48 + Math.sin(t * 4.8) * 0.14;
        rightElbowX = -0.58 + Math.cos(t * 4.8) * 0.11;
        rightHandMode = 'open';
        leftShoulderX = -0.54;
        leftShoulderZ = 0.08;
        leftElbowX = -0.94;
        leftHandSpread = 0.52;
        smileAmount = 0.82;
        browLiftLeft = 0.35;
        browLiftRight = 0.35;
        break;
      }

      case 'LISTENING': {
        const activeHear = Boolean(input.studentSpeaking);
        faceEmotion = activeHear ? 'friendly' : 'curious';
        rootYaw = this.chairAnchor.yaw - 0.1;
        torsoPitch = activeHear ? 0.085 : 0.06; // Warm attentive lean forward when student talks
        headYaw = -0.03 + Math.sin(t * 0.85) * 0.022;
        const nodWave = activeHear
          ? Math.sin(t * 4.6) * 0.055 + Math.sin(t * 2.1) * 0.025
          : Math.max(0, Math.sin(t * 1.6)) * Math.sin(t * 3.2) * 0.035;
        headPitch = -0.02 + nodWave;
        headRoll = activeHear
          ? -0.06 + Math.sin(t * 1.4) * 0.032
          : -0.08 + Math.sin(t * 1.0) * 0.018;
        eyeGazeX = 0;
        eyeGazeY = 0.05;
        leftShoulderX = -0.44;
        leftShoulderZ = -0.04;
        leftElbowX = -1.04;
        rightShoulderX = activeHear ? -0.58 : -0.48;
        rightShoulderZ = 0.14;
        rightElbowX = -1.04;
        rightHandMode = activeHear ? 'open' : 'relaxed';
        leftHandSpread = 0.35;
        smileAmount = activeHear ? 0.68 : 0.52;
        browLiftLeft = activeHear ? 0.34 : 0.24;
        browLiftRight = activeHear ? 0.38 : 0.3;
        break;
      }

      case 'THINKING': {
        faceEmotion = 'thinking';
        torsoYaw = 0.05;
        torsoPitch = 0.025;
        headYaw = 0.1 + Math.sin(t * 0.9) * 0.06;
        headPitch = -0.06;
        headRoll = 0.09;
        eyeGazeX = 0.25;
        eyeGazeY = 0.22;
        // Hand raised thoughtfully near chin
        rightShoulderX = -1.24;
        rightShoulderZ = -0.15;
        rightElbowX = -1.62;
        rightHandMode = 'point';
        leftShoulderX = -0.56;
        leftShoulderZ = 0.08;
        leftElbowX = -0.98;
        smileAmount = 0.2;
        browLiftLeft = -0.12;
        browLiftRight = 0.26;
        break;
      }

      case 'SPEAKING': {
        faceEmotion = input.emotion === 'curious' ? 'curious' : 'explaining';
        rootYaw = this.chairAnchor.yaw - 0.04;
        const phraseA = Math.sin(t * 2.7) * (0.12 + amp * 0.2);
        const phraseB = Math.cos(t * 2.0) * (0.1 + amp * 0.16);
        torsoYaw = Math.sin(t * 0.95) * 0.055;
        torsoPitch = -0.015 + Math.sin(t * 1.9) * 0.018;
        headYaw = -0.03 + Math.sin(t * 0.85) * 0.06;
        headPitch = Math.sin(t * 4.4) * (0.03 + amp * 0.042);
        headRoll = Math.sin(t * 1.3) * 0.04;
        eyeGazeX = Math.sin(t * 0.65) * 0.12;
        eyeGazeY = 0.04;

        // Expressive natural teacher hand gestures
        leftShoulderX = -0.62 + phraseA * 0.42;
        leftShoulderZ = 0.06 - phraseB * 0.18;
        leftElbowX = -0.98 - phraseA * 0.24;
        leftHandSpread = 0.64;

        rightShoulderX = -1.16 - phraseB * 0.72;
        rightShoulderZ = 0.42 + phraseA * 0.36;
        rightElbowX = -0.7 + phraseB * 0.32;
        rightHandMode = 'open';
        smileAmount = input.emotion === 'encouraging' ? 0.72 : 0.46;
        browLiftLeft = 0.2 + amp * 0.3;
        browLiftRight = 0.2 + amp * 0.3;
        break;
      }

      case 'EXPLAINING': {
        faceEmotion = 'explaining';
        const glanceToStudent = Math.sin(t * 0.85) > 0.1;
        torsoYaw = wantsStanding ? 0.34 : 0.16;
        torsoPitch = -0.02;
        headYaw = glanceToStudent ? -0.24 : 0.2 + input.boardTargetX * 0.14;
        headPitch = glanceToStudent ? 0.02 : -0.06 - input.boardTargetY * 0.11;
        eyeGazeX = glanceToStudent ? -0.15 : 0.35;
        eyeGazeY = glanceToStudent ? 0.04 : 0.12;

        // Point directly toward the blackboard formula or diagram
        rightShoulderX = -1.4 - input.boardTargetY * 0.3 + Math.sin(t * 2.2) * 0.04;
        rightShoulderZ = 0.54 + input.boardTargetX * 0.2;
        rightElbowX = -0.34;
        rightHandMode = 'point';
        showChalk = false;

        leftShoulderX = -0.6 + Math.sin(t * 2.0) * 0.06;
        leftShoulderZ = 0.06;
        leftElbowX = -0.96;
        leftHandSpread = 0.58;
        smileAmount = 0.52;
        browLiftLeft = 0.24;
        browLiftRight = 0.24;
        break;
      }

      case 'WRITING': {
        faceEmotion = 'explaining';
        torsoYaw = 0.42;
        torsoPitch = -0.03;
        headYaw = 0.3 + input.boardTargetX * 0.15;
        headPitch = -0.06 - input.boardTargetY * 0.12;
        eyeGazeX = 0.32;
        eyeGazeY = 0.1;

        const strokeX = Math.sin(t * 7.2) * 0.055 + Math.cos(t * 3.2) * 0.022;
        const strokeY = Math.cos(t * 5.4) * 0.045 + Math.sin(t * 2.7) * 0.018;
        rightShoulderX = -1.48 - input.boardTargetY * 0.34 + strokeY;
        rightShoulderZ = 0.5 + input.boardTargetX * 0.24 + strokeX;
        rightElbowX = -0.46 + strokeY * 0.55;
        rightHandMode = 'hold_chalk';
        showChalk = true;

        leftShoulderX = -0.48;
        leftShoulderZ = -0.14;
        leftElbowX = -0.92;
        leftHandSpread = 0.32;
        smileAmount = 0.38;
        browLiftLeft = 0.14;
        browLiftRight = 0.14;
        break;
      }

      case 'CELEBRATING': {
        faceEmotion = 'celebrating';
        rootYaw = this.chairAnchor.yaw - 0.06;
        torsoPitch = -0.05;
        headPitch = -0.06 + Math.sin(t * 5.8) * 0.06;
        headRoll = Math.sin(t * 4.0) * 0.065;
        eyeGazeX = 0;
        eyeGazeY = 0.06;

        leftShoulderX = -1.68 + Math.sin(t * 5.5) * 0.14;
        leftShoulderZ = -0.34;
        leftElbowX = -0.58;
        leftHandSpread = 0.95;

        rightShoulderX = -1.68 - Math.sin(t * 5.5) * 0.14;
        rightShoulderZ = 0.34;
        rightElbowX = -0.58;
        rightHandMode = 'open';
        smileAmount = 0.95;
        browLiftLeft = 0.55;
        browLiftRight = 0.55;
        break;
      }
    }

    if (input.speaking) {
      headPitch += Math.sin(t * 8.4) * 0.022 * amp;
    }

    const mouthOpen = input.speaking
      ? Math.min(1, Math.max(0.08, amp * 1.38 + Math.abs(Math.sin(t * 13.0)) * 0.18))
      : 0;

    const viseme: VisemeFrame = {
      mouthOpen,
      mouthWidth: input.speaking ? 0.88 + Math.sin(t * 10.2) * 0.2 : 1.0,
      smileAmount,
      viseme: !input.speaking
        ? 'sil'
        : mouthOpen > 0.6
        ? 'aa'
        : mouthOpen > 0.32
        ? 'ee'
        : 'oo',
      isPhonemeSynced: false,
    };

    return {
      rootX: this.currentRootX,
      rootZ: this.currentRootZ,
      rootYaw,
      standFactor: this.currentStand,
      walkStride,
      torsoYaw,
      torsoPitch,
      torsoRoll,
      headYaw,
      headPitch,
      headRoll,
      eyeGazeX,
      eyeGazeY,
      leftShoulderX,
      leftShoulderZ,
      leftElbowX,
      leftHandSpread,
      rightShoulderX,
      rightShoulderZ,
      rightElbowX,
      rightHandMode,
      showChalk,
      faceEmotion,
      browLiftLeft,
      browLiftRight,
      viseme,
    };
  }
}
