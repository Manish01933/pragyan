import type {
  DiagramSpec,
  DiagramType,
  RobotEmotion,
  RobotGesture,
  TeachingAction,
  TeachingActionType,
} from '../types/classroom.ts';

export const SUPPORTED_WHITEBOARD_COMMANDS: TeachingActionType[] = [
  'SPEAK',
  'WRITE',
  'DRAW',
  'HIGHLIGHT',
  'ANIMATE',
  'ASK_QUESTION',
  'WAIT_FOR_ANSWER',
  'EXPLAIN_NEXT_STEP',
  'WRITE_TEXT',
  'WRITE_FORMULA',
  'DRAW_LINE',
  'DRAW_SHAPE',
  'DRAW_TRIANGLE',
  'DRAW_GRAPH',
  'DRAW_DIAGRAM',
  'INSERT_LABEL',
  'ERASE',
  'CLEAR_BOARD',
  'SHOW_IMAGE',
  'SHOW_STEP',
  'ANIMATE_OBJECT',
];

export const SUPPORTED_DIAGRAM_TYPES: DiagramType[] = [
  'right_triangle',
  'parabola',
  'coordinate_graph',
  'circle_geometry',
  'fraction_visual',
  'number_line',
  'force_diagram',
  'electric_circuit',
  'wave_motion',
  'chemical_reaction',
  'molecular_structure',
  'periodic_element',
  'biology_cell',
  'plant_photosynthesis',
  'human_heart',
  'human_digestive_system',
  'flowchart',
  'bar_chart',
  'timeline',
  'concept_map',
  'geography_map',
  'grammar_structure',
  'algorithm_code',
  'space_defense_tech',
];

export interface ValidatedActionResult {
  valid: boolean;
  action: TeachingAction;
  warnings: string[];
}

function clampText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  return raw.trim().replace(/\s+/g, ' ').slice(0, maxLen) || fallback;
}

function sanitizeColor(raw: unknown): TeachingAction['color'] {
  const allowed = ['ink', 'blue', 'amber', 'emerald', 'crimson'] as const;
  if (typeof raw === 'string' && (allowed as readonly string[]).includes(raw)) {
    return raw as TeachingAction['color'];
  }
  return 'ink';
}

function sanitizeEmphasis(
  raw: unknown,
  fallback: NonNullable<TeachingAction['emphasis']> = 'step'
): NonNullable<TeachingAction['emphasis']> {
  const allowed = ['title', 'formula', 'step', 'note'] as const;
  if (typeof raw === 'string' && (allowed as readonly string[]).includes(raw)) {
    return raw as NonNullable<TeachingAction['emphasis']>;
  }
  return fallback;
}

function sanitizeEmotion(raw: unknown, fallback: RobotEmotion = 'explaining'): RobotEmotion {
  const allowed: RobotEmotion[] = [
    'friendly',
    'explaining',
    'curious',
    'thinking',
    'encouraging',
    'celebrating',
  ];
  if (typeof raw === 'string' && allowed.includes(raw as RobotEmotion)) {
    return raw as RobotEmotion;
  }
  return fallback;
}

function sanitizeGesture(raw: unknown, fallback: RobotGesture = 'explain'): RobotGesture {
  const allowed: RobotGesture[] = [
    'idle',
    'wave',
    'explain',
    'point_board',
    'write_board',
    'listen',
    'celebrate',
  ];
  if (typeof raw === 'string' && allowed.includes(raw as RobotGesture)) {
    return raw as RobotGesture;
  }
  return fallback;
}

function sanitizeDiagramSpec(
  raw: unknown,
  fallbackType: DiagramType = 'flowchart'
): DiagramSpec {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawType = typeof obj.diagramType === 'string' ? obj.diagramType : '';
  const diagramType: DiagramType = SUPPORTED_DIAGRAM_TYPES.includes(rawType as DiagramType)
    ? (rawType as DiagramType)
    : fallbackType;

  const labels = Array.isArray(obj.labels)
    ? obj.labels
        .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
        .slice(0, 6)
        .map((l) => l.trim().slice(0, 48))
    : undefined;

  const values = Array.isArray(obj.values)
    ? obj.values
        .map((v) => Number(v))
        .filter((n) => Number.isFinite(n))
        .slice(0, 6)
    : undefined;

  return {
    diagramType,
    title: clampText(obj.title, 56, undefined),
    labels,
    values,
    equation: clampText(obj.equation, 48, undefined),
    note: clampText(obj.note, 72, undefined),
  };
}

