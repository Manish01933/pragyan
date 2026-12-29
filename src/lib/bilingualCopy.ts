import type { GradeLevel, TeachingLanguage } from '../types/classroom';

export interface OpeningBoardCopy {
  heading: string;
  introLine: string;
  formulaLine: string;
  bullet1: string;
  bullet2: string;
  diagramTitle: string;
  diagramNote: string;
}

export function getOpeningGreeting(language: TeachingLanguage, studentName?: string): string {
  const cleanName = studentName && studentName.trim() && studentName.trim().toLowerCase() !== 'student'
    ? studentName.trim()
    : '';
  const greetPrefix = cleanName ? `Hello ${cleanName}!` : 'Hello students!';
  if (language === 'Hindi') {
    return `${greetPrefix} Welcome to Guru Gyan AI, your personal AI Guru. Learn with me! मैं English, Hindi, Punjabi किसी भी भाषा में आपके साथ बात कर सकती हूँ। मुझसे बात करने के लिए नीचे दिए गए कैमरा ऑप्शन पर क्लिक करो! अगर आप अपना होमवर्क करना चाहते हैं, तो नीचे Upload में जाकर होमवर्क अपलोड कर दो या फिर मुझे कैमरा स्क्रीन पर दिखा दो!`;
  }
  if (language === 'Punjabi') {
    return `${greetPrefix} ਜੀ ਆਇਆਂ ਨੂੰ Guru Gyan AI ਵਿੱਚ! ਮੈਂ ਤੁਹਾਡੀ AI ਗੁਰੂ ਹਾਂ। ਮੈਂ English, Hindi ਅਤੇ Punjabi ਕਿਸੇ ਵੀ ਭਾਸ਼ਾ ਵਿੱਚ ਤੁਹਾਡੇ ਨਾਲ ਗੱਲ ਕਰ ਸਕਦੀ ਹਾਂ। ਗੱਲ ਕਰਨ ਲਈ ਹੇਠਾਂ Camera ਬਟਨ ਦਬਾਓ! ਜੇ ਤੁਸੀਂ ਆਪਣਾ ਹੋਮਵਰਕ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ, ਤਾਂ ਹੇਠਾਂ Upload ਵਿੱਚ ਜਾ ਕੇ ਹੋਮਵਰਕ ਅਪਲੋਡ ਕਰ ਦਿਓ ਜਾਂ ਫਿਰ ਮੈਨੂੰ ਕੈਮਰਾ ਸਕ੍ਰੀਨ ਉੱਤੇ ਦਿਖਾ ਦਿਓ!`;
  }
  if (language === 'Hinglish') {
    return `${greetPrefix} Welcome to Guru Gyan AI, your personal AI Guru. Learn with me! Main English, Hindi, Punjabi kisi bhi bhasha mein aapke saath baat kar sakti hoon. Mujhse baat karne ke liye neeche diye gaye Camera option par click karo! Agar aap apna homework karna chahte hain, to neeche Upload mein jaakar homework upload kar do ya fir mujhe camera screen par dikha do!`;
  }
  return `${greetPrefix} Welcome to Guru Gyan AI, your personal AI Guru. Learn with me! मैं English, Hindi, Punjabi किसी भी भाषा में आपके साथ बात कर सकती हूँ। मुझसे बात करने के लिए नीचे दिए गए Camera ऑप्शन पर क्लिक करो! अगर आप अपना होमवर्क करना चाहते हैं, तो नीचे Upload में जाकर होमवर्क अपलोड कर दो या फिर मुझे कैमरा स्क्रीन पर दिखा दो!`;
}

