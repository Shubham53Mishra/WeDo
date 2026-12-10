import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { firebaseAuth } from '@/lib/firebase';
import { ensureProfile, subscribeProfile } from '@/services/users';
import type { UserProfile } from '@/types';

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  initializing: boolean;
}

const AuthContext = createContext<AuthState>({ user: null, profile: null, initializing: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), (u) => {
      setUser(u);
      if (!u) setProfile(null);
      setInitializing(false);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    ensureProfile(user).catch((e) => console.warn('ensureProfile failed', e));
    return subscribeProfile(user.uid, setProfile, (e) => console.warn('profile listener', e));
  }, [user]);

  return <AuthContext.Provider value={{ user, profile, initializing }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** For screens inside the signed-in area. */
export function useUser() {
  const { user, profile } = useContext(AuthContext);
  if (!user) throw new Error('useUser must be used while signed in');
  return { user, uid: user.uid, profile };
}
