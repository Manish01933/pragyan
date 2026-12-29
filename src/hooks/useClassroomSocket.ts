import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  GradeLevel,
  SharedClassroomState,
  TeachingAction,
  TeachingLanguage,
} from '../types/classroom';

export type SocketConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

interface UseClassroomSocketOptions {
  roomId: string;
  roomTitle?: string;
  clientId: string;
  uid: string;
  displayName: string;
  gradeLevel: GradeLevel;
  language: TeachingLanguage;
  onRemoteActions: (payload: {
    originClientId: string | null;
    topic: string;
    language: TeachingLanguage;
    actions: TeachingAction[];
  }) => void;
  onTeacherAcknowledge: (payload: {
    studentClientId: string;
    studentName: string;
    speech: string;
    language: TeachingLanguage;
  }) => void;
}

export function useClassroomSocket(options: UseClassroomSocketOptions) {
  const [status, setStatus] = useState<SocketConnectionStatus>('connecting');
  const [roomState, setRoomState] = useState<SharedClassroomState | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number>(0);
  const retryCountRef = useRef<number>(0);
  const optsRef = useRef(options);

  useEffect(() => {
    optsRef.current = options;
  }, [options]);

  const sendEvent = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Connect & auto-reconnect on roomId change
  useEffect(() => {
    let closedByCleanup = false;

    const connect = () => {
      if (closedByCleanup) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        retryCountRef.current = 0;
        setStatus('connected');
        const cur = optsRef.current;
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId: cur.roomId,
            roomTitle: cur.roomTitle,
            clientId: cur.clientId,
            uid: cur.uid,
            displayName: cur.displayName,
            gradeLevel: cur.gradeLevel,
            language: cur.language,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (msg.type === 'room:state' && msg.state) {
            setRoomState(msg.state as SharedClassroomState);
          } else if (msg.type === 'teacher:actions' && Array.isArray(msg.actions)) {
            optsRef.current.onRemoteActions({
              originClientId: (msg.originClientId as string | null) ?? null,
              topic: String(msg.topic || 'Interactive Session'),
              language: (msg.language as TeachingLanguage) || 'English',
              actions: msg.actions as TeachingAction[],
            });
          } else if (msg.type === 'teacher:acknowledge') {
            optsRef.current.onTeacherAcknowledge({
              studentClientId: String(msg.studentClientId || ''),
              studentName: String(msg.studentName || 'Student'),
              speech: String(msg.speech || ''),
              language: (msg.language as TeachingLanguage) || 'English',
            });
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (closedByCleanup) return;
        setStatus('reconnecting');
        const delay = Math.min(8000, 1000 * Math.pow(1.6, retryCountRef.current));
        retryCountRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    setStatus('connecting');
    connect();

    return () => {
      closedByCleanup = true;
      window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [options.roomId]);

  // Sync student profile changes without reconnecting
  useEffect(() => {
    sendEvent({
      type: 'room:update_profile',
      displayName: options.displayName,
      gradeLevel: options.gradeLevel,
      language: options.language,
    });
  }, [options.displayName, options.gradeLevel, options.language, sendEvent]);

  const toggleHand = useCallback(
    (raised?: boolean) => {
      sendEvent({ type: 'hand:toggle', raised });
    },
    [sendEvent]
  );

  const callNextStudent = useCallback(() => {
    sendEvent({ type: 'turn:call_next' });
  }, [sendEvent]);

  const releaseFloor = useCallback(() => {
    sendEvent({ type: 'turn:release' });
  }, [sendEvent]);

  const submitQuizVote = useCallback(
    (choiceIndex: number) => {
      sendEvent({ type: 'quiz:vote', choiceIndex });
    },
    [sendEvent]
  );

  const revealQuiz = useCallback(() => {
    sendEvent({ type: 'quiz:reveal' });
  }, [sendEvent]);

  const broadcastLessonActions = useCallback(
    (topic: string, language: TeachingLanguage, actions: TeachingAction[]) => {
      sendEvent({ type: 'lesson:broadcast', topic, language, actions });
    },
    [sendEvent]
  );

  return {
    status,
    roomState,
    toggleHand,
    callNextStudent,
    releaseFloor,
    submitQuizVote,
    revealQuiz,
    broadcastLessonActions,
  };
}