export function getAskSubjectPrompt(language: TeachingLanguage): string {
  if (language === 'Hindi') {
    return 'आज हम किस विषय से शुरुआत करें? आप हिंदी, अंग्रेज़ी या किसी भी भाषा में पूछ सकते हैं।';
  }
  if (language === 'Punjabi') {
    return 'ਅੱਜ ਅਸੀਂ ਕਿਹੜੇ ਵਿਸ਼ੇ ਨਾਲ ਸ਼ੁਰੂਆਤ ਕਰੀਏ? ਤੁਸੀਂ ਪੰਜਾਬੀ, ਹਿੰਦੀ ਜਾਂ ਅੰਗਰੇਜ਼ੀ ਵਿੱਚ ਪੁੱਛ ਸਕਦੇ ਹੋ।';
  }
  if (language === 'Hinglish') {
    return 'Aaj hum kaunsa subject padhein? Aap Hindi, English ya kisi bhi language mein pooch sakte hain.';
  }
  return 'What would you like to learn today? आज आप क्या पढ़ना चाहेंगे?';
}

export function getOpeningBoardCopy(language: TeachingLanguage): OpeningBoardCopy {
  if (language === 'Hindi') {
    return {
      heading: 'GURUGYAN AI · स्मार्ट बनो, सीखते रहो!',
      introLine: 'नमस्ते! मैं प्रोफेसर नोवा हूँ — Welcome! I am Professor Nova.',
      formulaLine: 'बात करने के लिए नीचे कैमरा (Camera) ऑप्शन पर क्लिक करें!',
      bullet1: '• नीचे Camera / आमने-सामने बटन दबाएँ — बढ़िया बातचीत के लिए',
      bullet2: '• हिंदी, English या किसी भी भाषा में पूछें या होमवर्क भेजें',
      diagramTitle: '',
      diagramNote: 'GURUGYAN AI · Smart Bano, Seekhte Raho!',
    };
  }
  if (language === 'Punjabi') {
    return {
      heading: 'GURUGYAN AI · ਸਮਾਰਟ ਬਣੋ, ਸਿੱਖਦੇ ਰਹੋ!',
      introLine: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਪ੍ਰੋਫੈਸਰ ਨੋਵਾ ਹਾਂ — Welcome! I am Professor Nova.',
      formulaLine: 'ਗੱਲ ਕਰਨ ਲਈ ਹੇਠਾਂ ਕੈਮਰਾ (Camera) ਆਪਸ਼ਨ ਦਬਾਓ!',
      bullet1: '• ਲਾਈਵ ਗੱਲਬਾਤ ਲਈ ਹੇਠਾਂ Camera ਬਟਨ ਦਬਾਓ',
      bullet2: '• ਪੰਜਾਬੀ, ਹਿੰਦੀ ਜਾਂ English ਵਿੱਚ ਪੁੱਛੋ ਜਾਂ ਹੋਮਵਰਕ ਭੇਜੋ',
      diagramTitle: '',
      diagramNote: 'GURUGYAN AI · Smart Bano, Seekhte Raho!',
    };
  }
  return {
    heading: 'GURUGYAN AI · SMART BANO, SEEKHTE RAHO!',
    introLine: 'Hello! I am Professor Nova · नमस्ते! मैं प्रोफेसर नोवा हूँ।',
    formulaLine: 'Click the Camera option below to talk · नीचे कैमरा ऑप्शन दबाएँ!',
    bullet1: '• Tap the Camera / Face-to-Face button below for live conversation',
    bullet2: '• Ask in English, हिंदी, ਪੰਜਾਬੀ, or any language · Send homework anytime',
    diagramTitle: '',
    diagramNote: 'GURUGYAN AI · Smart Bano, Seekhte Raho!',
  };
}

