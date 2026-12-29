import type {
  GkTopicCard,
  GkTrackId,
  GradeLevel,
  StudentSyllabus,
} from '../types/classroom';

export type SyllabusBoardCategory =
  | 'CBSE'
  | 'ICSE'
  | 'PSEB'
  | 'HBSE'
  | 'IGCSE'
  | 'IB'
  | 'State'
  | 'Exams';

export interface SyllabusPresetTemplate {
  id: string;
  title: string;
  titleHi: string;
  boardOrExam: string;
  boardCategory: SyllabusBoardCategory;
  subject: string;
  gradeLevel: GradeLevel;
  badge: string;
  chapters: Array<{
    chapterNumber: number;
    title: string;
    unit: string;
    subtopics: string[];
  }>;
}

export const SYLLABUS_PRESETS: SyllabusPresetTemplate[] = [
  {
    id: 'cbse-10-sci-math',
    title: 'CBSE Class 10 Science & Maths (NCERT)',
    titleHi: 'CBSE कक्षा 10 विज्ञान व गणित (NCERT)',
    boardOrExam: 'CBSE Board (NCERT)',
    boardCategory: 'CBSE',
    subject: 'Science & Mathematics',
    gradeLevel: 'Class 10',
    badge: 'CBSE 10',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chemical Reactions & Equations',
        unit: 'Chemistry',
        subtopics: ['Balanced Equations', 'Combination & Decomposition', 'Redox Reactions', 'Corrosion & Rancidity'],
      },
      {
        chapterNumber: 2,
        title: 'Triangles & Pythagoras Theorem',
        unit: 'Mathematics',
        subtopics: ['Similar Triangles', 'Basic Proportionality Theorem', 'Pythagoras Proof', 'Area Ratios'],
      },
      {
        chapterNumber: 3,
        title: 'Life Processes & Human Digestion',
        unit: 'Biology',
        subtopics: ['Autotrophic Photosynthesis', 'Human Digestive System', 'Respiration', 'Double Circulation in Heart'],
      },
      {
        chapterNumber: 4,
        title: 'Electricity & Ohm’s Law',
        unit: 'Physics',
        subtopics: ['Electric Current & Potential', 'Ohm’s Law (V = IR)', 'Series & Parallel Resistors', 'Electric Power'],
      },
      {
        chapterNumber: 5,
        title: 'Quadratic Equations & Trigonometry',
        unit: 'Mathematics',
        subtopics: ['Quadratic Formula', 'Discriminant Nature of Roots', 'Trigonometric Ratios', 'Heights & Distances'],
      },
      {
        chapterNumber: 6,
        title: 'Light — Reflection & Refraction',
        unit: 'Physics',
        subtopics: ['Spherical Mirrors', 'Mirror Formula', 'Snell’s Law of Refraction', 'Lens Power'],
      },
    ],
  },
  {
    id: 'cbse-8-foundation',
    title: 'CBSE Class 8 Science & Maths Foundation',
    titleHi: 'CBSE कक्षा 8 विज्ञान व गणित फाउंडेशन',
    boardOrExam: 'CBSE Board',
    boardCategory: 'CBSE',
    subject: 'Science & Mathematics',
    gradeLevel: 'Class 8',
    badge: 'CBSE 8',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Force, Pressure & Friction',
        unit: 'Physics',
        subtopics: ['Contact & Non-Contact Forces', 'Pressure = Force / Area', 'Atmospheric Pressure', 'Friction Types'],
      },
      {
        chapterNumber: 2,
        title: 'Cell Structure & Microorganisms',
        unit: 'Biology',
        subtopics: ['Plant vs Animal Cell', 'Nucleus & Mitochondria', 'Friendly Bacteria', 'Vaccines & Immunity'],
      },
      {
        chapterNumber: 3,
        title: 'Stars, Solar System & Indian Satellites',
        unit: 'Space Science',
        subtopics: ['Inner & Outer Planets', 'Phases of the Moon', 'Artificial Satellites (ISRO)', 'Comets & Meteors'],
      },
      {
        chapterNumber: 4,
        title: 'Algebraic Expressions & Identities',
        unit: 'Mathematics',
        subtopics: ['Monomials & Polynomials', '(a + b)² Identity', '(a − b)² & a² − b²', 'Factorisation'],
      },
      {
        chapterNumber: 5,
        title: 'Light, Sound & Waves',
        unit: 'Physics',
        subtopics: ['Laws of Reflection', 'Human Eye & Vision', 'Amplitude & Frequency', 'Audible Sound Range'],
      },
    ],
  },
  {
    id: 'state-board-hindi',
    title: 'State Board (Hindi Medium · विज्ञान व गणित)',
    titleHi: 'स्टेट बोर्ड (हिंदी माध्यम · विज्ञान व गणित)',
    boardOrExam: 'State Board (UP / MP / Bihar / RBSE)',
    boardCategory: 'State',
    subject: 'विज्ञान व गणित',
    gradeLevel: 'Class 10',
    badge: 'State Hindi',
    chapters: [
      {
        chapterNumber: 1,
        title: 'रासायनिक अभिक्रियाएँ और समीकरण',
        unit: 'रसायन विज्ञान',
        subtopics: ['संतुलित समीकरण', 'संयोजन व वियोजन', 'ऊष्माक्षेपी व ऊष्माशोषी', 'ऑक्सीकरण व अपचयन'],
      },
      {
        chapterNumber: 2,
        title: 'मानव पाचन तंत्र व श्वसन (Life Processes)',
        unit: 'जीव विज्ञान',
        subtopics: ['पाचन के अंग', 'एंजाइम की भूमिका', 'प्रकाश संश्लेषण', 'रक्त परिसंचरण'],
      },
      {
        chapterNumber: 3,
        title: 'विद्युत धारा, ओम का नियम और परिपथ',
        unit: 'भौतिक विज्ञान',
        subtopics: ['विभवांतर व धारा', 'ओम का नियम (V = IR)', 'श्रेणीक्रम व समांतरक्रम', 'जूल का तापन नियम'],
      },
      {
        chapterNumber: 4,
        title: 'त्रिकोणमिति और पाइथागोरस प्रमेय',
        unit: 'गणित',
        subtopics: ['a² + b² = c²', 'sin, cos, tan अनुपात', 'त्रिकोणमितीय सर्वसमिकाएँ', 'ऊँचाई और दूरी'],
      },
      {
        chapterNumber: 5,
        title: 'भारतीय अंतरिक्ष एवं रक्षा विज्ञान (ISRO व BrahMos)',
        unit: 'आधुनिक विज्ञान',
        subtopics: ['आर्यभट्ट से चंद्रयान-3', 'GSAT व Cartosat उपग्रह', 'ब्रह्मोस सुपरसोनिक मिसाइल', 'DRDO रक्षा तकनीक'],
      },
    ],
  },
  {
    id: 'jee-neet-11-12',
    title: 'Class 11–12 Physics, Chemistry & Calculus',
    titleHi: 'कक्षा 11–12 भौतिकी, रसायन व कैलकुलस (JEE/NEET)',
    boardOrExam: 'CBSE 11–12 / JEE / NEET',
    boardCategory: 'Exams',
    subject: 'Physics, Chemistry & Maths',
    gradeLevel: 'Class 12',
    badge: '11–12 STEM',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Newton’s Laws, Kinematics & Projectile Motion',
        unit: 'Physics',
        subtopics: ['Equations of Motion', 'Free Body Diagrams', 'Circular Motion', 'Supersonic Trajectory'],
      },
      {
        chapterNumber: 2,
        title: 'Gravitation & Orbital Mechanics (Satellites)',
        unit: 'Physics',
        subtopics: ['Kepler’s Laws', 'Escape Velocity', 'Geostationary vs Polar Orbit', 'ISRO Launch Vehicles (LVM3)'],
      },
      {
        chapterNumber: 3,
        title: 'Electrostatics & Current Electricity',
        unit: 'Physics',
        subtopics: ['Coulomb’s Law', 'Gauss’s Law', 'Capacitors', 'Kirchhoff’s Circuit Laws'],
      },
      {
        chapterNumber: 4,
        title: 'Differential & Integral Calculus',
        unit: 'Mathematics',
        subtopics: ['Limits & Continuity', 'Chain & Product Rule', 'Maxima & Minima', 'Definite Integrals'],
      },
      {
        chapterNumber: 5,
        title: 'Chemical Bonding & Organic Mechanisms',
        unit: 'Chemistry',
        subtopics: ['VSEPR & Hybridization', 'Molecular Orbital Theory', 'SN1 vs SN2 Reactions', 'Named Reactions'],
      },
    ],
  },
  {
    id: 'nda-ssc-upsc-gk',
    title: 'NDA / SSC / UPSC GK, Space & Defence Prep',
    titleHi: 'NDA / SSC / UPSC सामान्य ज्ञान, अंतरिक्ष व रक्षा तैयारी',
    boardOrExam: 'Competitive Exams (UPSC / SSC / NDA)',
    boardCategory: 'Exams',
    subject: 'General Knowledge & Defence',
    gradeLevel: 'Undergraduate',
    badge: 'Exam GK',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Indian Space Program (ISRO Missions & Satellites)',
        unit: 'Space Tech',
        subtopics: ['PSLV, GSLV & LVM3', 'Chandrayaan-3 South Pole', 'Aditya-L1 & Gaganyaan', 'NavIC & GSAT Satellites'],
      },
      {
        chapterNumber: 2,
        title: 'Indian Defence & Missile Systems (DRDO & BrahMos)',
        unit: 'Defence Tech',
        subtopics: ['BrahMos Mach 2.8–3.0 Cruise', 'IGMDP (Agni, Prithvi, Akash)', 'Tejas LCA & INS Vikrant', 'S-400 & Air Defence'],
      },
      {
        chapterNumber: 3,
        title: 'Indian Constitution & Polity Essentials',
        unit: 'Polity',
        subtopics: ['Preamble & Fundamental Rights', 'Directive Principles (DPSP)', 'Parliament & President', 'Key Constitutional Amendments'],
      },
      {
        chapterNumber: 4,
        title: 'Indian Geography — Rivers, Himalayas & Monsoons',
        unit: 'Geography',
        subtopics: ['Himalayan & Peninsular Rivers', 'Mountain Passes', 'Indian Monsoon Mechanism', 'National Parks & Biospheres'],
      },
      {
        chapterNumber: 5,
        title: 'Modern Indian History & Freedom Movement',
        unit: 'History',
        subtopics: ['Revolt of 1857', 'Gandhian Era Movements', 'Subhas Chandra Bose & INA', 'Independence & Integration'],
      },
    ],
  },
  // =========================================================================
  // ICSE / CISCE Board Presets
  // =========================================================================
  {
    id: 'icse-10-complete',
    title: 'ICSE Class 10 Science, Maths & Commercial (CISCE)',
    titleHi: 'ICSE कक्षा 10 विज्ञान, गणित व इंग्लिश (CISCE)',
    boardOrExam: 'ICSE Board (CISCE)',
    boardCategory: 'ICSE',
    subject: 'Physics, Chemistry, Biology & Maths',
    gradeLevel: 'Class 10',
    badge: 'ICSE 10',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Force, Work, Energy, Power & Machines',
        unit: 'ICSE Physics',
        subtopics: ['Torque & Moment of Force', 'Work-Energy Theorem', 'Mechanical Advantage & Pulleys', 'Conservation of Energy'],
      },
      {
        chapterNumber: 2,
        title: 'Refraction of Light, Spectrum & Sound',
        unit: 'ICSE Physics',
        subtopics: ['Total Internal Reflection & Prisms', 'Lenses & Ray Diagrams', 'Electromagnetic Spectrum', 'Echo & Resonance'],
      },
      {
        chapterNumber: 3,
        title: 'Periodic Properties, Chemical Bonding & Mole Concept',
        unit: 'ICSE Chemistry',
        subtopics: ['Ionisation & Electronegativity', 'Electrovalent & Covalent Bonds', 'Avogadro Law & Stoichiometry', 'Electrolysis & Metallurgy'],
      },
      {
        chapterNumber: 4,
        title: 'GST, Banking, Quadratic Equations & Trigonometry',
        unit: 'ICSE Mathematics',
        subtopics: ['Goods & Services Tax (GST)', 'Recurring Deposit Accounts', 'Matrices & Section Formula', 'Heights, Distances & Mensuration'],
      },
      {
        chapterNumber: 5,
        title: 'Human Circulatory, Excretory & Nervous Systems',
        unit: 'ICSE Biology',
        subtopics: ['Cardiac Cycle & Blood Groups', 'Nephron & Urine Formation', 'Brain, Reflex Arc & Sense Organs', 'Endocrine Glands & Genetics'],
      },
      {
        chapterNumber: 6,
        title: 'Organic Chemistry & Practical Acid-Base Analysis',
        unit: 'ICSE Chemistry',
        subtopics: ['Alkanes, Alkenes & Alkynes', 'IUPAC Nomenclature', 'Alcohols & Carboxylic Acids', 'Study of HCl, NH3, HNO3 & H2SO4'],
      },
    ],
  },
  {
    id: 'icse-8-foundation',
    title: 'ICSE Class 8 Science & Mathematics Foundation',
    titleHi: 'ICSE कक्षा 8 विज्ञान व गणित फाउंडेशन',
    boardOrExam: 'ICSE Board (CISCE)',
    boardCategory: 'ICSE',
    subject: 'Science & Mathematics',
    gradeLevel: 'Class 8',
    badge: 'ICSE 8',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Matter, Physical Quantities & Measurement',
        unit: 'ICSE Physics',
        subtopics: ['Kinetic Theory of Matter', 'Density & Relative Density', 'Flotation & Archimedes Principle', 'Force & Liquid Pressure'],
      },
      {
        chapterNumber: 2,
        title: 'Atomic Structure & Language of Chemistry',
        unit: 'ICSE Chemistry',
        subtopics: ['Dalton & Bohr Atomic Models', 'Valency & Chemical Formulae', 'Balancing Equations', 'Hydrogen & Carbon Allotropes'],
      },
      {
        chapterNumber: 3,
        title: 'Rational Numbers, Exponents & Algebraic Identities',
        unit: 'ICSE Mathematics',
        subtopics: ['Laws of Exponents', 'Squares, Cubes & Roots', 'Factorisation & Linear Equations', 'Compound Interest & Polygons'],
      },
      {
        chapterNumber: 4,
        title: 'Transport in Plants, Reproduction & Ecosystems',
        unit: 'ICSE Biology',
        subtopics: ['Xylem, Phloem & Transpiration', 'Asexual & Sexual Reproduction', 'Food Chains & Ecological Balance', 'Endocrine System & Adolescence'],
      },
    ],
  },
  // =========================================================================
  // PSEB (Punjab School Education Board) Presets
  // =========================================================================
  {
    id: 'pseb-10-complete',
    title: 'PSEB Class 10 Science, Maths & Social Studies',
    titleHi: 'PSEB पंजाब बोर्ड कक्षा 10 विज्ञान, गणित व सामाजिक विज्ञान',
    boardOrExam: 'PSEB (Punjab Board)',
    boardCategory: 'PSEB',
    subject: 'Science, Maths & SST',
    gradeLevel: 'Class 10',
    badge: 'PSEB 10',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chemical Reactions, Acids-Bases & Metals/Non-Metals',
        unit: 'PSEB Science',
        subtopics: ['Balancing Chemical Equations', 'pH Scale & Everyday Salts', 'Reactivity Series & Metallurgy', 'Carbon & Its Compounds'],
      },
      {
        chapterNumber: 2,
        title: 'Life Processes, Control-Coordination & Heredity',
        unit: 'PSEB Biology',
        subtopics: ['Nutrition, Respiration & Excretion', 'Human Nervous & Hormonal Control', 'Mendel Laws of Inheritance', 'Our Environment & Ecosystems'],
      },
      {
        chapterNumber: 3,
        title: 'Light Reflection/Refraction, Electricity & Magnetism',
        unit: 'PSEB Physics',
        subtopics: ['Mirror & Lens Formulae', 'Human Eye & Defects of Vision', 'Ohm Law & Circuit Numericals', 'Electromagnetic Induction'],
      },
      {
        chapterNumber: 4,
        title: 'Real Numbers, Polynomials, Quadratics & Trigonometry',
        unit: 'PSEB Mathematics',
        subtopics: ['Euclid Division & Pair of Linear Equations', 'Quadratic Equations & AP', 'Similar Triangles & Coordinate Geometry', 'Statistics & Probability'],
      },
      {
        chapterNumber: 5,
        title: 'History of Punjab, Geography & Indian Democracy',
        unit: 'PSEB Social Studies',
        subtopics: ['Guru Nanak Dev Ji & Sikh Gurus', 'Maharaja Ranjit Singh & Freedom Struggle', 'Punjab & Indian Agriculture/Resources', 'Indian Constitution & Economy'],
      },
    ],
  },
  {
    id: 'pseb-8-foundation',
    title: 'PSEB Class 8 Science & Mathematics',
    titleHi: 'PSEB पंजाब बोर्ड कक्षा 8 विज्ञान व गणित',
    boardOrExam: 'PSEB (Punjab Board)',
    boardCategory: 'PSEB',
    subject: 'Science & Mathematics',
    gradeLevel: 'Class 8',
    badge: 'PSEB 8',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Crop Production, Microorganisms & Conservation',
        unit: 'PSEB Science',
        subtopics: ['Kharif & Rabi Crops of Punjab', 'Nitrogen Cycle & Microbes', 'Coal, Petroleum & Combustion', 'Wildlife Conservation'],
      },
      {
        chapterNumber: 2,
        title: 'Force, Pressure, Friction, Sound & Light',
        unit: 'PSEB Physics',
        subtopics: ['Atmospheric Pressure', 'Methods to Reduce Friction', 'Vibrations & Audible Sound', 'Multiple Reflections & Human Eye'],
      },
      {
        chapterNumber: 3,
        title: 'Linear Equations, Mensuration & Algebraic Expressions',
        unit: 'PSEB Mathematics',
        subtopics: ['Rational Numbers & Squares', 'Quadrilaterals & Data Handling', 'Area of Trapezium & Volume of Cylinder', 'Direct & Inverse Proportions'],
      },
    ],
  },
  // =========================================================================
  // HBSE (Haryana Board of School Education / BSEH) Presets
  // =========================================================================
  {
    id: 'hbse-10-complete',
    title: 'HBSE Class 10 Science, Maths & Social Science (BSEH)',
    titleHi: 'HBSE हरियाणा बोर्ड कक्षा 10 विज्ञान, गणित व सामाजिक विज्ञान',
    boardOrExam: 'HBSE (Haryana Board / BSEH)',
    boardCategory: 'HBSE',
    subject: 'Science, Maths & Social Science',
    gradeLevel: 'Class 10',
    badge: 'HBSE 10',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Chemical Equations, Acids-Bases & Carbon Compounds',
        unit: 'HBSE Chemistry',
        subtopics: ['Types of Chemical Reactions', 'Plaster of Paris & Baking Soda', 'Ionic Bonding & Extraction of Metals', 'Homologous Series & Ethanol'],
      },
      {
        chapterNumber: 2,
        title: 'Light Optics, Human Eye, Electricity & Magnetic Fields',
        unit: 'HBSE Physics',
        subtopics: ['Spherical Mirrors & Lenses', 'Dispersion & Scattering of Light', 'Series-Parallel Circuits & Power', 'Fleming Left & Right Hand Rules'],
      },
      {
        chapterNumber: 3,
        title: 'Life Processes, Reproduction & Heredity',
        unit: 'HBSE Biology',
        subtopics: ['Autotrophic & Heterotrophic Nutrition', 'Human Heart & Kidney Function', 'Modes of Reproduction', 'Sex Determination & Food Webs'],
      },
      {
        chapterNumber: 4,
        title: 'Algebra, Arithmetic Progressions, Geometry & Mensuration',
        unit: 'HBSE Mathematics',
        subtopics: ['Polynomials & Linear Equations', 'AP nth Term & Sum Formula', 'Circles, Tangents & Trigonometry', 'Surface Areas, Volumes & Statistics'],
      },
      {
        chapterNumber: 5,
        title: 'History, Indian Geography, Civics & Economics',
        unit: 'HBSE Social Science',
        subtopics: ['Saraswati-Sindhu Civilization & Freedom Movement', 'Resources, Water & Agriculture', 'Federalism & Political Parties', 'Sectors of Indian Economy'],
      },
    ],
  },
  {
    id: 'hbse-8-foundation',
    title: 'HBSE Class 8 Science & Mathematics (BSEH)',
    titleHi: 'HBSE हरियाणा बोर्ड कक्षा 8 विज्ञान व गणित',
    boardOrExam: 'HBSE (Haryana Board / BSEH)',
    boardCategory: 'HBSE',
    subject: 'Science & Mathematics',
    gradeLevel: 'Class 8',
    badge: 'HBSE 8',
    chapters: [
      {
        chapterNumber: 1,
        title: 'Agriculture, Microorganisms & Fossil Fuels',
        unit: 'HBSE Science',
        subtopics: ['Irrigation & Soil Preparation', 'Harmful & Useful Microbes', 'Refining of Petroleum', 'Combustion & Flame Zones'],
      },
      {
        chapterNumber: 2,
        title: 'Force, Friction, Chemical Effects of Current & Light',
        unit: 'HBSE Physics',
        subtopics: ['Electroplating & Conductors', 'Lightning & Earthquakes', 'Laws of Reflection', 'Solar System & Constellations'],
      },
      {
        chapterNumber: 3,
        title: 'Rational Numbers, Comparing Quantities & Factorisation',
        unit: 'HBSE Mathematics',
        subtopics: ['Linear Equations in One Variable', 'Profit, Loss, GST & Compound Interest', 'Algebraic Identities & Mensuration', 'Introduction to Graphs'],
      },
    ],
  },
  // =========================================================================
  // Cambridge IGCSE Presets
  // =========================================================================
  {
    id: 'igcse-stem-complete',
    title: 'Cambridge IGCSE Maths (0580), Physics (0625), Chem (0620) & Bio (0610)',
    titleHi: 'Cambridge IGCSE गणित, भौतिकी, रसायन व जीव विज्ञान',
    boardOrExam: 'Cambridge IGCSE (CAIE)',
    boardCategory: 'IGCSE',
    subject: 'IGCSE Maths & Sciences',
    gradeLevel: 'Class 10',
    badge: 'IGCSE',
    chapters: [
      {
        chapterNumber: 1,
        title: 'IGCSE Mathematics (0580) — Algebra, Functions & Calculus Intro',
        unit: 'Maths 0580',
        subtopics: ['Simultaneous & Quadratic Equations', 'Functions, Inverse & Composite', 'Trigonometry (Sine & Cosine Rules)', 'Vectors, Matrices & Differentiation'],
      },
      {
        chapterNumber: 2,
        title: 'IGCSE Physics (0625) — Motion, Thermal Physics & Waves',
        unit: 'Physics 0625',
        subtopics: ['Speed-Time Graphs & Momentum', 'Specific Heat Capacity & Gas Laws', 'Wave Equation (v = fλ) & Optics', 'Electricity, Magnetism & Radioactivity'],
      },
      {
        chapterNumber: 3,
        title: 'IGCSE Chemistry (0620) — Stoichiometry, Energetics & Organic',
        unit: 'Chemistry 0620',
        subtopics: ['Atomic Structure & Chemical Bonding', 'Moles, Empirical Formula & Titration', 'Rates of Reaction & Reversible Equilibrium', 'Alkanes, Alkenes, Polymers & Esters'],
      },
      {
        chapterNumber: 4,
        title: 'IGCSE Biology (0610) — Cells, Enzymes, Transport & Genetics',
        unit: 'Biology 0610',
        subtopics: ['Diffusion, Osmosis & Active Transport', 'Enzyme Specificity & Photosynthesis', 'Circulatory, Gas Exchange & Immunity', 'DNA, Mitosis, Meiosis & Inheritance'],
      },
      {
        chapterNumber: 5,
        title: 'IGCSE Data Handling, Probability & Space Physics',
        unit: 'Extended Paper',
        subtopics: ['Histograms & Cumulative Frequency', 'Conditional Probability & Tree Diagrams', 'Solar System & Life Cycle of Stars', 'Redshift & Big Bang Cosmology'],
      },
    ],
  },
  // =========================================================================
  // IB (International Baccalaureate — MYP / DP) Preset
  // =========================================================================
  {
    id: 'ib-myp-dp-stem',
    title: 'IB (MYP / DP) Maths AA, Physics, Chemistry & Biology',
    titleHi: 'IB इंटरनेशनल बैकलॉरिएट (MYP / DP) गणित व विज्ञान',
    boardOrExam: 'IB (International Baccalaureate)',
    boardCategory: 'IB',
    subject: 'IB Maths AA & Sciences',
    gradeLevel: 'Class 12',
    badge: 'IB MYP/DP',
    chapters: [
      {
        chapterNumber: 1,
        title: 'IB Mathematics AA — Functions, Trigonometry & Calculus',
        unit: 'IB Maths AA',
        subtopics: ['Logs, Exponentials & Transformations', 'Circular Functions & Identities', 'Differentiation & Kinematics', 'Integration, Areas & Probability Distributions'],
      },
      {
        chapterNumber: 2,
        title: 'IB Physics — Mechanics, Fields, Waves & Quantum Physics',
        unit: 'IB Physics',
        subtopics: ['Kinematics, Forces & Work-Energy', 'Simple Harmonic Motion & Interference', 'Gravitational & Electric Fields', 'Nuclear Physics & Photoelectric Effect'],
      },
      {
        chapterNumber: 3,
        title: 'IB Chemistry — Structure, Bonding, Energetics & Equilibrium',
        unit: 'IB Chemistry',
        subtopics: ['Electron Configuration & Periodic Trends', 'Hess Law, Enthalpy & Entropy', 'Chemical Kinetics & Equilibrium (Kc)', 'Acids-Bases (pH/pKa) & Organic Mechanisms'],
      },
      {
        chapterNumber: 4,
        title: 'IB Biology — Molecular Biology, Genetics & Human Physiology',
        unit: 'IB Biology',
        subtopics: ['Membrane Transport & Cell Division', 'DNA Replication, Transcription & Translation', 'Cellular Respiration & Photosynthesis', 'Neurobiology, Immunity & Ecology'],
      },
    ],
  },
];

