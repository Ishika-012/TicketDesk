import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { API_URL, api } from "../services/api";
import AuthContext from "./AuthState";
let sessionRestorePromise;

const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user")) || null;
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      const refreshToken = localStorage.getItem("refreshToken");
      if (!refreshToken) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        if (active) setUser(null);
        setReady(true);
        return;
      }

      try {
        if (!sessionRestorePromise) {
          sessionRestorePromise = axios
            .post(`${API_URL}/api/auth/refresh`, { refreshToken })
            .finally(() => {
              sessionRestorePromise = undefined;
            });
        }
        const { data } = await sessionRestorePromise;
        localStorage.setItem("token", data.accessToken);
        localStorage.setItem("refreshToken", data.refreshToken);
      } catch {
        localStorage.removeItem("token");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
        if (active) setUser(null);
      } finally {
        if (active) setReady(true);
      }
    };

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const clearExpiredSession = () => setUser(null);
    window.addEventListener("auth:expired", clearExpiredSession);
    return () => window.removeEventListener("auth:expired", clearExpiredSession);
  }, []);

  const value = useMemo(
    () => ({
      user,
      ready,
      isAuthenticated: Boolean(user && localStorage.getItem("refreshToken")),
      setSession: ({ accessToken, refreshToken, user: nextUser }) => {
        localStorage.setItem("token", accessToken);
        localStorage.setItem("refreshToken", refreshToken);
        localStorage.setItem("user", JSON.stringify(nextUser));
        setUser(nextUser);
      },
      async logout() {
        if (localStorage.getItem("refreshToken")) await api.post("/api/auth/logout");
        localStorage.removeItem("token");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
        setUser(null);
      },
    }),
    [user, ready],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