export function getStarterSuggestions(language: TeachingLanguage): string[] {
  if (language === 'Hindi') {
    return [
      'मानव पाचन तंत्र को चित्र सहित समझाएँ',
      'भारतीय स्वतंत्रता संग्राम की टाइमलाइन बताएँ',
      'रासायनिक समीकरण संतुलित करना सिखाएँ',
    ];
  }
  if (language === 'Punjabi') {
    return [
      'ਮਨੁੱਖੀ ਪਾਚਨ ਪ੍ਰਣਾਲੀ ਚਿੱਤਰ ਨਾਲ ਸਮਝਾਓ',
      'ਭਾਰਤ ਦੀ ਆਜ਼ਾਦੀ ਦੀ ਲੜਾਈ ਦੀ ਟਾਈਮਲਾਈਨ ਦੱਸੋ',
      'ਨਿਊਟਨ ਦੇ ਗਤੀ ਦੇ ਨਿਯਮ ਆਸਾਨ ਉਦਾਹਰਨਾਂ ਨਾਲ ਸਮਝਾਓ',
    ];
  }
  if (language === 'Hinglish') {
    return [
      'Human digestive system diagram ke saath samjhao',
      'Indian Freedom Struggle timeline batao',
      'Newton ke laws of motion easy examples se samjhao',
    ];
  }
  return [
    'Teach me the Human Digestive System',
    'Show a timeline of the Indian Freedom Struggle',
    'Explain how electric circuits work',
  ];
}

export function getBilingualPlaceholder(
  language: TeachingLanguage,
  gradeLevel: GradeLevel
): string {
  if (language === 'Hindi') {
    return `किसी भी भाषा में सवाल या होमवर्क पूछें (${gradeLevel})...`;
  }
  if (language === 'Punjabi') {
    return `ਕਿਸੇ ਵੀ ਭਾਸ਼ਾ ਵਿੱਚ ਸਵਾਲ ਜਾਂ ਹੋਮਵਰਕ ਪੁੱਛੋ (${gradeLevel})...`;
  }
  if (language === 'Hinglish') {
    return `Kisi bhi language mein sawaal ya homework poochein (${gradeLevel})...`;
  }
  return `Ask anything in any language or paste homework (${gradeLevel})...`;
}

export interface BilingualLabels {
  teacherName: string;
  speak: string;
  stop: string;
  wait: string;
  autoTalk: string;
  autoTalkActive: string;
  faceToFace: string;
  endFaceToFace: string;
  endLive: string;
  connectingLive: string;
  cameraOn: string;
  cameraOff: string;
  ask: string;
  homework: string;
  lessons: string;
  raiseHand: string;
  handRaised: string;
  mathLesson: string;
  changeSubject: string;
  continueLesson: string;
  repeatExplanation: string;
  conversation: string;
  replayWelcome: string;
  hearWelcome: string;
  listenAgain: string;
  replayShort: string;
  showControls: string;
  hideControls: string;
  listeningPrompt: string;
  processingAudio: string;
  tapForVoice: string;
  readyStatus: string;
  welcomingStatus: string;
  liveListeningStatus: string;
  liveSpeakingStatus: string;
  boardZoomTitle: string;
  boardZoomSub: string;
}

