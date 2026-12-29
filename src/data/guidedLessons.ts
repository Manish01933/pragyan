import type { GuidedLesson } from '../types/classroom';

export const GUIDED_LESSONS: GuidedLesson[] = [
  {
    id: 'pythagorean-theorem',
    title: 'Pythagorean Theorem — Visual Proof',
    subject: 'Mathematics · Geometry',
    gradeRange: 'Class 7 – Class 10',
    defaultGrade: 'Class 8',
    description:
      'Step-by-step geometric proof of a² + b² = c² with live whiteboard right-triangle construction, area squares, and an interactive quiz.',
    steps: [
      {
        stepNumber: 1,
        title: 'Meet the Right-Angled Triangle',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Welcome to our visual Mathematics lesson on the Pythagorean Theorem! Look at the whiteboard beside me. Whenever a triangle has one exact 90-degree corner, we call it a right-angled triangle.',
            robotEmotion: 'friendly',
            robotGesture: 'explain',
          },
          {
            type: 'WRITE',
            clearBoard: true,
            title: 'Lesson 1: The Pythagorean Theorem',
            text: 'Right-Angled Triangle: ∠C = 90°',
            color: 'blue',
            emphasis: 'title',
            robotGesture: 'write_board',
          },
          {
            type: 'DRAW',
            diagram: {
              diagramType: 'right_triangle',
              title: 'Right Triangle ABC (3-4-5)',
              labels: ['a = 3', 'b = 4', 'c = ?'],
              values: [3, 4, 5],
              equation: 'a² + b² = c²',
              note: 'Hypotenuse c is always opposite the 90° angle',
            },
            robotGesture: 'point_board',
          },
          {
            type: 'WRITE',
            text: '• Legs: a = 3 units (height), b = 4 units (base)',
            color: 'ink',
            emphasis: 'step',
            robotGesture: 'write_board',
          },
          {
            type: 'WRITE',
            text: '• Hypotenuse: c = longest side, opposite the 90° angle',
            color: 'emerald',
            emphasis: 'step',
            robotGesture: 'point_board',
          },
        ],
      },
      {
        stepNumber: 2,
        title: 'Squares Built on Each Side',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Here is the geometric magic Pythagoras discovered! Imagine building a square on each of the three sides. The area of the square on side a plus the area of the square on side b equals the exact area of the square on hypotenuse c.',
            robotEmotion: 'explaining',
            robotGesture: 'explain',
          },
          {
            type: 'WRITE_FORMULA',
            text: 'Step 2: Formula   a² + b² = c²',
            color: 'blue',
            emphasis: 'formula',
            robotGesture: 'write_board',
          },
          {
            type: 'ANIMATE_OBJECT',
            animationMode: 'area_proof',
            robotGesture: 'point_board',
          },
          {
            type: 'HIGHLIGHT',
            highlightTarget: 'a² + b² = c²',
            color: 'amber',
            robotGesture: 'point_board',
          },
        ],
      },
      {
        stepNumber: 3,
        title: 'Substitute and Solve for c',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Now let us plug in our numbers step by step. Side a is 3, so 3 squared is 9. Side b is 4, so 4 squared is 16. Adding 9 and 16 gives 25. Taking the square root of 25 reveals that hypotenuse c equals 5!',
            robotEmotion: 'explaining',
            robotGesture: 'write_board',
          },
          {
            type: 'WRITE_FORMULA',
            text: '3² + 4² = c²   ⇒   9 + 16 = c²',
            color: 'ink',
            emphasis: 'formula',
            robotGesture: 'write_board',
          },
          {
            type: 'WRITE_FORMULA',
            text: 'c² = 25   ⇒   c = √25 = 5 units',
            color: 'emerald',
            emphasis: 'formula',
            robotGesture: 'write_board',
          },
          {
            type: 'DRAW_TRIANGLE',
            diagram: {
              diagramType: 'right_triangle',
              title: 'Solved: 3-4-5 Right Triangle',
              labels: ['a = 3 (a²=9)', 'b = 4 (b²=16)', 'c = 5 (c²=25)'],
              values: [3, 4, 5],
              equation: '9 + 16 = 25',
              note: 'Classic 3-4-5 Pythagorean Triple!',
            },
            robotGesture: 'point_board',
          },
          {
            type: 'HIGHLIGHT',
            highlightTarget: 'c = √25 = 5',
            color: 'emerald',
            robotGesture: 'celebrate',
          },
        ],
      },
      {
        stepNumber: 4,
        title: 'Quick Class Check — Solve a New Triangle',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Your turn! Suppose a ladder leans against a wall forming a right triangle with base b equals 6 meters and height a equals 8 meters. What is the length of the hypotenuse c? Choose an answer or tell me using your microphone!',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
          {
            type: 'SHOW_STEP',
            stepNumber: 4,
            text: 'Practice: If a = 6 and b = 8, find c = √(6² + 8²)',
            color: 'amber',
            emphasis: 'step',
            robotGesture: 'write_board',
          },
          {
            type: 'ASK_QUESTION',
            question: 'If a = 6 and b = 8 in a right triangle, what is the hypotenuse c?',
            choices: ['c = 10', 'c = 12', 'c = 14', 'c = 100'],
            correctChoiceIndex: 0,
            expectedAnswerHint: '6² + 8² = 36 + 64 = 100, and √100 = 10.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
          {
            type: 'WAIT_FOR_ANSWER',
            text: 'Waiting for student response...',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
        ],
      },
      {
        stepNumber: 5,
        title: 'Verify & Real-World Applications',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Fantastic work! Since 6 squared is 36 and 8 squared is 64, their sum is 100, and the square root of 100 is 10. Architects, GPS navigation satellites, and 3D game engines use this exact formula millions of times every second to measure distance!',
            robotEmotion: 'celebrating',
            robotGesture: 'celebrate',
          },
          {
            type: 'WRITE_FORMULA',
            text: 'Solution: 6² + 8² = 36 + 64 = 100  ⇒  c = 10',
            color: 'emerald',
            emphasis: 'formula',
            robotGesture: 'write_board',
          },
          {
            type: 'EXPLAIN_NEXT_STEP',
            text: 'Next: Ask me to try a 3D distance problem, or switch to Quadratic Equations!',
            robotEmotion: 'encouraging',
            robotGesture: 'explain',
          },
        ],
      },
    ],
  },
  {
    id: 'quadratic-parabola',
    title: 'Quadratic Equations & Parabolas',
    subject: 'Mathematics · Algebra',
    gradeRange: 'Class 9 – Class 12',
    defaultGrade: 'Class 10',
    description:
      'Visualize y = x² - 4x + 3 on a coordinate plane, locate vertex and roots, and apply the Quadratic Formula.',
    steps: [
      {
        stepNumber: 1,
        title: 'Graphing y = x² - 4x + 3',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Let us explore Quadratic Equations! Every quadratic function of the form y equals a x squared plus b x plus c draws a graceful U-shaped curve called a parabola.',
            robotEmotion: 'friendly',
            robotGesture: 'explain',
          },
          {
            type: 'WRITE_TEXT',
            clearBoard: true,
            title: 'Quadratic Function & Parabola',
            text: 'Standard Form: y = ax² + bx + c',
            color: 'blue',
            emphasis: 'title',
            robotGesture: 'write_board',
          },
          {
            type: 'DRAW_GRAPH',
            diagram: {
              diagramType: 'parabola',
              title: 'y = x² - 4x + 3',
              values: [1, -4, 3],
              labels: ['Root x=1', 'Vertex (2, -1)', 'Root x=3'],
              equation: 'y = x² - 4x + 3',
              note: 'Opens upward because a = 1 > 0',
            },
            robotGesture: 'point_board',
          },
          {
            type: 'ANIMATE_OBJECT',
            animationMode: 'pulse_vertex',
            robotGesture: 'point_board',
          },
        ],
      },
      {
        stepNumber: 2,
        title: 'Finding the Roots with the Quadratic Formula',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Where the parabola crosses the x-axis, y equals zero. We can find those exact roots using the Quadratic Formula: x equals minus b plus or minus the square root of b squared minus 4 a c, all divided by 2 a.',
            robotEmotion: 'explaining',
            robotGesture: 'write_board',
          },
          {
            type: 'WRITE_FORMULA',
            text: 'x = [ -b ± √(b² - 4ac) ] / 2a',
            color: 'blue',
            emphasis: 'formula',
            robotGesture: 'write_board',
          },
          {
            type: 'SHOW_STEP',
            stepNumber: 2,
            text: 'Discriminant D = (-4)² - 4(1)(3) = 16 - 12 = 4',
            color: 'ink',
            emphasis: 'step',
            robotGesture: 'write_board',
          },
          {
            type: 'WRITE_FORMULA',
            text: 'x = (4 ± √4) / 2  ⇒  x₁ = 1,  x₂ = 3',
            color: 'emerald',
            emphasis: 'formula',
            robotGesture: 'write_board',
          },
          {
            type: 'HIGHLIGHT',
            highlightTarget: 'x₁ = 1,  x₂ = 3',
            color: 'emerald',
            robotGesture: 'point_board',
          },
        ],
      },
      {
        stepNumber: 3,
        title: 'Discriminant Check Quiz',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Quick check for the whole class! When the discriminant b squared minus 4 a c is positive, how many distinct real roots does the quadratic equation have?',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
          {
            type: 'ASK_QUESTION',
            question: 'If D = b² - 4ac > 0, how many distinct real roots exist?',
            choices: [
              '2 distinct real roots',
              '1 repeated root',
              'No real roots',
              'Infinite roots',
            ],
            correctChoiceIndex: 0,
            expectedAnswerHint: 'When D > 0, ±√D produces two distinct real x-intercepts.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
          {
            type: 'WAIT_FOR_ANSWER',
            text: 'Choose your answer or speak into the microphone.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
        ],
      },
    ],
  },
  {
    id: 'biology-eukaryotic-cell',
    title: 'Biology: Structure of a Eukaryotic Cell',
    subject: 'Biology · Cell Science',
    gradeRange: 'Class 6 – Class 11',
    defaultGrade: 'Class 8',
    description:
      'Annotated biological cell diagram exploring the Nucleus, Mitochondria, Cell Membrane, and Cytoplasm with interactive organelle checks.',
    steps: [
      {
        stepNumber: 1,
        title: 'Exploring the Living Cell & Organelles',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Welcome to Biology! Every living plant and animal is built from microscopic units called cells. Look at the whiteboard as I draw a eukaryotic cell and label its four key organelles.',
            robotEmotion: 'friendly',
            robotGesture: 'explain',
          },
          {
            type: 'CLEAR_BOARD',
            title: 'Biology: Eukaryotic Cell Structure',
          },
          {
            type: 'WRITE_TEXT',
            text: 'Cell: The fundamental structural & functional unit of life',
            color: 'emerald',
            emphasis: 'title',
            robotGesture: 'write_board',
          },
          {
            type: 'DRAW_DIAGRAM',
            diagram: {
              diagramType: 'biology_cell',
              title: 'Eukaryotic Animal Cell',
              labels: [
                '1. Nucleus (DNA Control)',
                '2. Mitochondria (ATP Power)',
                '3. Cell Membrane (Gate)',
                '4. Cytoplasm (Fluid Matrix)',
              ],
              note: 'Organelles work together like a miniature city',
            },
            robotGesture: 'point_board',
          },
          {
            type: 'SHOW_STEP',
            stepNumber: 1,
            text: 'Nucleus stores genetic DNA; Mitochondria generate ATP energy',
            color: 'blue',
            robotGesture: 'write_board',
          },
          {
            type: 'INSERT_LABEL',
            text: 'Mitochondria = Powerhouse',
            labelPosition: { x: 0.35, y: 0.86 },
            color: 'amber',
            robotGesture: 'point_board',
          },
        ],
      },
      {
        stepNumber: 2,
        title: 'Organelle Function Check',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Notice the amber mitochondria inside the cytoplasm. They convert glucose and oxygen into ATP chemical energy. Can you tell me which organelle is known as the powerhouse of the cell?',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
          {
            type: 'HIGHLIGHT',
            highlightTarget: 'Mitochondria',
            color: 'amber',
            robotGesture: 'point_board',
          },
          {
            type: 'ASK_QUESTION',
            question: 'Which organelle produces ATP energy and is called the powerhouse of the cell?',
            choices: ['Mitochondria', 'Nucleus', 'Ribosome', 'Vacuole'],
            correctChoiceIndex: 0,
            expectedAnswerHint: 'Mitochondria carry out cellular respiration to produce ATP.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
          {
            type: 'WAIT_FOR_ANSWER',
            text: 'Select an organelle or answer using your microphone.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
        ],
      },
    ],
  },
  {
    id: 'chemistry-equations-water',
    title: 'Chemistry: Balancing Chemical Equations',
    subject: 'Chemistry · Reactions',
    gradeRange: 'Class 8 – Class 12',
    defaultGrade: 'Class 9',
    description:
      'Visual reaction diagram and molecular structure showing conservation of atoms in 2H₂ + O₂ → 2H₂O.',
    steps: [
      {
        stepNumber: 1,
        title: 'Law of Conservation of Mass',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Welcome to Chemistry! In any chemical reaction, atoms are neither created nor destroyed. Watch the whiteboard as we balance the reaction of hydrogen and oxygen gas forming water.',
            robotEmotion: 'friendly',
            robotGesture: 'explain',
          },
          {
            type: 'CLEAR_BOARD',
            title: 'Chemistry: Balancing Chemical Equations',
          },
          {
            type: 'WRITE_FORMULA',
            text: 'Unbalanced: H₂ + O₂  →  H₂O',
            color: 'crimson',
            robotGesture: 'write_board',
          },
          {
            type: 'WRITE_FORMULA',
            text: 'Balanced:   2H₂ + O₂  →  2H₂O',
            color: 'emerald',
            robotGesture: 'write_board',
          },
          {
            type: 'DRAW_DIAGRAM',
            diagram: {
              diagramType: 'chemical_reaction',
              title: 'Synthesis of Water',
              labels: ['Reactants: 2H₂ + O₂', 'Reaction', 'Products: 2H₂O'],
              equation: '2H₂ + O₂ → 2H₂O',
              note: '4 H atoms & 2 O atoms on both sides',
            },
            robotGesture: 'point_board',
          },
          {
            type: 'HIGHLIGHT',
            highlightTarget: '2H₂ + O₂  →  2H₂O',
            color: 'emerald',
            robotGesture: 'point_board',
          },
        ],
      },
      {
        stepNumber: 2,
        title: 'Water Molecular Structure & Stoichiometry Check',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Now look at the bent molecular structure of H2O with its 104.5 degree bond angle. How many total hydrogen atoms are present on each side of the balanced equation 2 H2 plus O2 gives 2 H2O?',
            robotEmotion: 'curious',
            robotGesture: 'point_board',
          },
          {
            type: 'DRAW_DIAGRAM',
            diagram: {
              diagramType: 'molecular_structure',
              title: 'H₂O Covalent Bond Geometry',
              labels: ['O', 'H', 'H', '104.5° Bent Geometry'],
              equation: 'H — O — H',
              note: 'Two covalent O-H bonds share electron pairs',
            },
            robotGesture: 'point_board',
          },
          {
            type: 'ASK_QUESTION',
            question: 'In the balanced equation 2H₂ + O₂ → 2H₂O, how many Hydrogen atoms are on each side?',
            choices: ['4 Hydrogen atoms', '2 Hydrogen atoms', '6 Hydrogen atoms', '1 Hydrogen atom'],
            correctChoiceIndex: 0,
            expectedAnswerHint: '2 molecules of H₂ contain 2 × 2 = 4 Hydrogen atoms.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
          {
            type: 'WAIT_FOR_ANSWER',
            text: 'Choose your answer or reply by voice.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
        ],
      },
    ],
  },
  {
    id: 'calculus-derivatives',
    title: 'Derivatives & Instantaneous Slope',
    subject: 'Mathematics · Calculus',
    gradeRange: 'Class 12 – Postgraduate',
    defaultGrade: 'Undergraduate',
    description:
      'Understand differentiation geometrically as a secant line collapsing into the tangent line at a point.',
    steps: [
      {
        stepNumber: 1,
        title: 'From Average Rate to Instantaneous Slope',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Welcome to Calculus! A derivative measures how fast a function is changing at one exact instant. On the whiteboard, watch the slope of the tangent line kissing the curve f of x equals x squared.',
            robotEmotion: 'friendly',
            robotGesture: 'explain',
          },
          {
            type: 'WRITE_FORMULA',
            clearBoard: true,
            title: 'Calculus: The Derivative f′(x)',
            text: 'f′(x) = lim(h→0) [ f(x + h) - f(x) ] / h',
            color: 'blue',
            emphasis: 'formula',
            robotGesture: 'write_board',
          },
          {
            type: 'DRAW_GRAPH',
            diagram: {
              diagramType: 'coordinate_graph',
              title: 'Tangent Slope on f(x) = 0.5x²',
              values: [0.5, 0, 0],
              labels: ['f(x) = 0.5x²', 'f′(x) = x', 'Tangent at x = 2 (m = 2)'],
              equation: 'd/dx (0.5x²) = x',
              note: 'Slope equals the derivative evaluated at x',
            },
            robotGesture: 'point_board',
          },
          {
            type: 'ANIMATE_OBJECT',
            animationMode: 'slope_tangent',
            robotGesture: 'point_board',
          },
        ],
      },
      {
        stepNumber: 2,
        title: 'Power Rule Check',
        actions: [
          {
            type: 'SPEAK',
            speech:
              'Using the Power Rule, the derivative of x to the power n is n times x to the power n minus 1. Let us test that right now!',
            robotEmotion: 'explaining',
            robotGesture: 'explain',
          },
          {
            type: 'WRITE_FORMULA',
            text: 'Power Rule: d/dx (xⁿ) = n · xⁿ⁻¹',
            color: 'emerald',
            emphasis: 'formula',
            robotGesture: 'write_board',
          },
          {
            type: 'ASK_QUESTION',
            question: 'What is the derivative of f(x) = x³ at x = 2?',
            choices: ['12', '6', '8', '9'],
            correctChoiceIndex: 0,
            expectedAnswerHint: 'f′(x) = 3x², so f′(2) = 3(4) = 12.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
          {
            type: 'WAIT_FOR_ANSWER',
            text: 'Submit your answer in the quiz or reply by voice.',
            robotEmotion: 'curious',
            robotGesture: 'listen',
          },
        ],
      },
    ],
  },
];
