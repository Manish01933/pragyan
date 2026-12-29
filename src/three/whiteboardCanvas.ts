import * as THREE from 'three';
import { getOpeningBoardCopy } from '../lib/bilingualCopy';
import { validateWhiteboardAction } from '../lib/whiteboardActionEngine';
import type { DiagramSpec, TeachingAction, TeachingLanguage } from '../types/classroom';

export interface WhiteboardLine {
  id: string;
  text: string;
  color: string;
  emphasis: 'title' | 'formula' | 'step' | 'note';
  progress: number; // 0..1 progressive reveal
}

export interface WhiteboardShapeOverlay {
  id: string;
  kind: 'line' | 'shape' | 'label' | 'image_card';
  shapeType?: 'rectangle' | 'circle' | 'polygon' | 'arrow';
  coordinates?: number[]; // [x1, y1, x2, y2] normalized 0..1
  labelPosition?: { x: number; y: number };
  text?: string;
  color: string;
}

export interface WhiteboardStateSnapshot {
  heading: string;
  lines: WhiteboardLine[];
  diagram: DiagramSpec | null;
  diagramProgress: number;
  overlays: WhiteboardShapeOverlay[];
  highlightTarget: string | null;
  highlightPulse: number;
  animationMode: TeachingAction['animationMode'] | null;
  animationPhase: number;
  activeQuestion: string | null;
  activeChoices: string[];
  penNormalizedX: number; // -1..1 for robot pointing sync
  penNormalizedY: number; // -1..1
  penActive: boolean;
}

// Ultra-high-contrast pure bold chalk/pen inks tuned for deep matte black chalkboard
const COLOR_MAP: Record<string, string> = {
  ink: '#ffffff',     // pure razor-sharp bold white pen
  blue: '#f0f9ff',    // crisp ice-white cyan
  amber: '#fef08a',   // bright warm yellow highlight
  emerald: '#d1fae5', // crisp mint-white
  crimson: '#ffe4e6', // bright coral-white
};

const FONT_DISPLAY = '"Outfit", "Noto Sans Devanagari", sans-serif';
const FONT_SANS = '"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
const FONT_MONO = '"IBM Plex Mono", "Noto Sans Devanagari", monospace';
const LOGICAL_W = 2048;
const LOGICAL_H = 1250;

export type BoardColorTheme = 'green' | 'black' | 'red' | 'blue';

export interface BoardColorPalette {
  id: BoardColorTheme;
  label: string;
  labelHi: string;
  swatch: string;
  gradCenter: string;
  gradMid: string;
  gradEdge: string;
  questionBg: string;
  diagramBg: string;
}

export const BOARD_COLOR_THEMES: Record<BoardColorTheme, BoardColorPalette> = {
  green: {
    id: 'green',
    label: 'Green',
    labelHi: 'हरा',
    swatch: '#164231',
    gradCenter: '#123326',
    gradMid: '#0b2219',
    gradEdge: '#071711',
    questionBg: 'rgba(5, 20, 14, 0.96)',
    diagramBg: 'rgba(7, 25, 18, 0.44)',
  },
  red: {
    id: 'red',
    label: 'Red',
    labelHi: 'लाल',
    swatch: '#6b1925',
    gradCenter: '#5c1420',
    gradMid: '#3d0c15',
    gradEdge: '#24070d',
    questionBg: 'rgba(34, 6, 12, 0.96)',
    diagramBg: 'rgba(42, 8, 15, 0.48)',
  },
  black: {
    id: 'black',
    label: 'Black',
    labelHi: 'काला',
    swatch: '#060f1e',
    gradCenter: '#0a1629',
    gradMid: '#050d1b',
    gradEdge: '#02060d',
    questionBg: 'rgba(5, 13, 27, 0.98)',
    diagramBg: 'rgba(7, 17, 34, 0.62)',
  },
  blue: {
    id: 'blue',
    label: 'Blue',
    labelHi: 'नीला',
    swatch: '#13315c',
    gradCenter: '#133159',
    gradMid: '#0b1e3b',
    gradEdge: '#061124',
    questionBg: 'rgba(6, 16, 34, 0.96)',
    diagramBg: 'rgba(8, 22, 44, 0.48)',
  },
};

export interface BoardLivePayload {
  snapshot: WhiteboardStateSnapshot;
  diagramDataUrl: string | null;
}

export class InteractiveWhiteboardController {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  public readonly texture: THREE.CanvasTexture;
  public state: WhiteboardStateSnapshot;
  private readonly pixelScale: number;
  private boardColorTheme: BoardColorTheme;
  private dirty = true;
  private glowTime = 0;
  private onChange?: (payload: BoardLivePayload) => void;
  private lastEmittedDiagramKey = '';

