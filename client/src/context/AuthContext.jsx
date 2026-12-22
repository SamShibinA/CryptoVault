import React, { createContext, useCallback, useEffect, useState } from 'react';
import authService from '../services/authService.js';
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../services/api.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    const existingToken = getStoredToken();
    if (!existingToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    try {
      const data = await authService.getCurrentUser();
      setUser(data.user);
      setToken(existingToken);
    } catch {
      clearStoredToken();
      setUser(null);
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const persistSession = (newToken, newUser, rememberMe = true) => {
    setStoredToken(newToken, rememberMe);
    setToken(newToken);
    setUser(newUser);
  };

  const login = async ({ email, password, rememberMe }) => {
    const data = await authService.login({ email, password, rememberMe });
    persistSession(data.token, data.user, rememberMe);
    return data;
  };

  const register = async ({ fullName, email, password, confirmPassword, termsAccepted }) => {
    const data = await authService.register({
      fullName,
      email,
      password,
      confirmPassword,
      termsAccepted,
    });
    persistSession(data.token, data.user, true);
    return data;
  };

  const loginWithGoogle = async (credential) => {
    const data = await authService.googleLogin(credential);
    persistSession(data.token, data.user, true);
    return data;
  };

  const logout = () => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        loginWithGoogle,
        logout,
        refreshUser: loadUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