export function instantiatePresetSyllabus(
  preset: SyllabusPresetTemplate,
  userId: string
): StudentSyllabus {
  const now = Date.now();
  const syllabusId = `syl_${preset.id}_${now.toString(36)}`;
  const chapters = preset.chapters.map((ch) => ({
    id: `ch_${ch.chapterNumber}_${Math.random().toString(36).slice(2, 6)}`,
    chapterNumber: ch.chapterNumber,
    title: ch.title,
    unit: ch.unit,
    subtopics: ch.subtopics,
    status: 'not_started' as const,
  }));

  return {
    id: syllabusId,
    userId,
    title: preset.title,
    boardOrExam: preset.boardOrExam,
    subject: preset.subject,
    gradeLevel: preset.gradeLevel,
    chapters,
    activeChapterId: chapters[0]?.id,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export interface GkTrackMeta {
  id: GkTrackId;
  title: string;
  titleHi: string;
  subtitle: string;
  accent: 'sky' | 'amber' | 'emerald' | 'rose';
}

export const GK_TRACKS: GkTrackMeta[] = [
  {
    id: 'space_defense',
    title: 'Indian Space & Defence',
    titleHi: 'भारतीय अंतरिक्ष व रक्षा (ISRO · BrahMos)',
    subtitle: 'ISRO Satellites, Chandrayaan-3, Gaganyaan, BrahMos & DRDO',
    accent: 'sky',
  },
  {
    id: 'india_gk',
    title: 'India GK & Heritage',
    titleHi: 'भारत सामान्य ज्ञान व संविधान',
    subtitle: 'Constitution, Rivers, History, Economy & National Symbols',
    accent: 'amber',
  },
  {
    id: 'world_science',
    title: 'World GK & Science',
    titleHi: 'विश्व सामान्य ज्ञान व विज्ञान',
    subtitle: 'Global Space, Nobel Prizes, Everyday Science & Environment',
    accent: 'emerald',
  },
  {
    id: 'daily_rapid_fire',
    title: 'Exam Rapid-Fire Quiz',
    titleHi: 'दैनिक परीक्षा रैपिड-फायर क्विज़',
    subtitle: '5 high-yield UPSC/SSC/NDA/School GK MCQs on Blackboard',
    accent: 'rose',
  },
];

export const GK_TOPIC_CARDS: GkTopicCard[] = [
  {
    id: 'gk-isro-satellites',
    trackId: 'space_defense',
    title: 'ISRO Satellites & Orbits (LEO vs GEO)',
    titleHi: 'ISRO भारतीय उपग्रह और कक्षाएँ (LEO व GEO)',
    subtitle: 'Aryabhata, Cartosat, GSAT, NavIC & Solar Power Arrays',
    subject: 'Indian Space Technology',
    diagramHint: 'space_defense_tech',
    prompt:
      'Teach Indian Satellites (ISRO) — Aryabhata, Cartosat, GSAT, NavIC, and how LEO vs Geostationary orbits work, using the space_defense_tech diagram on the blackboard.',
    promptHi:
      'भारतीय उपग्रह (ISRO) — आर्यभट्ट, कार्टोसैट, GSAT, NavIC और LEO व GEO कक्षाओं को ब्लैकबोर्ड पर space_defense_tech डायग्राम के साथ आसान हिंदी में समझाइए।',
  },
  {
    id: 'gk-brahmos-missile',
    trackId: 'space_defense',
    title: 'BrahMos Supersonic Cruise Missile',
    titleHi: 'ब्रह्मोस सुपरसोनिक क्रूज़ मिसाइल तकनीक',
    subtitle: 'Mach 2.8–3.0 Ramjet Engine, India-Russia JV & Fire-and-Forget',
    subject: 'Indian Defence Technology',
    diagramHint: 'space_defense_tech',
    prompt:
      'Teach BrahMos Supersonic Cruise Missile — why it is named after Brahmaputra & Moskva, its Mach 2.8-3.0 speed, ramjet propulsion, and tri-service deployment on the blackboard with the space_defense_tech diagram.',
    promptHi:
      'ब्रह्मोस सुपरसोनिक मिसाइल (BrahMos) — इसका नाम, मैक 2.8-3.0 गति, रैमजेट इंजन और भारतीय सेना में भूमिका ब्लैकबोर्ड पर डायग्राम सहित हिंदी में समझाइए।',
  },
  {
    id: 'gk-chandrayaan-gaganyaan',
    trackId: 'space_defense',
    title: 'Chandrayaan-3, Aditya-L1 & Gaganyaan',
    titleHi: 'चंद्रयान-3, आदित्य-L1 और गगनयान मिशन',
    subtitle: 'Lunar South Pole landing, Sun L1 point & India’s crewed mission',
    subject: 'ISRO Missions',
    diagramHint: 'space_defense_tech',
    prompt:
      'Explain India’s historic ISRO missions: Chandrayaan-3 Lunar South Pole landing, Aditya-L1 solar observatory, and the upcoming Gaganyaan human spaceflight mission for GK exams.',
    promptHi:
      'ISRO के ऐतिहासिक मिशन — चंद्रयान-3 (दक्षिणी ध्रुव लैंडिंग), आदित्य-L1 और गगनयान मिशन को परीक्षा उपयोगी GK नोट्स के साथ ब्लैकबोर्ड पर समझाइए।',
  },
  {
    id: 'gk-constitution',
    trackId: 'india_gk',
    title: 'Indian Constitution & Fundamental Rights',
    titleHi: 'भारतीय संविधान और मौलिक अधिकार (भाग 3)',
    subtitle: 'Articles 12–35, Preamble, Dr. B.R. Ambedkar & Key Amendments',
    subject: 'Indian Polity GK',
    diagramHint: 'concept_map',
    prompt:
      'Teach the Indian Constitution Preamble and the 6 Fundamental Rights (Articles 12-35) with easy memory tricks for competitive GK exams.',
    promptHi:
      'भारतीय संविधान की प्रस्तावना और 6 मौलिक अधिकारों (अनुच्छेद 12-35) को आसान ट्रिक के साथ ब्लैकबोर्ड पर समझाइए।',
  },
  {
    id: 'gk-rivers-geography',
    trackId: 'india_gk',
    title: 'Major Rivers & Geography of India',
    titleHi: 'भारत की प्रमुख नदियाँ और भूगोल',
    subtitle: 'Ganga, Brahmaputra, Indus, Godavari, Narmada & Himalayan Passes',
    subject: 'Indian Geography GK',
    diagramHint: 'concept_map',
    prompt:
      'Teach the Himalayan vs Peninsular river systems of India (Ganga, Brahmaputra, Godavari, Narmada) with origin points and key GK facts.',
    promptHi:
      'भारत की प्रमुख हिमालयी व प्रायद्वीपीय नदियों (गंगा, ब्रह्मपुत्र, गोदावरी, नर्मदा) के उद्गम व महत्वपूर्ण परीक्षा तथ्य ब्लैकबोर्ड पर समझाइए।',
  },
  {
    id: 'gk-freedom-history',
    trackId: 'india_gk',
    title: 'Indian Freedom Movement Timeline',
    titleHi: 'भारतीय स्वतंत्रता संग्राम की प्रमुख घटनाएँ',
    subtitle: '1857 Revolt, 1920 Non-Cooperation, 1930 Dandi, 1942 Quit India',
    subject: 'Modern Indian History GK',
    diagramHint: 'timeline',
    prompt:
      'Draw a timeline on the blackboard explaining the major milestones of India’s Freedom Movement from 1857 to 1947 with key leaders and years.',
    promptHi:
      '1857 की क्रांति से 1947 आज़ादी तक भारतीय स्वतंत्रता संग्राम की मुख्य घटनाओं को ब्लैकबोर्ड पर टाइमलाइन बनाकर समझाइए।',
  },
  {
    id: 'gk-everyday-science',
    trackId: 'world_science',
    title: 'Everyday Science & Vitamins / Elements',
    titleHi: 'दैनिक विज्ञान — विटामिन, गैसें और खोजकर्ता',
    subtitle: 'High-frequency exam facts on human body, gases, acids & Nobel discoveries',
    subject: 'General Science GK',
    diagramHint: 'periodic_element',
    prompt:
      'Teach high-frequency General Science GK facts: essential vitamins & deficiency diseases, atmospheric gases, and famous scientific inventions.',
    promptHi:
      'परीक्षाओं में बार-बार पूछे जाने वाले सामान्य विज्ञान के तथ्य — विटामिन व रोग, वायुमंडलीय गैसें और प्रमुख आविष्कार ब्लैकबोर्ड पर समझाइए।',
  },
  {
    id: 'gk-world-orgs',
    trackId: 'world_science',
    title: 'World Organizations, Space & Global GK',
    titleHi: 'अंतर्राष्ट्रीय संगठन (UN, BRICS, G20) व विश्व GK',
    subtitle: 'Headquarters, India’s global role, NASA/ISRO & Climate summits',
    subject: 'World General Knowledge',
    diagramHint: 'concept_map',
    prompt:
      'Teach major international organizations (UN, WHO, UNESCO, BRICS, G20, SCO), their headquarters, and India’s global leadership role.',
    promptHi:
      'प्रमुख अंतर्राष्ट्रीय संगठनों (UN, WHO, UNESCO, BRICS, G20) के मुख्यालय और विश्व मंच पर भारत की भूमिका ब्लैकबोर्ड पर समझाइए।',
  },
];
