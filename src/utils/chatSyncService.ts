import { doc, getDoc, setDoc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { ChatSession } from '../components/AiAdvisorDrawer';

const USER_CHATS_PREFIX = 'gradeslate_chats_user_';

function sanitizeForFirestore<T>(data: T): T {
  return JSON.parse(JSON.stringify(data));
}

export function getUserCacheChats(userId: string): ChatSession[] | null {
  try {
    const raw = localStorage.getItem(USER_CHATS_PREFIX + userId);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function saveUserChatSessions(
  userId: string,
  sessions: ChatSession[]
): Promise<void> {
  if (!userId) return;

  // Keep payload compact (up to 30 most recent sessions)
  const trimmed = sessions.slice(0, 30);

  try {
    localStorage.setItem(USER_CHATS_PREFIX + userId, JSON.stringify(trimmed));
  } catch {
    // ignore
  }

  if (!db) return;

  try {
    const userDocRef = doc(db, 'users', userId);
    const sanitized = sanitizeForFirestore(trimmed);
    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      await setDoc(
        userDocRef,
        {
          chatSessions: sanitized,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } else {
      await setDoc(userDocRef, {
        classes: [],
        chatSessions: sanitized,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }
  } catch (err) {
    console.warn('Failed to sync chat sessions to Firestore:', err);
  }
}

export function subscribeToUserChatSessions(
  userId: string,
  onSessionsReceived: (sessions: ChatSession[]) => void
): Unsubscribe {
  const cached = getUserCacheChats(userId);
  if (cached && cached.length > 0) {
    onSessionsReceived(cached);
  }

  if (!db || !userId) {
    return () => {};
  }

  const userDocRef = doc(db, 'users', userId);
  return onSnapshot(
    userDocRef,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      if (Array.isArray(data?.chatSessions) && data.chatSessions.length > 0) {
        const cloudSessions = data.chatSessions as ChatSession[];
        try {
          localStorage.setItem(USER_CHATS_PREFIX + userId, JSON.stringify(cloudSessions));
        } catch {
          // ignore
        }
        onSessionsReceived(cloudSessions);
      }
    },
    (error) => {
      console.warn('Firestore chat sessions subscription error:', error);
    }
  );
}
