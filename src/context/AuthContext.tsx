import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  type User,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';

export interface SavedAccount {
  uid: string;
  displayName: string | null;
  email: string;
  photoURL: string | null;
  lastUsedAt: number;
}

const SAVED_ACCOUNTS_KEY = 'gradebook_saved_accounts_v1';

function loadSavedAccounts(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function persistSavedAccounts(accounts: SavedAccount[]): void {
  try {
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore
  }
}

interface AuthContextType {
  user: User | null;
  savedAccounts: SavedAccount[];
  loading: boolean;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  switchAccount: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => loadSavedAccounts());
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const configured = isFirebaseConfigured();

  useEffect(() => {
    if (!configured || !auth) {
      setUser(null);
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.email) {
        setSavedAccounts((prev) => {
          const entry: SavedAccount = {
            uid: currentUser.uid,
            displayName: currentUser.displayName,
            email: currentUser.email!,
            photoURL: currentUser.photoURL,
            lastUsedAt: Date.now(),
          };
          const others = prev.filter(
            (a) => a.uid !== currentUser.uid && a.email.toLowerCase() !== currentUser.email!.toLowerCase()
          );
          const next = [entry, ...others];
          persistSavedAccounts(next);
          return next;
        });
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [configured]);

  const handleSignInError = (error: any) => {
    console.error('Google Sign-in failed:', error);
    if (error?.code === 'auth/popup-closed-by-user') {
      return;
    }
    if (error?.code === 'auth/unauthorized-domain') {
      setAuthError(
        'Unauthorized domain: Please add this domain (e.g. localhost or your Vercel URL) to Firebase Console -> Authentication -> Settings -> Authorized Domains.'
      );
    } else {
      setAuthError(error?.message || 'Failed to sign in with Google. Please try again.');
    }
  };

  const signInWithGoogle = async () => {
    if (!configured || !auth) {
      setAuthError('Firebase is not yet configured. Please add your Firebase configuration.');
      return;
    }

    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      handleSignInError(error);
    }
  };

  const switchAccount = async (email: string) => {
    if (!configured || !auth) {
      setAuthError('Firebase is not yet configured.');
      return;
    }

    setAuthError(null);
    try {
      const hintProvider = new GoogleAuthProvider();
      hintProvider.setCustomParameters({
        login_hint: email,
      });
      await signInWithPopup(auth, hintProvider);
    } catch (error: any) {
      handleSignInError(error);
    }
  };

  const logout = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      setUser(null);
      setSavedAccounts([]);
      persistSavedAccounts([]);
    } catch (error: any) {
      console.error('Logout error:', error);
    }
  };

  const clearAuthError = () => setAuthError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        savedAccounts,
        loading,
        isConfigured: configured,
        signInWithGoogle,
        switchAccount,
        logout,
        authError,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