export function getBilingualLabels(language: TeachingLanguage): BilingualLabels {
  if (language === 'Punjabi') {
    return {
      teacherName: 'ਪ੍ਰੋਫੈਸਰ ਨੋਵਾ',
      speak: 'ਬੋਲੋ',
      stop: 'ਰੁਕੋ',
      wait: 'ਰੁਕੋ...',
      autoTalk: 'ਆਟੋ ਗੱਲਬਾਤ',
      autoTalkActive: 'ਗੱਲਬਾਤ ਚਾਲੂ',
      faceToFace: 'ਆਹਮੋ-ਸਾਹਮਣੇ',
      endFaceToFace: 'ਕਾਲ ਬੰਦ',
      endLive: 'ਕਾਲ ਬੰਦ',
      connectingLive: 'ਜੁੜ ਰਹੇ ਹਾਂ...',
      cameraOn: 'ਕੈਮਰਾ',
      cameraOff: 'ਕੈਮਰਾ ਬੰਦ',
      ask: 'ਭੇਜੋ',
      homework: 'ਹੋਮਵਰਕ',
      lessons: 'ਪਾਠ',
      raiseHand: 'ਹੱਥ ਖੜਾ ਕਰੋ',
      handRaised: 'ਹੱਥ ਖੜਾ ਹੈ',
      mathLesson: 'ਵਿਸ਼ਾ ਚੁਣੋ',
      changeSubject: 'ਵਿਸ਼ਾ ਬਦਲੋ',
      continueLesson: 'ਪਾਠ ਅੱਗੇ ਵਧਾਓ',
      repeatExplanation: 'ਫਿਰ ਸਮਝਾਓ',
      conversation: 'ਗੱਲਬਾਤ',
      replayWelcome: 'ਸੁਆਗਤ ਸੁਣੋ',
      hearWelcome: 'ਸੁਆਗਤ ਸੁਣੋ',
      listenAgain: 'ਫਿਰ ਸੁਣੋ',
      replayShort: 'ਫਿਰ ਸੁਣੋ',
      showControls: 'ਕੰਟਰੋਲ ਦਿਖਾਓ',
      hideControls: 'ਕੰਟਰੋਲ ਲੁਕਾਓ',
      listeningPrompt: 'ਮੈਂ ਸੁਣ ਰਹੀ ਹਾਂ... ਆਪਣਾ ਸਵਾਲ ਬੋਲੋ',
      processingAudio: 'ਤੁਹਾਡੀ ਆਵਾਜ਼ ਸਮਝ ਰਹੀ ਹਾਂ...',
      tapForVoice: 'ਪ੍ਰੋਫੈਸਰ ਨੋਵਾ ਦੀ ਆਵਾਜ਼ ਸੁਣਨ ਲਈ ਟੈਪ ਕਰੋ',
      readyStatus: 'ਸਿੱਖਣ ਲਈ ਤਿਆਰ',
      welcomingStatus: 'ਸੁਆਗਤ ਕਰ ਰਹੇ ਹਨ',
      liveListeningStatus: 'ਆਹਮੋ-ਸਾਹਮਣੇ · ਸੁਣ ਰਹੀ ਹਾਂ',
      liveSpeakingStatus: 'ਆਹਮੋ-ਸਾਹਮਣੇ · ਬੋਲ ਰਹੀ ਹਾਂ',
      boardZoomTitle: 'ਸਾਫ਼ HD ਬਲੈਕਬੋਰਡ',
      boardZoomSub: 'ਪੜ੍ਹਨ ਲਈ ਵੱਡਾ ਦ੍ਰਿਸ਼',
    };
  }
  if (language === 'Hindi') {
    return {
      teacherName: 'प्रोफेसर नोवा',
      speak: 'बोलें',
      stop: 'रुकें',
      wait: 'रुकें...',
      autoTalk: 'ऑटो बातचीत',
      autoTalkActive: 'बातचीत चालू',
      faceToFace: 'आमने-सामने',
      endFaceToFace: 'कॉल बंद',
      endLive: 'कॉल बंद',
      connectingLive: 'जुड़ रहे हैं...',
      cameraOn: 'नोटबुक कैमरा',
      cameraOff: 'कैमरा बंद',
      ask: 'भेजें',
      homework: 'होमवर्क',
      lessons: 'पाठ',
      raiseHand: 'हाथ उठाएँ',
      handRaised: 'हाथ उठा है',
      mathLesson: 'विषय चुनें',
      changeSubject: 'विषय बदलें',
      continueLesson: 'पाठ आगे बढ़ाएँ',
      repeatExplanation: 'फिर समझाएँ',
      conversation: 'संवाद',
      replayWelcome: 'स्वागत सुनें',
      hearWelcome: 'स्वागत सुनें',
      listenAgain: 'फिर सुनें',
      replayShort: 'फिर सुनें',
      showControls: 'कंट्रोल दिखाएँ',
      hideControls: 'कंट्रोल छिपाएँ',
      listeningPrompt: 'मैं सुन रही हूँ... किसी भी भाषा में बोलें',
      processingAudio: 'आपकी आवाज़ समझ रही हूँ...',
      tapForVoice: 'प्रोफेसर नोवा की आवाज़ सुनने के लिए यहाँ टैप करें',
      readyStatus: 'सीखने के लिए तैयार',
      welcomingStatus: 'स्वागत कर रही हैं',
      liveListeningStatus: 'आमने-सामने · आपकी बात सुन रही हैं',
      liveSpeakingStatus: 'आमने-सामने · प्रोफेसर नोवा बोल रही हैं',
      boardZoomTitle: 'क्लियर HD ब्लैकबोर्ड',
      boardZoomSub: 'पढ़ने के लिए बड़ा दृश्य',
    };
  }
  if (language === 'Hinglish') {
    return {
      teacherName: 'Professor Nova',
      speak: 'Bolein',
      stop: 'Rokein',
      wait: 'Wait...',
      autoTalk: 'Auto Talk',
      autoTalkActive: 'Auto Talk On',
      faceToFace: 'Face-to-Face',
      endFaceToFace: 'End Live',
      endLive: 'End Live',
      connectingLive: 'Connecting...',
      cameraOn: 'Notebook Cam',
      cameraOff: 'Cam Off',
      ask: 'Send',
      homework: 'Homework',
      lessons: 'Lessons',
      raiseHand: 'Raise Hand',
      handRaised: 'Hand Raised',
      mathLesson: 'Pick Subject',
      changeSubject: 'Subject Badlein',
      continueLesson: 'Continue Lesson',
      repeatExplanation: 'Phir Samjhao',
      conversation: 'Dialogue',
      replayWelcome: 'Replay Welcome',
      hearWelcome: 'Hear Welcome',
      listenAgain: 'Listen Again',
      replayShort: 'Replay',
      showControls: 'Show Controls',
      hideControls: 'Hide Controls',
      listeningPrompt: 'Main sun rahi hoon... kisi bhi language mein bolein',
      processingAudio: 'Aapki aawaaz samajh rahi hoon...',
      tapForVoice: 'Professor Nova ki aawaaz sunne ke liye tap karein',
      readyStatus: 'Ready to teach',
      welcomingStatus: 'Welcoming',
      liveListeningStatus: 'Face-to-Face · Listening to you',
      liveSpeakingStatus: 'Face-to-Face · Professor Nova speaking',
      boardZoomTitle: 'HD Clear Blackboard',
      boardZoomSub: 'Fullscreen reading view',
    };
  }
  return {
    teacherName: 'Professor Nova',
    speak: 'Speak',
    stop: 'Stop',
    wait: 'Wait...',
    autoTalk: 'Auto Talk',
    autoTalkActive: 'Auto Talk On',
    faceToFace: 'Face-to-Face',
    endFaceToFace: 'End Live',
    endLive: 'End Live',
    connectingLive: 'Connecting...',
    cameraOn: 'Camera',
    cameraOff: 'Cam Off',
    ask: 'Ask',
    homework: 'Homework',
    lessons: 'Lessons',
    raiseHand: 'Raise Hand',
    handRaised: 'Hand Raised',
    mathLesson: 'Choose Subject',
    changeSubject: 'Change Subject',
    continueLesson: 'Continue Lesson',
    repeatExplanation: 'Repeat',
    conversation: 'Dialogue',
    replayWelcome: 'Replay Welcome',
    hearWelcome: 'Hear Welcome',
    listenAgain: 'Listen Again',
    replayShort: 'Replay',
    showControls: 'Show Controls',
    hideControls: 'Hide Controls',
    listeningPrompt: 'Listening... speak your question clearly',
    processingAudio: 'Understanding your voice...',
    tapForVoice: 'Tap to enable Professor Nova voice',
    readyStatus: 'Ready to teach',
    welcomingStatus: 'Welcoming',
    liveListeningStatus: 'Face-to-Face · Listening',
    liveSpeakingStatus: 'Face-to-Face · Speaking',
    boardZoomTitle: 'HD Clear Blackboard',
    boardZoomSub: 'Fullscreen crisp chalkboard view',
  };
}