/**
 * Validates and normalizes any incoming AI whiteboard action so every Phase 1, Phase 2,
 * and Phase 3 command has guaranteed safe, bounded parameters and appropriate robot gestures.
 */
export function validateWhiteboardAction(rawAction: unknown): ValidatedActionResult {
  const warnings: string[] = [];
  const obj =
    typeof rawAction === 'object' && rawAction !== null
      ? (rawAction as Record<string, unknown>)
      : {};

  const rawType = typeof obj.type === 'string' ? obj.type.toUpperCase().trim() : 'SPEAK';
  const type: TeachingActionType = SUPPORTED_WHITEBOARD_COMMANDS.includes(
    rawType as TeachingActionType
  )
    ? (rawType as TeachingActionType)
    : 'SPEAK';

  if (rawType !== type) {
    warnings.push(`Unknown command "${rawType}" normalized to SPEAK.`);
  }

  const defaultGesture: RobotGesture =
    type === 'WRITE' ||
    type === 'WRITE_TEXT' ||
    type === 'WRITE_FORMULA' ||
    type === 'SHOW_STEP' ||
    type === 'INSERT_LABEL'
      ? 'write_board'
      : type === 'DRAW' ||
        type === 'DRAW_LINE' ||
        type === 'DRAW_SHAPE' ||
        type === 'DRAW_TRIANGLE' ||
        type === 'DRAW_GRAPH' ||
        type === 'DRAW_DIAGRAM' ||
        type === 'SHOW_IMAGE' ||
        type === 'HIGHLIGHT' ||
        type === 'ANIMATE' ||
        type === 'ANIMATE_OBJECT' ||
        type === 'ERASE' ||
        type === 'CLEAR_BOARD'
      ? 'point_board'
      : type === 'ASK_QUESTION' || type === 'WAIT_FOR_ANSWER'
      ? 'listen'
      : 'explain';

  const defaultEmotion: RobotEmotion =
    type === 'ASK_QUESTION' || type === 'WAIT_FOR_ANSWER' ? 'curious' : 'explaining';

  const action: TeachingAction = {
    type,
    speech: clampText(obj.speech, 520, undefined),
    text: clampText(obj.text, 140, undefined),
    title: clampText(obj.title, 72, undefined),
    stepNumber: typeof obj.stepNumber === 'number' && Number.isFinite(obj.stepNumber)
      ? Math.max(1, Math.min(20, Math.round(obj.stepNumber)))
      : undefined,
    color: sanitizeColor(obj.color),
    emphasis: sanitizeEmphasis(
      obj.emphasis,
      type === 'WRITE_FORMULA' ? 'formula' : type === 'SHOW_STEP' ? 'step' : 'step'
    ),
    clearBoard: Boolean(obj.clearBoard) || type === 'CLEAR_BOARD',
    robotEmotion: sanitizeEmotion(obj.robotEmotion, defaultEmotion),
    robotGesture: sanitizeGesture(obj.robotGesture, defaultGesture),
  };

  // Validate command-specific parameters
  switch (type) {
    case 'WRITE':
    case 'WRITE_TEXT':
      if (!action.text && action.speech) {
        action.text = action.speech.slice(0, 90);
      }
      break;

    case 'WRITE_FORMULA':
      action.emphasis = 'formula';
      action.color = obj.color ? sanitizeColor(obj.color) : 'blue';
      if (!action.text) {
        action.text = clampText(obj.equation || obj.title, 90, 'Key Relationship');
        warnings.push('WRITE_FORMULA missing text; populated from equation/fallback.');
      }
      break;

    case 'SHOW_STEP': {
      const stepNum = action.stepNumber ?? 1;
      const rawStepText = action.text || action.title || 'Proceed to the next calculation step.';
      action.text = rawStepText.startsWith('Step')
        ? rawStepText
        : `Step ${stepNum}: ${rawStepText}`;
      action.emphasis = 'step';
      break;
    }

    case 'DRAW_TRIANGLE':
      action.diagram = sanitizeDiagramSpec(obj.diagram, 'right_triangle');
      action.diagram.diagramType = 'right_triangle';
      if (!action.diagram.values || action.diagram.values.length < 2) {
        action.diagram.values = [3, 4, 5];
      }
      break;

    case 'DRAW_GRAPH':
      action.diagram = sanitizeDiagramSpec(obj.diagram, 'coordinate_graph');
      if (
        action.diagram.diagramType !== 'coordinate_graph' &&
        action.diagram.diagramType !== 'parabola' &&
        action.diagram.diagramType !== 'bar_chart' &&
        action.diagram.diagramType !== 'number_line'
      ) {
        action.diagram.diagramType = 'coordinate_graph';
      }
      break;

    case 'DRAW':
    case 'DRAW_DIAGRAM':
      action.diagram = sanitizeDiagramSpec(obj.diagram, 'flowchart');
      break;

    case 'DRAW_LINE': {
      const coords = Array.isArray(obj.coordinates)
        ? obj.coordinates.map((c) => Number(c)).filter((n) => Number.isFinite(n))
        : [0.15, 0.5, 0.85, 0.5];
      action.coordinates =
        coords.length >= 4
          ? coords.slice(0, 4).map((n) => Math.max(0.05, Math.min(0.95, n)))
          : [0.15, 0.5, 0.85, 0.5];
      break;
    }

    case 'DRAW_SHAPE': {
      const allowedShapes = ['rectangle', 'circle', 'polygon', 'arrow'] as const;
      action.shapeType =
        typeof obj.shapeType === 'string' &&
        (allowedShapes as readonly string[]).includes(obj.shapeType)
          ? (obj.shapeType as TeachingAction['shapeType'])
          : 'rectangle';
      break;
    }

    case 'INSERT_LABEL': {
      if (!action.text) {
        action.text = clampText(obj.title || obj.highlightTarget, 48, 'Key Label');
      }
      const posObj =
        typeof obj.labelPosition === 'object' && obj.labelPosition !== null
          ? (obj.labelPosition as Record<string, unknown>)
          : {};
      const lx = Number(posObj.x);
      const ly = Number(posObj.y);
      action.labelPosition = {
        x: Number.isFinite(lx) ? Math.max(0.08, Math.min(0.92, lx)) : 0.5,
        y: Number.isFinite(ly) ? Math.max(0.08, Math.min(0.92, ly)) : 0.3,
      };
      break;
    }

    case 'SHOW_IMAGE':
      action.imageCaption = clampText(
        obj.imageCaption || obj.title || obj.text,
        72,
        'Visual Scientific Illustration'
      );
      if (obj.diagram) {
        action.diagram = sanitizeDiagramSpec(obj.diagram, 'biology_cell');
      }
      break;

    case 'HIGHLIGHT':
      action.highlightTarget = clampText(obj.highlightTarget || obj.text, 64, undefined);
      break;

    case 'ERASE':
      action.eraseTarget = clampText(obj.eraseTarget || obj.text, 64, 'last_line');
      break;

    case 'CLEAR_BOARD':
      action.clearBoard = true;
      break;

    case 'ANIMATE':
    case 'ANIMATE_OBJECT': {
      const allowedModes = [
        'trace',
        'area_proof',
        'pulse_vertex',
        'slope_tangent',
        'fill_slices',
        'orbit_flow',
        'wave_oscillation',
      ] as const;
      action.animationMode =
        typeof obj.animationMode === 'string' &&
        (allowedModes as readonly string[]).includes(obj.animationMode)
          ? (obj.animationMode as TeachingAction['animationMode'])
          : 'area_proof';
      break;
    }

    case 'ASK_QUESTION':
      action.question = clampText(
        obj.question || obj.text || obj.speech,
        200,
        'Can you apply this concept to solve the next step?'
      );
      if (Array.isArray(obj.choices)) {
        action.choices = obj.choices
          .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
          .slice(0, 4)
          .map((c) => c.trim().slice(0, 64));
      }
      if (typeof obj.correctChoiceIndex === 'number' && Number.isFinite(obj.correctChoiceIndex)) {
        action.correctChoiceIndex = Math.max(0, Math.min(3, Math.round(obj.correctChoiceIndex)));
      }
      action.expectedAnswerHint = clampText(obj.expectedAnswerHint, 180, undefined);
      break;

    default:
      break;
  }

  return {
    valid: warnings.length === 0,
    action,
    warnings,
  };
}

export function validateWhiteboardActionSequence(rawActions: unknown[]): TeachingAction[] {
  if (!Array.isArray(rawActions)) return [];
  return rawActions
    .slice(0, 12)
    .map((item) => validateWhiteboardAction(item).action);
}