  constructor(
    maxAnisotropy: number,
    initialLanguage: TeachingLanguage = 'Hindi',
    onChange?: (payload: BoardLivePayload) => void,
    maxTextureSize = 4096,
    initialColorTheme: BoardColorTheme = 'black'
  ) {
    // 2x supersampled 4096x2048 canvas on 4K-capable GPUs for razor-sharp English, Hindi & formula strokes
    this.pixelScale = maxTextureSize >= 4096 ? 2 : 1;
    this.boardColorTheme = BOARD_COLOR_THEMES[initialColorTheme] ? initialColorTheme : 'black';
    this.canvas = document.createElement('canvas');
    this.canvas.width = LOGICAL_W * this.pixelScale;
    this.canvas.height = LOGICAL_H * this.pixelScale;
    const context = this.canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D context for 3D blackboard.');
    }
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.onChange = onChange;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 16);
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = true;

    this.state = this.buildWelcomeState(initialLanguage);
    this.render();
    this.emitSnapshot();

    // Re-render once Google Fonts (Outfit, Plus Jakarta Sans, IBM Plex Mono, Noto Sans Devanagari) finish loading
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        this.render();
      });
    }
  }

  public setBoardColorTheme(theme: BoardColorTheme) {
    if (!BOARD_COLOR_THEMES[theme] || this.boardColorTheme === theme) return;
    this.boardColorTheme = theme;
    this.dirty = true;
    this.render();
    this.emitSnapshot();
  }

  public getSnapshot(): WhiteboardStateSnapshot {
    return {
      ...this.state,
      lines: this.state.lines.map((l) => ({ ...l })),
      overlays: this.state.overlays.map((o) => ({ ...o })),
      activeChoices: [...this.state.activeChoices],
      diagram: this.state.diagram ? { ...this.state.diagram } : null,
    };
  }

  public getDiagramDataUrl(): string | null {
    if (!this.state.diagram && this.state.overlays.length === 0) {
      return null;
    }
    try {
      const crop = document.createElement('canvas');
      const s = this.pixelScale;
      crop.width = 796;
      crop.height = 1066;
      const cctx = crop.getContext('2d');
      if (!cctx) return null;
      cctx.drawImage(
        this.canvas,
        1196 * s,
        134 * s,
        796 * s,
        1066 * s,
        0,
        0,
        796,
        1066
      );
      return crop.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private emitSnapshot() {
    if (!this.onChange) return;
    this.onChange({
      snapshot: this.getSnapshot(),
      diagramDataUrl: this.getDiagramDataUrl(),
    });
  }

  private buildWelcomeState(language: TeachingLanguage): WhiteboardStateSnapshot {
    const copy = getOpeningBoardCopy(language);
    return {
      heading: copy.heading,
      lines: [
        {
          id: 'intro-1',
          text: copy.introLine,
          color: COLOR_MAP.ink,
          emphasis: 'step',
          progress: 1,
        },
        {
          id: 'intro-2',
          text: copy.formulaLine,
          color: COLOR_MAP.amber,
          emphasis: 'formula',
          progress: 1,
        },
        {
          id: 'intro-3',
          text: copy.bullet1,
          color: COLOR_MAP.blue,
          emphasis: 'step',
          progress: 1,
        },
        {
          id: 'intro-4',
          text: copy.bullet2,
          color: COLOR_MAP.emerald,
          emphasis: 'note',
          progress: 1,
        },
      ],
      diagram: null,
      diagramProgress: 1,
      overlays: [],
      highlightTarget: null,
      highlightPulse: 0,
      animationMode: null,
      animationPhase: 0,
      activeQuestion: null,
      activeChoices: [],
      penNormalizedX: 0,
      penNormalizedY: 0,
      penActive: false,
    };
  }

  public loadLanguageWelcome(language: TeachingLanguage) {
    this.state = this.buildWelcomeState(language);
    this.dirty = true;
    this.render();
    this.emitSnapshot();
  }

  public clear(heading = "Today's Topic: Smart AI Blackboard") {
    this.state.heading = heading;
    this.state.lines = [];
    this.state.diagram = null;
    this.state.diagramProgress = 0;
    this.state.overlays = [];
    this.state.highlightTarget = null;
    this.state.animationMode = null;
    this.state.activeQuestion = null;
    this.state.activeChoices = [];
    this.state.penActive = false;
    this.dirty = true;
    this.render();
    this.emitSnapshot();
  }

  public applyAction(rawAction: TeachingAction) {
    const { action } = validateWhiteboardAction(rawAction);

    if (action.clearBoard || action.type === 'CLEAR_BOARD') {
      this.clear(action.title || this.state.heading);
      if (action.type === 'CLEAR_BOARD' && !action.text) {
        this.dirty = true;
        return;
      }
    }

    switch (action.type) {
      case 'WRITE':
      case 'WRITE_TEXT':
      case 'WRITE_FORMULA':
      case 'SHOW_STEP': {
        if (action.title) {
          this.state.heading = action.title;
        }
        if (action.text) {
          const line: WhiteboardLine = {
            id: `ln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            text: action.text,
            color:
              COLOR_MAP[
                action.color || (action.type === 'WRITE_FORMULA' ? 'amber' : 'ink')
              ] || COLOR_MAP.ink,
            emphasis:
              action.type === 'WRITE_FORMULA'
                ? 'formula'
                : action.type === 'SHOW_STEP'
                ? 'step'
                : action.emphasis || 'step',
            progress: 0.06,
          };
          this.state.lines = [...this.state.lines.slice(-6), line];
          this.state.penActive = true;
        }
        this.dirty = true;
        break;
      }

      case 'DRAW':
      case 'DRAW_DIAGRAM':
      case 'DRAW_TRIANGLE':
      case 'DRAW_GRAPH': {
        if (action.title) {
          this.state.heading = action.title;
        }
        if (action.diagram) {
          this.state.diagram = action.diagram;
          this.state.diagramProgress = 0.06;
          this.state.penActive = true;
          this.dirty = true;
        }
        break;
      }

      case 'DRAW_LINE': {
        this.state.overlays = [
          ...this.state.overlays.slice(-7),
          {
            id: `ov_line_${Date.now()}`,
            kind: 'line',
            coordinates: action.coordinates || [0.15, 0.5, 0.85, 0.5],
            text: action.text,
            color: COLOR_MAP[action.color || 'blue'] || COLOR_MAP.blue,
          },
        ];
        this.state.penActive = true;
        this.dirty = true;
        break;
      }

      case 'DRAW_SHAPE': {
        this.state.overlays = [
          ...this.state.overlays.slice(-7),
          {
            id: `ov_shape_${Date.now()}`,
            kind: 'shape',
            shapeType: action.shapeType || 'rectangle',
            text: action.text || action.title,
            color: COLOR_MAP[action.color || 'amber'] || COLOR_MAP.amber,
          },
        ];
        this.state.penActive = true;
        this.dirty = true;
        break;
      }

      case 'INSERT_LABEL': {
        this.state.overlays = [
          ...this.state.overlays.slice(-7),
          {
            id: `ov_lbl_${Date.now()}`,
            kind: 'label',
            labelPosition: action.labelPosition || { x: 0.5, y: 0.25 },
            text: action.text || 'Key Label',
            color: COLOR_MAP[action.color || 'crimson'] || COLOR_MAP.crimson,
          },
        ];
        this.state.penActive = true;
        this.dirty = true;
        break;
      }

      case 'SHOW_IMAGE': {
        if (action.diagram) {
          this.state.diagram = action.diagram;
          this.state.diagramProgress = 0.08;
        } else {
          this.state.overlays = [
            ...this.state.overlays.slice(-7),
            {
              id: `ov_img_${Date.now()}`,
              kind: 'image_card',
              text: action.imageCaption || action.title || action.text || 'Visual Reference',
              color: COLOR_MAP[action.color || 'emerald'] || COLOR_MAP.emerald,
            },
          ];
        }
        this.dirty = true;
        break;
      }

      case 'ERASE': {
        const target = (action.eraseTarget || action.text || 'last_line').toLowerCase();
        if (target === 'diagram') {
          this.state.diagram = null;
        } else if (target === 'overlays') {
          this.state.overlays = [];
        } else if (target === 'last_line' || this.state.lines.length <= 1) {
          this.state.lines = this.state.lines.slice(0, -1);
        } else {
          const filtered = this.state.lines.filter(
            (l) => !l.text.toLowerCase().includes(target)
          );
          this.state.lines =
            filtered.length < this.state.lines.length
              ? filtered
              : this.state.lines.slice(0, -1);
        }
        this.dirty = true;
        break;
      }

      case 'HIGHLIGHT': {
        this.state.highlightTarget = action.highlightTarget || action.text || null;
        this.state.highlightPulse = 1.0;
        this.dirty = true;
        break;
      }

      case 'ANIMATE':
      case 'ANIMATE_OBJECT': {
        this.state.animationMode = action.animationMode || 'area_proof';
        this.state.animationPhase = 0;
        this.dirty = true;
        break;
      }

      case 'ASK_QUESTION': {
        this.state.activeQuestion = action.question || action.text || null;
        this.state.activeChoices = Array.isArray(action.choices)
          ? action.choices.slice(0, 4)
          : [];
        this.dirty = true;
        break;
      }

      case 'EXPLAIN_NEXT_STEP': {
        if (action.text) {
          this.state.lines = [
            ...this.state.lines.slice(-6),
            {
              id: `next_${Date.now()}`,
              text: action.text,
              color: COLOR_MAP.emerald,
              emphasis: 'note',
              progress: 0.08,
            },
          ];
          this.dirty = true;
        }
        break;
      }

      default:
        break;
    }

    if (this.dirty) {
      this.render();
      this.emitSnapshot();
    }
  }

  public update(delta: number) {
    this.glowTime += delta;
    let needsDraw = this.dirty;
    let writingAny = false;
    const prevDiagramProgress = this.state.diagramProgress;

    for (let i = 0; i < this.state.lines.length; i++) {
      const line = this.state.lines[i];
      if (line.progress < 1) {
        line.progress = Math.min(1, line.progress + delta * 1.45);
        writingAny = true;
        this.state.penNormalizedX = -0.82 + line.progress * 0.9;
        this.state.penNormalizedY = 0.58 - i * 0.18;
        needsDraw = true;
        break;
      }
    }

    if (this.state.diagram && this.state.diagramProgress < 1) {
      this.state.diagramProgress = Math.min(1, this.state.diagramProgress + delta * 1.05);
      writingAny = true;
      this.state.penNormalizedX = 0.25 + Math.cos(this.state.diagramProgress * Math.PI * 2) * 0.35;
      this.state.penNormalizedY = 0.1 + Math.sin(this.state.diagramProgress * Math.PI * 2) * 0.3;
      needsDraw = true;
    }

    this.state.penActive = writingAny;

    if (this.state.highlightTarget) {
      this.state.highlightPulse = (this.state.highlightPulse + delta * 1.8) % (Math.PI * 2);
      needsDraw = true;
    }

    if (this.state.animationMode && this.state.diagram) {
      this.state.animationPhase = (this.state.animationPhase + delta * 0.55) % 1;
      needsDraw = true;
    }

    if (needsDraw) {
      this.render();
      this.dirty = false;
      // Re-emit crisp diagram snapshot once drawing animation finishes
      const diagramKey = `${this.state.diagram?.title || ''}_${this.state.diagram?.diagramType || ''}`;
      if (
        this.state.diagram &&
        prevDiagramProgress < 1 &&
        this.state.diagramProgress >= 1 &&
        diagramKey !== this.lastEmittedDiagramKey
      ) {
        this.lastEmittedDiagramKey = diagramKey;
        this.emitSnapshot();
      }
    }
  }

  private render() {
    const { ctx, state } = this;
    const W = LOGICAL_W;
    const H = LOGICAL_H;

    // Apply 2x supersampling transform cleanly so every text glyph & diagram vector renders ultra-crisp
    ctx.setTransform(this.pixelScale, 0, 0, this.pixelScale, 0, 0);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.shadowColor = 'transparent';

    // 1. Deep High-Contrast Matte Blackboard Surface using Student-Selected Screen Colour
    const palette = BOARD_COLOR_THEMES[this.boardColorTheme] || BOARD_COLOR_THEMES.black;
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.28, 120, W * 0.5, H * 0.52, W * 0.75);
    bgGrad.addColorStop(0, palette.gradCenter);
    bgGrad.addColorStop(0.55, palette.gradMid);
    bgGrad.addColorStop(1, palette.gradEdge);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle recessed inner vignette along the wood frame perimeter
    const vignette = ctx.createLinearGradient(0, 0, 0, H);
    vignette.addColorStop(0, 'rgba(3, 10, 7, 0.24)');
    vignette.addColorStop(0.06, 'rgba(3, 10, 7, 0)');
    vignette.addColorStop(0.94, 'rgba(3, 10, 7, 0)');
    vignette.addColorStop(1, 'rgba(3, 10, 7, 0.3)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    // Determine dynamic typography scale so lessons fill the board boldly and stay razor-sharp at every distance
    const hasRightVisual = Boolean(state.diagram) || state.overlays.length > 0;
    const totalChars = state.lines.reduce((sum, l) => sum + l.text.length, 0);
    const isSpaciousSingleColumn = !hasRightVisual && !state.activeQuestion && state.lines.length <= 3 && totalChars <= 230;
    const isMediumSingleColumn = !hasRightVisual && !isSpaciousSingleColumn && state.lines.length <= 5;

    const textLeftX = hasRightVisual ? 114 : 124;
    const textMaxWidth = hasRightVisual ? 1052 : W - textLeftX * 2;

    const headingFontSize = isSpaciousSingleColumn ? 82 : isMediumSingleColumn ? 72 : 64;
    const titleLineFontSize = isSpaciousSingleColumn ? 68 : isMediumSingleColumn ? 58 : 52;
    const formulaFontSize = isSpaciousSingleColumn ? 64 : isMediumSingleColumn ? 56 : 50;
    const bodyFontSize = isSpaciousSingleColumn ? 60 : isMediumSingleColumn ? 54 : 48;
    const noteFontSize = isSpaciousSingleColumn ? 54 : isMediumSingleColumn ? 50 : 44;

    // 2. Crisp Bold White Topic Header with High-Contrast Underline
    const headerY = isSpaciousSingleColumn ? 106 : 84;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${headingFontSize}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'middle';
    const headingText = state.heading.slice(0, 56);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.6;
    ctx.strokeText(headingText, textLeftX, headerY);
    ctx.fillText(headingText, textLeftX, headerY);

    const headWidth = Math.min(textMaxWidth, ctx.measureText(headingText).width + 32);
    const underlineY = headerY + Math.round(headingFontSize * 0.6);
    const chalkLineGrad = ctx.createLinearGradient(textLeftX, underlineY, textLeftX + headWidth, underlineY);
    chalkLineGrad.addColorStop(0, '#ffffff');
    chalkLineGrad.addColorStop(0.7, '#fde047');
    chalkLineGrad.addColorStop(1, 'rgba(255, 255, 255, 0.4)');
    ctx.strokeStyle = chalkLineGrad;
    ctx.lineWidth = isSpaciousSingleColumn ? 8 : 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(textLeftX, underlineY);
    ctx.lineTo(textLeftX + headWidth, underlineY);
    ctx.stroke();
    ctx.restore();

    // 3. Chalk Written Notes, Formulas & Hindi Explanations (Razor-sharp, zero blurry shadow halo)
    let curY = isSpaciousSingleColumn ? 244 : isMediumSingleColumn ? 194 : 180;
    let activeTipPos: { x: number; y: number; color: string } | null = null;
    for (const line of state.lines) {
      const charCount = Math.max(1, Math.floor(line.text.length * line.progress));
      const visibleText = line.text.slice(0, charCount);

      if (line.emphasis === 'title') {
        ctx.font = `800 ${titleLineFontSize}px ${FONT_DISPLAY}`;
      } else if (line.emphasis === 'formula') {
        ctx.font = `800 ${formulaFontSize}px ${FONT_MONO}`;
      } else if (line.emphasis === 'note') {
        ctx.font = `700 ${noteFontSize}px ${FONT_SANS}`;
      } else {
        ctx.font = `800 ${bodyFontSize}px ${FONT_SANS}`;
      }

      const wrappedLines = this.wrapText(visibleText, textMaxWidth - 40);
      const activeSize =
        line.emphasis === 'title'
          ? titleLineFontSize
          : line.emphasis === 'formula'
          ? formulaFontSize
          : line.emphasis === 'note'
          ? noteFontSize
          : bodyFontSize;
      const lineStepY = Math.round(activeSize * 1.42);
      const boxPadY = Math.round(activeSize * 0.54);
      const boxHeight = Math.max(activeSize + 32, wrappedLines.length * lineStepY + 22);
      const maxMeasuredW = Math.max(
        ...wrappedLines.map((wl) => ctx.measureText(wl).width),
        160
      );
      const boxWidth = Math.min(textMaxWidth, maxMeasuredW + 60);

      const isHighlighted =
        state.highlightTarget &&
        line.text.toLowerCase().includes(state.highlightTarget.toLowerCase());
      if (isHighlighted) {
        const pulseAlpha = 0.16 + Math.sin(state.highlightPulse) * 0.04;
        ctx.save();
        ctx.fillStyle = `rgba(254, 240, 138, ${pulseAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(textLeftX - 20, curY - boxPadY - 10, boxWidth, boxHeight, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }

      if (line.emphasis === 'formula') {
        ctx.save();
        ctx.fillStyle = 'rgba(217, 170, 67, 0.12)';
        ctx.beginPath();
        ctx.roundRect(textLeftX - 18, curY - boxPadY - 8, boxWidth, boxHeight - 2, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(234, 179, 8, 0.88)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = line.color;
      ctx.textBaseline = 'middle';
      for (let wIdx = 0; wIdx < wrappedLines.length; wIdx++) {
        const wLine = wrappedLines[wIdx];
        ctx.save();
        // Bold crisp white pen stroke reinforcement so English & Hindi text pops unmistakably on black board
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = line.color;
        ctx.lineWidth = line.emphasis === 'formula' ? 1.4 : 1.0;
        ctx.strokeText(wLine, textLeftX, curY);
        ctx.fillText(wLine, textLeftX, curY);
        if (line.progress < 1 && wIdx === wrappedLines.length - 1) {
          const tipX = textLeftX + ctx.measureText(wLine).width + 10;
          activeTipPos = { x: Math.min(textLeftX + textMaxWidth, tipX), y: curY, color: '#ffffff' };
        }
        ctx.restore();
        curY += lineStepY;
      }
      curY += isSpaciousSingleColumn ? 34 : 24;
    }

    // 4. Active Question Card at bottom of text column
    if (state.activeQuestion) {
      const qBoxY = Math.max(curY + 8, H - 284);
      ctx.fillStyle = palette.questionBg;
      ctx.beginPath();
      ctx.roundRect(textLeftX - 18, qBoxY, textMaxWidth, 246, 16);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.font = `800 28px ${FONT_DISPLAY}`;
      ctx.fillText('INTERACTIVE CHECK QUESTION', textLeftX + 16, qBoxY + 38);

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 36px ${FONT_SANS}`;
      const qLines = this.wrapText(state.activeQuestion, textMaxWidth - 48).slice(0, 2);
      qLines.forEach((ql, idx) => {
        ctx.fillText(ql, textLeftX + 16, qBoxY + 88 + idx * 44);
      });

      if (state.activeChoices.length > 0) {
        ctx.font = `700 30px ${FONT_MONO}`;
        const letters = ['A', 'B', 'C', 'D'];
        const colStep = Math.floor((textMaxWidth - 36) / 2);
        state.activeChoices.forEach((choice, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const cx = textLeftX + 16 + col * colStep;
          const cy = qBoxY + 180 + row * 40;
          ctx.fillStyle = '#e0f2fe';
          ctx.fillText(`${letters[idx]}) ${choice.slice(0, 26)}`, cx, cy);
        });
      }
    }

    // 5. Right-hand Chalk Diagram Canvas + Overlays
    if (state.diagram || state.overlays.length > 0) {
      this.drawRightVisualPanel(1196, 134, 796, 1066);
    }

    // 6. Crisp bright glowing white writing pen/chalk tip at active writing position
    if (state.penActive) {
      const px = activeTipPos ? activeTipPos.x : ((state.penNormalizedX + 1) / 2) * W;
      const py = activeTipPos ? activeTipPos.y : ((1 - state.penNormalizedY) / 2) * H;
      const pulse = 1 + Math.sin(this.glowTime * 14) * 0.14;

      ctx.save();
      const outerHalo = ctx.createRadialGradient(px, py, 2, px, py, 44 * pulse);
      outerHalo.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      outerHalo.addColorStop(0.42, 'rgba(255, 255, 255, 0.45)');
      outerHalo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = outerHalo;
      ctx.beginPath();
      ctx.arc(px, py, 44 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.texture.needsUpdate = true;
  }

  private wrapText(text: string, maxWidth: number): string[] {
    const words = text.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (this.ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  private drawRightVisualPanel(x: number, y: number, w: number, h: number) {
    const { ctx, state } = this;
    const spec = state.diagram;
    const p = state.diagram ? state.diagramProgress : 1;
    const phase = state.animationPhase;

    ctx.save();
    // Harmonious dark chalk diagram box integrated into the active blackboard theme
    const palette = BOARD_COLOR_THEMES[this.boardColorTheme] || BOARD_COLOR_THEMES.black;
    ctx.fillStyle = palette.diagramBg;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = `700 32px ${FONT_DISPLAY}`;
    ctx.fillText((spec?.title || 'Chalk Visual Diagram').slice(0, 34), x + 30, y + 48);

    if (spec?.equation) {
      ctx.fillStyle = '#bae6fd';
      ctx.font = `700 26px ${FONT_MONO}`;
      ctx.textAlign = 'right';
      ctx.fillText(spec.equation.slice(0, 24), x + w - 30, y + 48);
      ctx.textAlign = 'left';
    }

    const innerX = x + 36;
    const innerY = y + 78;
    const innerW = w - 72;
    const innerH = h - 140;

    if (spec) {
      switch (spec.diagramType) {
        case 'space_defense_tech':
          this.drawSpaceDefenseDiagram(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'right_triangle':
          this.drawRightTriangle(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'parabola':
        case 'coordinate_graph':
          this.drawCoordinateCurve(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'circle_geometry':
          this.drawCircleGeometry(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'fraction_visual':
          this.drawFractionVisual(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'number_line':
          this.drawNumberLine(spec, innerX, innerY, innerW, innerH, p);
          break;
        case 'bar_chart':
          this.drawBarChart(spec, innerX, innerY, innerW, innerH, p);
          break;
        case 'force_diagram':
          this.drawForceDiagram(spec, innerX, innerY, innerW, innerH, p);
          break;
        case 'electric_circuit':
          this.drawElectricCircuit(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'wave_motion':
          this.drawWaveMotion(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'chemical_reaction':
          this.drawChemicalReaction(spec, innerX, innerY, innerW, innerH, p);
          break;
        case 'molecular_structure':
          this.drawMolecularStructure(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'periodic_element':
          this.drawPeriodicElement(spec, innerX, innerY, innerW, innerH, p);
          break;
        case 'human_digestive_system':
          this.drawDigestiveSystemDiagram(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'biology_cell':
        case 'plant_photosynthesis':
        case 'human_heart':
          this.drawBiologyCellDiagram(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'geography_map':
          this.drawGeographyMap(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'grammar_structure':
          this.drawGrammarStructure(spec, innerX, innerY, innerW, innerH, p);
          break;
        case 'algorithm_code':
          this.drawAlgorithmCode(spec, innerX, innerY, innerW, innerH, p, phase);
          break;
        case 'timeline':
          this.drawTimeline(spec, innerX, innerY, innerW, innerH, p);
          break;
        case 'concept_map':
          this.drawConceptMap(spec, innerX, innerY, innerW, innerH, p);
          break;
        case 'flowchart':
        default:
          this.drawFlowchart(spec, innerX, innerY, innerW, innerH, p);
          break;
      }
    }

    for (const ov of state.overlays) {
      if (ov.kind === 'line' && ov.coordinates && ov.coordinates.length >= 4) {
        const x1 = innerX + ov.coordinates[0] * innerW;
        const y1 = innerY + ov.coordinates[1] * innerH;
        const x2 = innerX + ov.coordinates[2] * innerW;
        const y2 = innerY + ov.coordinates[3] * innerH;
        ctx.strokeStyle = ov.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        if (ov.text) {
          ctx.fillStyle = ov.color;
          ctx.font = '600 22px "IBM Plex Mono", monospace';
          ctx.fillText(ov.text, (x1 + x2) / 2 + 8, (y1 + y2) / 2 - 10);
        }
      } else if (ov.kind === 'shape') {
        const sx = innerX + innerW * 0.65;
        const sy = innerY + innerH * 0.22;
        ctx.strokeStyle = ov.color;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.lineWidth = 4;
        if (ov.shapeType === 'circle') {
          ctx.beginPath();
          ctx.arc(sx, sy, 58, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.roundRect(sx - 85, sy - 42, 170, 84, 12);
          ctx.fill();
          ctx.stroke();
        }
        if (ov.text) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ov.text.slice(0, 20), sx, sy + 6);
          ctx.textAlign = 'left';
        }
      } else if (ov.kind === 'label' && ov.labelPosition) {
        const lx = innerX + ov.labelPosition.x * innerW;
        const ly = innerY + ov.labelPosition.y * innerH;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.strokeStyle = ov.color;
        ctx.lineWidth = 3;
        const txt = (ov.text || 'Label').slice(0, 28);
        ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(txt).width + 28;
        ctx.beginPath();
        ctx.roundRect(lx - tw / 2, ly - 22, tw, 42, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ov.color;
        ctx.textAlign = 'center';
        ctx.fillText(txt, lx, ly + 4);
        ctx.textAlign = 'left';
      } else if (ov.kind === 'image_card') {
        ctx.fillStyle = 'rgba(6, 78, 59, 0.45)';
        ctx.strokeStyle = ov.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(innerX + 20, innerY + innerH - 110, innerW - 40, 86, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#6ee7b7';
        ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`Illustration: ${(ov.text || '').slice(0, 42)}`, innerX + 44, innerY + innerH - 64);
      }
    }

    if (spec?.note) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `500 22px ${FONT_SANS}`;
      ctx.fillText(spec.note.slice(0, 56), x + 32, y + h - 28);
    }

    ctx.restore();
  }

  /**
   * INDIAN SPACE & DEFENCE TECHNOLOGY CHALK ILLUSTRATION (Matches RoboClass.png Blackboard)
   * Renders a crisp white/yellow chalk drawing of an orbiting ISRO Satellite with solar wings
   * above a supersonic BrahMos Cruise Missile with trajectory arcs.
   */
  private drawSpaceDefenseDiagram(
    _spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = '#f8fafc';
    ctx.fillStyle = '#f8fafc';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // --- A. Upper Section: ISRO Satellite Chalk Schematic with Solar Array Wings ---
    const satCx = x + w * 0.54;
    const satCy = y + h * 0.25;
    const satTilt = -0.24;

    // Dashed orbital path arc behind satellite
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(satCx - 40, satCy + 310, 320, -Math.PI * 0.68, -Math.PI * 0.24 * p);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(satCx, satCy);
    ctx.rotate(satTilt);

    // Central satellite bus cube/cylinder
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.roundRect(-42, -48, 84, 96, 8);
    ctx.fill();
    ctx.stroke();

    // Dish antenna & communication feed horn
    ctx.beginPath();
    ctx.arc(0, -64, 24, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(0, -76);
    ctx.stroke();

    // Left & Right 4-panel gridded solar wings
    [-1, 1].forEach((dir) => {
      const wingStart = dir * 48;
      const wingW = 190 * p;
      const wingH = 62;
      const wx = dir === 1 ? wingStart : wingStart - wingW;

      ctx.fillStyle = 'rgba(125, 211, 252, 0.12)';
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(wx, -wingH / 2, wingW, wingH);
      ctx.fillRect(wx, -wingH / 2, wingW, wingH);

      // Solar cell grid lines
      ctx.lineWidth = 2;
      for (let c = 1; c < 6; c++) {
        const gx = wx + (wingW * c) / 6;
        ctx.beginPath();
        ctx.moveTo(gx, -wingH / 2);
        ctx.lineTo(gx, wingH / 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(wx, 0);
      ctx.lineTo(wx + wingW, 0);
      ctx.stroke();
    });

    // Signal waves radiating down toward Earth
    const wavePulse = (phase * 1.4) % 1;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.5;
    for (let r = 1; r <= 3; r++) {
      const rad = 22 + r * 18 + wavePulse * 10;
      ctx.beginPath();
      ctx.arc(0, 56, rad, Math.PI * 0.25, Math.PI * 0.75);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.fillText('ISRO SATELLITE (INSAT / GSAT)', x + 28, y + 36);

    // --- B. Lower Section: Supersonic BrahMos Missile Chalk Schematic ---
    const misCx = x + w * 0.54;
    const misCy = y + h * 0.71;
    const misAngle = -0.19;

    // Supersonic trajectory booster arc
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x + 40, y + h - 38);
    ctx.quadraticCurveTo(x + w * 0.35, y + h * 0.56, misCx + 190 * p, misCy - 42);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(misCx, misCy);
    ctx.rotate(misAngle);

    // Cylindrical missile body + ramjet nose cone
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.1)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-210 * p, -26);
    ctx.lineTo(115 * p, -26);
    ctx.lineTo(225 * p, 0); // Sharp supersonic nose cone
    ctx.lineTo(115 * p, 26);
    ctx.lineTo(-210 * p, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Nose intake spike & stabilizer fins
    ctx.beginPath();
    ctx.moveTo(115 * p, -26);
    ctx.lineTo(115 * p, 26);
    // Mid delta wings
    ctx.moveTo(-20, -26);
    ctx.lineTo(-55, -62);
    ctx.lineTo(-85, -26);
    ctx.moveTo(-20, 26);
    ctx.lineTo(-55, 62);
    ctx.lineTo(-85, 26);
    // Tail fins
    ctx.moveTo(-170, -26);
    ctx.lineTo(-205, -56);
    ctx.lineTo(-210, -26);
    ctx.moveTo(-170, 26);
    ctx.lineTo(-205, 56);
    ctx.lineTo(-210, 26);
    ctx.stroke();

    // Exhaust plume chalk strokes
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    for (let f = -1; f <= 1; f++) {
      ctx.beginPath();
      ctx.moveTo(-215, f * 12);
      ctx.lineTo(-275 - Math.sin(phase * Math.PI * 2 + f) * 18, f * 22);
      ctx.stroke();
    }

    // "BRAHMOS" chalk stencil on fuselage
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 26px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText('BRAHMOS', 15, 9);
    ctx.restore();

    ctx.fillStyle = '#fde047';
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('SUPERSONIC CRUISE MISSILE (Mach 2.8–3.0)', x + 28, y + h - 18);

    ctx.restore();
  }

  private drawRightTriangle(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx, state } = this;
    const a = spec.values?.[0] || 3;
    const b = spec.values?.[1] || 4;
    const scale = Math.min((w * 0.42) / b, (h * 0.42) / a);
    const legB = b * scale;
    const legA = a * scale;

    const cx = x + w * 0.42;
    const cy = y + h * 0.62;
    const ax = cx;
    const ay = cy - legA;
    const bx = cx + legB;
    const by = cy;

    const showSquares = state.animationMode === 'area_proof';
    const sqAlpha = showSquares ? 0.22 + Math.sin(phase * Math.PI * 2) * 0.08 : 0.14;

    ctx.fillStyle = `rgba(56, 189, 248, ${sqAlpha})`;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 3;
    ctx.fillRect(cx - legA * p, ay, legA * p, legA);
    ctx.strokeRect(cx - legA * p, ay, legA * p, legA);

    ctx.fillStyle = `rgba(52, 211, 153, ${sqAlpha})`;
    ctx.strokeStyle = '#6ee7b7';
    ctx.fillRect(cx, cy, legB, legB * p * 0.72);
    ctx.strokeRect(cx, cy, legB, legB * p * 0.72);

    const dx = bx - ax;
    const dy = by - ay;
    const nx = dy;
    const ny = -dx;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + nx * 0.55 * p, by + ny * 0.55 * p);
    ctx.lineTo(ax + nx * 0.55 * p, ay + ny * 0.55 * p);
    ctx.closePath();
    ctx.fillStyle = `rgba(250, 204, 21, ${sqAlpha + 0.04})`;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    const r = 28;
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 4;
    ctx.strokeRect(cx, cy - r, r, r);

    const labels = spec.labels || [`a = ${a}`, `b = ${b}`, `c = ${Math.hypot(a, b).toFixed(0)}`];
    ctx.font = '700 34px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(labels[0] || 'a', cx - legA * 0.88, cy - legA * 0.45);
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(labels[1] || 'b', cx + legB * 0.28, cy + 56);
    ctx.fillStyle = '#fde047';
    ctx.fillText(labels[2] || 'c', (ax + bx) / 2 + 24, (ay + by) / 2 - 28);
  }

  private drawCoordinateCurve(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx, state } = this;
    const a = spec.values?.[0] ?? 1;
    const b = spec.values?.[1] ?? -4;
    const c = spec.values?.[2] ?? 3;

    const originX = x + w * 0.35;
    const originY = y + h * 0.62;
    const unitX = w / 10;
    const unitY = h / 10;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 2;
    for (let gx = -3; gx <= 6; gx++) {
      const px = originX + gx * unitX;
      ctx.beginPath();
      ctx.moveTo(px, y + 10);
      ctx.lineTo(px, y + h - 10);
      ctx.stroke();
    }
    for (let gy = -3; gy <= 5; gy++) {
      const py = originY - gy * unitY;
      ctx.beginPath();
      ctx.moveTo(x + 10, py);
      ctx.lineTo(x + w - 10, py);
      ctx.stroke();
    }

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 10, originY);
    ctx.lineTo(x + w - 10, originY);
    ctx.moveTo(originX, y + 10);
    ctx.lineTo(originX, y + h - 10);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 22px "IBM Plex Mono", monospace';
    ctx.fillText('x', x + w - 26, originY - 14);
    ctx.fillText('y', originX + 14, y + 32);

    const xStart = -2.5;
    const xEnd = 5.5;
    const drawEnd = xStart + (xEnd - xStart) * p;

    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 6;
    ctx.beginPath();
    let started = false;
    for (let xv = xStart; xv <= drawEnd; xv += 0.08) {
      const yv = a * xv * xv + b * xv + c;
      const px = originX + xv * unitX;
      const py = originY - yv * unitY;
      if (py < y + 10 || py > y + h - 10) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();

    if (a !== 0) {
      const vx = -b / (2 * a);
      const vy = a * vx * vx + b * vx + c;
      const vpx = originX + vx * unitX;
      const vpy = originY - vy * unitY;
      if (vpx > x && vpx < x + w && vpy > y && vpy < y + h) {
        const radius =
          state.animationMode === 'pulse_vertex'
            ? 12 + Math.sin(phase * Math.PI * 2) * 5
            : 10;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(vpx, vpy, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.font = '600 22px "IBM Plex Mono", monospace';
        ctx.fillText(`Vertex (${vx.toFixed(1)}, ${vy.toFixed(1)})`, vpx + 16, vpy + 28);
      }

      if (state.animationMode === 'slope_tangent') {
        const tx = -0.5 + Math.sin(phase * Math.PI * 2) * 2.2 + 1.5;
        const ty = a * tx * tx + b * tx + c;
        const slope = 2 * a * tx + b;
        const tpx = originX + tx * unitX;
        const tpy = originY - ty * unitY;
        const span = 1.6;
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(originX + (tx - span) * unitX, originY - (ty - slope * span) * unitY);
        ctx.lineTo(originX + (tx + span) * unitX, originY - (ty + slope * span) * unitY);
        ctx.stroke();

        ctx.fillStyle = '#6ee7b7';
        ctx.beginPath();
        ctx.arc(tpx, tpy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(`slope m = ${slope.toFixed(2)}`, tpx + 14, tpy - 14);
      }
    }
  }

  private drawCircleGeometry(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) * 0.36;
    const radiusVal = spec.values?.[0] || 5;

    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2 * p);
    ctx.stroke();

    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2 * p);
    ctx.fill();

    const angle = phase * Math.PI * 2 * 0.35;
    const rx = cx + Math.cos(angle) * r;
    const ry = cy + Math.sin(angle) * r;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(rx, ry);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.fillText(`r = ${radiusVal}`, (cx + rx) / 2 + 12, (cy + ry) / 2 - 12);
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(
      `Area = πr² ≈ ${(Math.PI * radiusVal * radiusVal).toFixed(1)}`,
      x + 36,
      y + h - 24
    );
  }

  private drawFractionVisual(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    const num = Math.max(1, Math.min(12, Math.round(spec.values?.[0] || 3)));
    const den = Math.max(num, Math.min(12, Math.round(spec.values?.[1] || 4)));
    const cx = x + w / 2;
    const cy = y + h / 2 - 16;
    const r = Math.min(w, h) * 0.36;

    for (let i = 0; i < den; i++) {
      const start = (i / den) * Math.PI * 2 - Math.PI / 2;
      const end = ((i + 1) / den) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, end);
      ctx.closePath();

      const filled = i < Math.ceil(num * p);
      ctx.fillStyle = filled
        ? i === Math.floor(phase * num)
          ? '#fde047'
          : '#38bdf8'
        : 'rgba(30, 41, 59, 0.75)';
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${num} / ${den}  =  ${((num / den) * 100).toFixed(0)}%`, cx, y + h - 20);
    ctx.textAlign = 'left';
  }

  private drawNumberLine(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number
  ) {
    const { ctx } = this;
    const min = spec.values?.[0] ?? -5;
    const max = spec.values?.[1] ?? 5;
    const mark = spec.values?.[2] ?? 2;
    const cy = y + h / 2;

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 24, cy);
    ctx.lineTo(x + 24 + (w - 48) * p, cy);
    ctx.stroke();

    const steps = Math.min(12, Math.max(2, Math.round(max - min)));
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i <= steps; i++) {
      const val = min + ((max - min) * i) / steps;
      const px = x + 36 + ((w - 72) * i) / steps;
      ctx.beginPath();
      ctx.moveTo(px, cy - 16);
      ctx.lineTo(px, cy + 16);
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(val.toFixed(0), px, cy + 48);
    }

    const markRatio = (mark - min) / Math.max(0.0001, max - min);
    const mx = x + 36 + (w - 72) * Math.max(0, Math.min(1, markRatio));
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(mx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(`x = ${mark}`, mx, cy - 34);
    ctx.textAlign = 'left';
  }

  private drawBarChart(spec: DiagramSpec, x: number, y: number, w: number, h: number, p: number) {
    const { ctx } = this;
    const values = spec.values?.length ? spec.values.slice(0, 6) : [4, 7, 5, 9];
    const labels = spec.labels?.length ? spec.labels : values.map((_, i) => `Item ${i + 1}`);
    const maxVal = Math.max(...values, 1);
    const barGap = 28;
    const barW = (w - 64 - barGap * (values.length - 1)) / values.length;
    const baseY = y + h - 64;
    const palette = ['#38bdf8', '#34d399', '#facc15', '#818cf8', '#2dd4bf', '#fb7185'];

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 24, baseY);
    ctx.lineTo(x + w - 24, baseY);
    ctx.stroke();

    ctx.textAlign = 'center';
    values.forEach((val, idx) => {
      const bh = (val / maxVal) * (h - 140) * p;
      const bx = x + 32 + idx * (barW + barGap);
      ctx.fillStyle = palette[idx % palette.length];
      ctx.beginPath();
      ctx.roundRect(bx, baseY - bh, barW, bh, [10, 10, 0, 0]);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px "IBM Plex Mono", monospace';
      ctx.fillText(String(val), bx + barW / 2, baseY - bh - 14);
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText((labels[idx] || '').slice(0, 12), bx + barW / 2, baseY + 34);
    });
    ctx.textAlign = 'left';
  }

  private drawForceDiagram(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number
  ) {
    const { ctx } = this;
    const cx = x + w / 2;
    const cy = y + h * 0.54;
    const boxSize = 136;

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 40, cy + boxSize / 2);
    ctx.lineTo(x + w - 40, cy + boxSize / 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(cx - boxSize / 2, cy - boxSize / 2, boxSize, boxSize, 14);
    ctx.fill();
    ctx.stroke();

    const labels = spec.labels || [
      'N (Normal Force)',
      'F_app (Applied)',
      'mg (Gravity)',
      'f (Friction)',
    ];
    const massVal = spec.values?.[0] || 5;

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`m = ${massVal} kg`, cx, cy + 8);

    const vecLen = 155 * p;
    this.drawVectorArrow(cx, cy - boxSize / 2, cx, cy - boxSize / 2 - vecLen, '#6ee7b7', labels[0]);
    this.drawVectorArrow(cx + boxSize / 2, cy, cx + boxSize / 2 + vecLen, cy, '#7dd3fc', labels[1]);
    this.drawVectorArrow(cx, cy + boxSize / 2, cx, cy + boxSize / 2 + vecLen * 0.9, '#fda4af', labels[2]);
    this.drawVectorArrow(
      cx - boxSize / 2,
      cy,
      cx - boxSize / 2 - vecLen * 0.75,
      cy,
      '#fde047',
      labels[3]
    );
    ctx.textAlign = 'left';
  }

  private drawVectorArrow(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    label?: string
  ) {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const angle = Math.atan2(y2 - y1, x2 - x1);
    const head = 18;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();

    if (label) {
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const offsetY = y2 < y1 ? -16 : y2 > y1 ? 26 : -16;
      ctx.fillText(label.slice(0, 22), x2, y2 + offsetY);
    }
    ctx.restore();
  }

  private drawElectricCircuit(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    const rx = x + 90;
    const ry = y + 90;
    const rw = w - 180;
    const rh = h - 180;

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.strokeRect(rx, ry, rw * p, rh);

    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(rx + rw / 2 - 110, ry - 32, 220, 64, 12);
    ctx.fill();
    ctx.stroke();

    const labels = spec.labels || ['V = 12V Battery', 'R = 4Ω Resistor', 'I = 3A Current'];
    ctx.fillStyle = '#fde047';
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(labels[1] || 'Resistor R', rx + rw / 2, ry + 8);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.roundRect(rx + rw / 2 - 110, ry + rh - 32, 220, 64, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(labels[0] || 'Battery V', rx + rw / 2, ry + rh + 8);

    const chargeX = rx + ((phase * 2) % 1) * rw;
    ctx.fillStyle = '#6ee7b7';
    ctx.beginPath();
    ctx.arc(chargeX, ry, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(labels[2] || 'V = I · R', rx + rw / 2, ry + rh / 2 + 8);
    ctx.textAlign = 'left';
  }

  private drawWaveMotion(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    const midY = y + h / 2;
    const amp = h * 0.3;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 20, midY);
    ctx.lineTo(x + w - 20, midY);
    ctx.stroke();

    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 6;
    ctx.beginPath();
    const maxW = (w - 60) * p;
    for (let dx = 0; dx <= maxW; dx += 4) {
      const rad = (dx / (w - 60)) * Math.PI * 4 - phase * Math.PI * 2;
      const py = midY - Math.sin(rad) * amp;
      if (dx === 0) ctx.moveTo(x + 30 + dx, py);
      else ctx.lineTo(x + 30 + dx, py);
    }
    ctx.stroke();

    const labels = spec.labels || ['Crest (+A)', 'Wavelength λ', 'Trough (-A)'];
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.fillText(labels[0] || 'Crest', x + 90, midY - amp - 18);
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(labels[1] || 'Wavelength λ', x + w * 0.45, midY - 22);
    ctx.fillStyle = '#fda4af';
    ctx.fillText(labels[2] || 'Trough', x + 230, midY + amp + 34);
  }

  private drawChemicalReaction(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number
  ) {
    const { ctx } = this;
    const labels =
      spec.labels && spec.labels.length >= 2
        ? spec.labels
        : ['Reactants: 2H₂ + O₂', 'Reaction: Combustion / Synthesis', 'Product: 2H₂O + Energy'];

    const cy = y + h * 0.34;
    const boxW = (w - 110) / 2;
    const boxH = 150;

    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x + 16, cy - boxH / 2, boxW * p, boxH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
    ctx.strokeStyle = '#6ee7b7';
    ctx.beginPath();
    ctx.roundRect(x + w - 16 - boxW * p, cy - boxH / 2, boxW * p, boxH, 16);
    ctx.fill();
    ctx.stroke();

    this.drawVectorArrow(x + boxW + 24, cy, x + w - boxW - 24, cy, '#fde047', '→');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 26px "IBM Plex Mono", monospace';
    ctx.fillText((labels[0] || 'Reactants').slice(0, 24), x + 16 + boxW / 2, cy + 6);

    ctx.fillStyle = '#6ee7b7';
    ctx.fillText((labels[labels.length - 1] || 'Products').slice(0, 24), x + w - 16 - boxW / 2, cy + 6);

    const eq = spec.equation || '2H₂ + O₂  →  2H₂O';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x + 24, y + h - 180, w - 48, 112, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px "IBM Plex Mono", monospace';
    ctx.fillText(eq.slice(0, 34), x + w / 2, y + h - 120);
    ctx.textAlign = 'left';
  }

  private drawMolecularStructure(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    const cx = x + w / 2;
    const cy = y + h * 0.48;
    const labels = spec.labels?.length ? spec.labels : ['O (Oxygen)', 'H (Hydrogen)', 'H (Hydrogen)', '104.5° Bond Angle'];

    const bondLen = 165 * p;
    const a1 = Math.PI * 0.72 + Math.sin(phase * Math.PI * 2) * 0.03;
    const a2 = Math.PI * 0.28 - Math.sin(phase * Math.PI * 2) * 0.03;

    const h1x = cx + Math.cos(a1) * bondLen;
    const h1y = cy + Math.sin(a1) * bondLen;
    const h2x = cx + Math.cos(a2) * bondLen;
    const h2y = cy + Math.sin(a2) * bondLen;

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(h1x, h1y);
    ctx.moveTo(cx, cy);
    ctx.lineTo(h2x, h2y);
    ctx.stroke();

    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((labels[0] || 'Center').slice(0, 10), cx, cy + 8);

    [
      { ax: h1x, ay: h1y, lbl: labels[1] || 'H' },
      { ax: h2x, ay: h2y, lbl: labels[2] || 'H' },
    ].forEach((node) => {
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(node.ax, node.ay, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(node.lbl.slice(0, 10), node.ax, node.ay + 8);
    });

    if (labels[3]) {
      ctx.fillStyle = '#fde047';
      ctx.font = '600 24px "IBM Plex Mono", monospace';
      ctx.fillText(labels[3], cx, y + h - 40);
    }
    ctx.textAlign = 'left';
  }

  private drawPeriodicElement(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number
  ) {
    const { ctx } = this;
    const atomicNum = spec.values?.[0] || 6;
    const atomicMass = spec.values?.[1] || 12.011;
    const labels = spec.labels?.length ? spec.labels : ['C', 'Carbon', 'Config: 1s² 2s² 2p²'];

    const cardW = 320 * p;
    const cardH = 360 * p;
    const cx = x + w / 2;
    const cy = y + h / 2 - 20;

    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.font = '700 32px "IBM Plex Mono", monospace';
    ctx.fillText(String(atomicNum), cx - cardW / 2 + 28, cy - cardH / 2 + 48);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 104px "Outfit", sans-serif';
    ctx.fillText((labels[0] || 'C').slice(0, 3), cx, cy + 12);

    ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((labels[1] || 'Carbon').slice(0, 18), cx, cy + 84);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.fillText(`${atomicMass} u`, cx, cy + 132);

    if (labels[2]) {
      ctx.fillStyle = '#6ee7b7';
      ctx.fillText(labels[2].slice(0, 28), cx, y + h - 28);
    }
    ctx.textAlign = 'left';
  }

  private drawBiologyCellDiagram(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    const cx = x + w * 0.45;
    const cy = y + h * 0.5;
    const rx = Math.min(w, h) * 0.34 * p;
    const ry = Math.min(w, h) * 0.26 * p;

    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.88, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const nucR = Math.min(rx, ry) * 0.34;
    ctx.fillStyle = 'rgba(99, 102, 241, 0.35)';
    ctx.strokeStyle = '#a5b4fc';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx - rx * 0.15, cy, nucR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e0e7ff';
    ctx.beginPath();
    ctx.arc(cx - rx * 0.15, cy, nucR * 0.38, 0, Math.PI * 2);
    ctx.fill();

    const orgPositions = [
      { ox: cx + rx * 0.35, oy: cy - ry * 0.35, color: '#fde047' },
      { ox: cx + rx * 0.28, oy: cy + ry * 0.36, color: '#38bdf8' },
      { ox: cx - rx * 0.42, oy: cy - ry * 0.38, color: '#34d399' },
    ];
    orgPositions.forEach((org, idx) => {
      const pulse = 1 + Math.sin(phase * Math.PI * 2 + idx) * 0.06;
      ctx.fillStyle = org.color;
      ctx.beginPath();
      ctx.ellipse(org.ox, org.oy, 28 * pulse, 15 * pulse, idx * 0.5, 0, Math.PI * 2);
      ctx.fill();
    });

    const labels =
      spec.labels && spec.labels.length >= 3
        ? spec.labels
        : [
            '1. Nucleus (DNA Control)',
            '2. Mitochondria (ATP Energy)',
            '3. Cell Membrane',
            '4. Cytoplasm',
          ];

    const targets = [
      { tx: cx - rx * 0.15, ty: cy, lx: x + w - 260, ly: y + 70 },
      { tx: cx + rx * 0.35, ty: cy - ry * 0.35, lx: x + w - 260, ly: y + 170 },
      { tx: cx + rx * 0.85, ty: cy, lx: x + w - 260, ly: y + 270 },
      { tx: cx + rx * 0.28, ty: cy + ry * 0.36, lx: x + w - 260, ly: y + 370 },
    ];

    labels.slice(0, 4).forEach((lbl, idx) => {
      const t = targets[idx];
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(t.tx, t.ty);
      ctx.lineTo(t.lx - 12, t.ly);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(lbl.slice(0, 26), t.lx, t.ly + 6);
    });
  }

  private drawDigestiveSystemDiagram(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    ctx.save();
    const cx = x + w * 0.34;
    const topY = y + 32;

    // Head & torso chalk silhouette
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, topY + 46, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(cx - 102, topY + 98, 204, h - 140, 48);
    ctx.stroke();

    // Esophagus tube
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, topY + 62);
    ctx.lineTo(cx, topY + 62 + 135 * p);
    ctx.stroke();

    // Liver (warm amber-coral wedge on viewer-left)
    ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - 66, topY + 195);
    ctx.quadraticCurveTo(cx - 12, topY + 166, cx + 8, topY + 204);
    ctx.quadraticCurveTo(cx - 34, topY + 238, cx - 66, topY + 195);
    ctx.fill();
    ctx.stroke();

    // Stomach J-shaped pouch
    ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx, topY + 196);
    ctx.bezierCurveTo(cx + 72, topY + 192, cx + 84, topY + 286, cx + 18, topY + 298);
    ctx.bezierCurveTo(cx - 18, topY + 302, cx - 22, topY + 242, cx, topY + 196);
    ctx.fill();
    ctx.stroke();

    // Large intestine outer frame
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 56, topY + 468);
    ctx.lineTo(cx - 56, topY + 344);
    ctx.lineTo(cx + 58, topY + 344);
    ctx.lineTo(cx + 58, topY + 478);
    ctx.lineTo(cx, topY + 516);
    ctx.stroke();

    // Coiled small intestine inside
    ctx.strokeStyle = '#fecdd3';
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let r = 0; r < 4; r++) {
      const sy = topY + 372 + r * 26;
      ctx.moveTo(cx - 34, sy);
      ctx.quadraticCurveTo(cx, sy + (r % 2 === 0 ? 12 : -12), cx + 34, sy);
    }
    ctx.stroke();

    // Animated nutrient pulse traveling down the digestive tract
    const pulseT = (phase * 0.45) % 1;
    const py = topY + 62 + pulseT * 435;
    const px = pulseT < 0.35 ? cx : pulseT < 0.55 ? cx + 32 : cx + Math.sin(pulseT * 18) * 26;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();

    // Right-column labeled organs
    const labels = spec.labels?.length
      ? spec.labels.slice(0, 6)
      : [
          '1. Mouth & Salivary Glands',
          '2. Esophagus (Food Pipe)',
          '3. Stomach (Acid & Enzymes)',
          '4. Liver & Pancreas',
          '5. Small Intestine (Absorption)',
          '6. Large Intestine',
        ];
    const calloutAnchors = [
      { ax: cx + 28, ay: topY + 54 },
      { ax: cx + 10, ay: topY + 132 },
      { ax: cx + 56, ay: topY + 244 },
      { ax: cx + 8, ay: topY + 206 },
      { ax: cx + 36, ay: topY + 408 },
      { ax: cx + 58, ay: topY + 472 },
    ];
    const labelX = x + w * 0.57;
    const rowStep = Math.min(82, (h - 90) / Math.max(1, labels.length));

    labels.forEach((lbl, idx) => {
      const ly = y + 66 + idx * rowStep;
      const anchor = calloutAnchors[idx % calloutAnchors.length];
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(anchor.ax, anchor.ay);
      ctx.lineTo(labelX - 12, ly);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(11, 34, 26, 0.85)';
      ctx.strokeStyle = idx % 2 === 0 ? '#a7f3d0' : '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(labelX - 6, ly - 24, w * 0.41, 48, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 22px ${FONT_SANS}`;
      ctx.fillText(lbl.slice(0, 27), labelX + 8, ly + 7);
    });
    ctx.restore();
  }

  private drawGeographyMap(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    ctx.save();
    const cx = x + w * 0.5;
    const cy = y + h * 0.44;
    const rx = w * 0.42;
    const ry = h * 0.34;

    // Globe oval ocean & latitude/longitude graticule
    ctx.fillStyle = 'rgba(14, 116, 144, 0.24)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * p, ry * p, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      const ly = cy + i * (ry * 0.34);
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.92, ly);
      ctx.lineTo(cx + rx * 0.92, ly);
      ctx.stroke();
    }
    for (let j = -2; j <= 2; j++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.abs(j) * rx * 0.36 + 18, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Equator dashed amber chalk highlight
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy);
    ctx.lineTo(cx + rx, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Stylized landmass silhouettes (Eurasia/India, Africa, Americas)
    ctx.fillStyle = 'rgba(167, 243, 208, 0.34)';
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 3;
    const drawLand = (pts: Array<[number, number]>) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        const gx = cx + px * rx;
        const gy = cy + py * ry;
        if (i === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    drawLand([
      [-0.68, -0.45],
      [-0.32, -0.52],
      [-0.28, 0.05],
      [-0.45, 0.55],
      [-0.64, 0.12],
    ]);
    drawLand([
      [-0.1, -0.58],
      [0.62, -0.48],
      [0.72, -0.05],
      [0.36, 0.16],
      [0.24, 0.44],
      [0.06, 0.12],
      [-0.12, 0.36],
      [-0.18, -0.15],
    ]);

    // Compass Rose top-right
    const compX = x + w - 76;
    const compY = y + 72;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(compX, compY, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(compX, compY - 40);
    ctx.lineTo(compX, compY + 40);
    ctx.moveTo(compX - 40, compY);
    ctx.lineTo(compX + 40, compY);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = `800 22px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText('N', compX, compY - 46);
    ctx.textAlign = 'left';

    // Pulsing geographic pin near India / highlight region
    const pulse = 8 + Math.sin(phase * Math.PI * 2) * 4;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx + rx * 0.28, cy - ry * 0.06, pulse, 0, Math.PI * 2);
    ctx.fill();

    // Bottom region legend cards
    const regions = spec.labels?.length
      ? spec.labels.slice(0, 4)
      : ['Equator (0°)', 'Monsoon Winds', 'Major Continents', 'Climate Zones'];
    const cardW = (w - 56) / 2;
    regions.forEach((lbl, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = x + 20 + col * (cardW + 16);
      const by = y + h - 165 + row * 68;
      ctx.fillStyle = 'rgba(11, 34, 26, 0.88)';
      ctx.strokeStyle = idx % 2 === 0 ? '#7dd3fc' : '#a7f3d0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, cardW, 54, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 22px ${FONT_SANS}`;
      ctx.fillText(lbl.slice(0, 24), bx + 16, by + 35);
    });
    ctx.restore();
  }

  private drawGrammarStructure(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number
  ) {
    const { ctx } = this;
    ctx.save();
    const parts = spec.labels?.length
      ? spec.labels.slice(0, 4)
      : ['Subject (Who?)', 'Verb (Action)', 'Object (What?)', 'Example Sentence'];
    const colors = ['#bae6fd', '#fef08a', '#a7f3d0', '#fecdd3'];
    const cx = x + w / 2;

    // Top banner block
    ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(x + 36, y + 28, w - 72, 74, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = `700 28px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText((spec.title || 'Language & Grammar Structure').slice(0, 34), cx, y + 74);

    // Syntax tree branches
    const topNodes = parts.slice(0, 3);
    const nodeW = (w - 84) / Math.max(1, topNodes.length);
    topNodes.forEach((lbl, idx) => {
      const nx = x + 28 + idx * (nodeW + 14) + nodeW / 2;
      const ny = y + 210;
      ctx.strokeStyle = colors[idx];
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx, y + 102);
      ctx.lineTo(nx, ny - 46 * p);
      ctx.stroke();

      ctx.fillStyle = 'rgba(11, 34, 26, 0.9)';
      ctx.beginPath();
      ctx.roundRect(nx - nodeW / 2, ny - 46, nodeW, 96, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = colors[idx];
      ctx.font = `700 23px ${FONT_SANS}`;
      ctx.fillText(lbl.slice(0, 20), nx, ny + 8);
    });

    // Bottom example/rule card
    const exampleText = spec.equation || parts[3] || 'Rule: Subject + Auxiliary + Verb + Object';
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x + 32, y + h - 180, w - 64, 118, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 26px ${FONT_SANS}`;
    ctx.fillText(exampleText.slice(0, 44), cx, y + h - 114);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  private drawAlgorithmCode(
    spec: DiagramSpec,
    x: number,
    y: number,
    w: number,
    h: number,
    p: number,
    phase: number
  ) {
    const { ctx } = this;
    ctx.save();
    const lines = spec.labels?.length
      ? spec.labels.slice(0, 5)
      : [
          '1. Input: data list',
          '2. Initialize variables',
          '3. Loop & compare items',
          '4. Return optimal result',
        ];

    // Chalk code terminal box
    ctx.fillStyle = 'rgba(7, 20, 16, 0.9)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(x + 24, y + 24, w - 48, h - 88, 16);
    ctx.fill();
    ctx.stroke();

    // Header bar
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.fillRect(x + 26, y + 26, w - 52, 52);
    ctx.fillStyle = '#bae6fd';
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.fillText(`> ${(spec.title || 'Algorithm Walkthrough').slice(0, 34)}`, x + 44, y + 60);

    const activeIdx = Math.floor(phase * 1.4) % Math.max(1, lines.length);
    const stepH = Math.min(92, (h - 190) / Math.max(1, lines.length));
    lines.forEach((line, idx) => {
      if (idx / Math.max(1, lines.length) > p) return;
      const ly = y + 114 + idx * stepH;
      if (idx === activeIdx) {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.18)';
        ctx.beginPath();
        ctx.roundRect(x + 38, ly - 28, w - 76, 56, 10);
        ctx.fill();
      }
      ctx.fillStyle = idx === activeIdx ? '#fef08a' : '#f8fafc';
      ctx.font = `600 25px ${FONT_MONO}`;
      ctx.fillText(line.slice(0, 42), x + 52, ly + 8);
    });

    if (spec.equation) {
      ctx.fillStyle = '#a7f3d0';
      ctx.font = `700 24px ${FONT_MONO}`;
      ctx.fillText(`Complexity / Rule: ${spec.equation.slice(0, 34)}`, x + 44, y + h - 84);
    }
    ctx.restore();
  }

  private drawTimeline(spec: DiagramSpec, x: number, y: number, w: number, h: number, p: number) {
    const { ctx } = this;
    const events = spec.labels?.length
      ? spec.labels.slice(0, 4)
      : spec.values?.length
      ? spec.values.slice(0, 4).map((v, i) => `Milestone ${i + 1}: ${v}`)
      : ['Era 1: Origins', 'Era 2: Turning Point', 'Era 3: Transformation', 'Era 4: Legacy'];
    const axisX = x + 76;

    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(axisX, y + 32);
    ctx.lineTo(axisX, y + 32 + (h - 76) * p);
    ctx.stroke();

    const stepH = (h - 86) / Math.max(1, events.length);
    events.forEach((ev, idx) => {
      const ey = y + 58 + idx * stepH;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(axisX, ey, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0b221a';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = 'rgba(11, 34, 26, 0.86)';
      ctx.strokeStyle = idx % 2 === 0 ? '#bae6fd' : '#a7f3d0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(axisX + 32, ey - 36, w - 128, 74, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 25px ${FONT_SANS}`;
      ctx.fillText(ev.slice(0, 38), axisX + 52, ey + 8);
    });
  }

  private drawConceptMap(spec: DiagramSpec, x: number, y: number, w: number, h: number, p: number) {
    const { ctx } = this;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const nodes = spec.labels?.length
      ? spec.labels.slice(0, 4)
      : ['Core Principle', 'Key Mechanism', 'Real-World Example', 'Summary Rule'];

    const offsets = [
      { dx: -w * 0.28, dy: -h * 0.28 },
      { dx: w * 0.28, dy: -h * 0.28 },
      { dx: -w * 0.28, dy: h * 0.28 },
      { dx: w * 0.28, dy: h * 0.28 },
    ];

    nodes.forEach((lbl, idx) => {
      const ox = cx + offsets[idx].dx * p;
      const oy = cy + offsets[idx].dy * p;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ox, oy);
      ctx.stroke();

      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(ox - 135, oy - 38, 270, 76, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl.slice(0, 22), ox, oy + 6);
    });

    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.roundRect(cx - 140, cy - 44, 280, 88, 18);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 25px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((spec.title || 'Core Concept').slice(0, 20), cx, cy + 6);
    ctx.textAlign = 'left';
  }

  private drawFlowchart(spec: DiagramSpec, x: number, y: number, w: number, h: number, p: number) {
    const { ctx } = this;
    const steps = spec.labels?.length
      ? spec.labels.slice(0, 4)
      : [
          '1. Understand Problem',
          '2. Apply Formula',
          '3. Solve Step by Step',
          '4. Verify Result',
        ];
    const count = steps.length;
    const boxH = Math.min(108, (h - 40 - (count - 1) * 44) / count);
    const boxW = w - 64;
    const colors = ['#7dd3fc', '#6ee7b7', '#fde047', '#fda4af'];

    steps.forEach((label, idx) => {
      if (idx / count > p) return;
      const bx = x + 32;
      const by = y + 20 + idx * (boxH + 44);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.84)';
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.strokeStyle = colors[idx % colors.length];
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label.slice(0, 42), bx + boxW / 2, by + boxH / 2 + 8);

      if (idx < count - 1) {
        const ax = bx + boxW / 2;
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ax, by + boxH + 4);
        ctx.lineTo(ax, by + boxH + 36);
        ctx.stroke();
      }
    });
    ctx.textAlign = 'left';
  }

  public dispose() {
    this.texture.dispose();
  }
}
