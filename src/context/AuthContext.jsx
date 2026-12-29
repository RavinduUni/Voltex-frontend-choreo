import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useThunderID } from '@thunderid/react';
import { userApi } from '../api/endpoints';
import { errorMessage, onUnauthorized, setTokenGetter } from '../api/client';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const toast = useToast();
  const { isLoading, isSignedIn, signIn, signOut, getAccessToken } = useThunderID();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('checking'); // checking | authed | guest
  const [error, setError] = useState('');

  // When Choreo says "signed in", load our own user record from the backend
  useEffect(() => {
    if (isLoading) return undefined;
    if (!isSignedIn) {
      setTokenGetter(null);
      setUser(null);
      setStatus('guest');
      return undefined;
    }
    let active = true;
    setStatus('checking');
    setError('');
    setTokenGetter(getAccessToken);
    userApi.me()
      .then((me) => {
        if (!active) return;
        setUser(me);
        setStatus('authed');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.status === 401
          ? 'You signed in, but the store could not accept your account.'
          : errorMessage(err, 'Signed in, but your account details could not be loaded.'));
        setStatus('guest');
      });
    return () => { active = false; };
  }, [isLoading, isSignedIn, getAccessToken]);

  // The backend rejected the token while the user was shopping
  useEffect(() => onUnauthorized(() => {
    if (status !== 'authed') return;
    setTokenGetter(null);
    setUser(null);
    setStatus('guest');
    toast.info('Your session ended', { body: 'Sign in again to keep shopping.' });
  }), [status, toast]);

  const login = useCallback(() => signIn(), [signIn]);
  const logout = useCallback(() => signOut(), [signOut]);

  const refreshUser = useCallback(async () => {
    if (!user?.id) return null;
    const fresh = await userApi.get(user.id);
    setUser(fresh);
    return fresh;
  }, [user?.id]);

  const updateProfile = useCallback(async (patch) => {
    const { email, password, id, role, createdAt, updatedAt, ...safe } = patch;
    await userApi.update(user.id, safe);
    return refreshUser();
  }, [user?.id, refreshUser]);

  const value = useMemo(() => ({
    user, status, error, isAdmin: user?.role === 'ADMIN',
    login, logout, refreshUser, updateProfile,
  }), [user, status, error, login, logout, refreshUser, updateProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);