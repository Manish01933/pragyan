# ROBOCLASS AI — Phase 1 & Phase 2 Architecture Report

## 1. Features Successfully Implemented
- **Living 3D Robotic AI Teacher (Professor Nova)** (`src/three/robotTeacher.ts`):
  - Stylized pearlescent white & brushed metallic silver humanoid robot with luminous blue Pixar-inspired eyes, animated eyebrows/blinking, sculpted lathe torso, articulated arms, **5 individual articulated fingers per hand**, virtual whiteboard marker, and full **hip/knee/ankle kinematics**.
- **8-State Smooth Animation Controller** (`src/three/robotAnimationController.ts`):
  - `IDLE` (seated breathing & blinking on classroom chair), `WELCOME` (camera gaze, smile, open-hand wave), `LISTENING` (attentive forward lean & curious head tilt), `THINKING` (hand near chin, contemplative sway), `SPEAKING` (expressive two-hand gestures + audio-driven mouth animation), `EXPLAINING` (stands up smoothly from chair, walks to the whiteboard, points with extended index finger, glances between board and student), `WRITING` (stands near whiteboard holding virtual marker and performs synchronized handwriting strokes), and `CELEBRATING` (joyful curved eyes & uplifting cheer).
- **Automatic Classroom Opening Welcome** (`src/App.tsx`):
  - Opens directly into the 3D classroom with Professor Nova seated on the chair, waving and delivering the full opening introduction via the voice system (with clean one-tap unlock if browser autoplay policies pause initial un-gestured audio).
- **Modular Voice System** (`src/lib/voiceProviders.ts`, `src/lib/voiceEngine.ts`, `src/hooks/useVoiceRecorder.ts`):
  - Server-side `gemini-3.8-flash-lite-tts` primary teacher voice + automatic Browser `SpeechSynthesis` fallback.
  - Server-side `gemini-3.5-transcribe` student microphone transcription + live Browser `SpeechRecognition` interim preview and fallback.
  - Supports Stop Speaking, Listen Again replay, live recognized question display, and typed fallback.
- **Preserved Phase 1 Systems**:
  - Full Classroom, Whiteboard, Teacher camera presets, Lessons (including step-by-step Pythagorean Theorem visual proof, Quadratic Equations, and Calculus), Room (WebSocket multiplayer, Raise Hand queue, Group Quizzes), History, and Firebase Auth + Firestore persistence.
- **Performance & Mobile Ergonomics**:
  - Lazy-loaded 3D scene (`React.lazy` + `Suspense`), Android portrait camera framing adaptation, `ResizeObserver` + `orientationchange` viewport sync, `visibilitychange` render pause, full-screen classroom mode, and graceful WebGL fallback.

## 2. Features That Are Approximate / Simulated
- **Mouth Lip-Sync**: Driven by real-time Web Audio `AnalyserNode` RMS amplitude (approximate mouth aperture), NOT true phoneme-level viseme alignment. The `VisemeFrame` interface (`isPhonemeSynced: false`) is intentionally structured for future phoneme-timestamp integration.
- **Walking Locomotion**: Uses smooth damped horizontal glide + sinusoidal hip/knee stride kinematics rather than inverse-kinematics foot-locking across uneven terrain.

## 3. Actual 3D Model Source
- **100% Procedural Three.js Geometry & PBR Materials** (`src/three/robotTeacher.ts`, `src/three/classroomEnvironment.ts`, `src/three/whiteboardCanvas.ts`). No external `.glb`/`.gltf` file or fake placeholder is used; this eliminates external asset 404s and minimizes download size on Android while keeping the scene ready for a custom rigged GLB swap.

## 4. Voice Provider & Limitations
- Primary TTS: Server-side `@google/genai` `gemini-3.8-flash-lite-tts` (`POST /api/teacher/speak`).
- Fallback TTS: Browser `window.speechSynthesis`.
- Primary STT: Server-side `@google/genai` `gemini-3.5-transcribe` (`POST /api/teacher/transcribe`).
- Fallback/Preview STT: Browser `SpeechRecognition` / `webkitSpeechRecognition`.
- Limitation: Browser autoplay policies block un-gestured audio on initial page load in many browsers; the UI surfaces a clear **Hear Welcome** button when blocked.

## 5. Remaining Phase 2 / Phase 3 Tasks
- Replace procedural robot chassis with a custom-commissioned rigged Pixar-style `.glb` skeleton with blendshape visemes (ARKit / Oculus 15-viseme set).
- Connect audio-to-viseme phoneme alignment on the server for true lip-sync.
- Add peer-to-peer moderated student audio channels and Redis-backed horizontal WebSocket scaling.
