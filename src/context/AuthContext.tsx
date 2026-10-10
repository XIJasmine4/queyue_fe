import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { tokenStorage } from "@/services/apiClient";
import { userService } from "@/services/userService";
import type { LoginForm, UserDTO, RegisterForm, UserInfo, SignCount } from "@/types";

type AuthContextValue = {
  user: UserDTO | null;
  /** 当前登录用户的扩展资料缓存，跨路由复用 */
  userInfo: UserInfo | null;
  /** 当前登录用户的签到统计缓存，跨路由复用 */
  signCount: SignCount | null;
  loading: boolean;
  login: (form: LoginForm) => Promise<void>;
  register: (form: RegisterForm) => Promise<void>;
  sendCode: (phone: string, scene?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshUserInfo: (force?: boolean) => Promise<UserInfo | null>;
  refreshSignCount: (force?: boolean) => Promise<SignCount | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [signCount, setSignCount] = useState<SignCount | null>(null);
  const userInfoCache = useRef<UserInfo | null>(null);
  const signCountCache = useRef<SignCount | null>(null);
  const userInfoRequest = useRef<Promise<UserInfo | null> | null>(null);
  const signCountRequest = useRef<Promise<SignCount | null> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const probe = async () => {
      if (!tokenStorage.accessToken()) {
        setLoading(false);
        return;
      }
      try {
        const me = await userService.me(true);
        if (!cancelled) {
          setUser(me);
          setUserInfo(null);
          setSignCount(null);
          userInfoCache.current = null;
          signCountCache.current = null;
        }
      } catch {
        tokenStorage.clear();
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void probe();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await userService.me();
    setUser(me);
  }, []);

  const userId = user?.id;

  const refreshUserInfo = useCallback(async (force = false) => {
    if (!userId) return null;
    if (!force && userInfoCache.current?.id === userId) return userInfoCache.current;
    if (userInfoRequest.current) return userInfoRequest.current;
    const request = userService.info(userId)
      .then(data => {
        userInfoCache.current = data;
        setUserInfo(data);
        return data;
      })
      .catch(() => {
        userInfoCache.current = null;
        setUserInfo(null);
        return null;
      })
      .finally(() => {
        userInfoRequest.current = null;
      });
    userInfoRequest.current = request;
    return request;
  }, [userId]);

  const refreshSignCount = useCallback(async (force = false) => {
    if (!userId) return null;
    if (!force && signCountCache.current) return signCountCache.current;
    if (signCountRequest.current) return signCountRequest.current;
    const request = userService.signCount()
      .then(data => {
        signCountCache.current = data;
        setSignCount(data);
        return data;
      })
      .catch(() => {
        signCountCache.current = null;
        setSignCount(null);
        return null;
      })
      .finally(() => {
        signCountRequest.current = null;
      });
    signCountRequest.current = request;
    return request;
  }, [userId]);

  const login = useCallback(
    async (form: LoginForm) => {
      const pair = await userService.login(form);
      tokenStorage.save(pair);
      const me = await userService.me();
      setUser(me);
      setUserInfo(null);
      setSignCount(null);
      userInfoCache.current = null;
      signCountCache.current = null;
    },
    []
  );

  const register = useCallback(
    async (form: RegisterForm) => {
      const pair = await userService.register(form);
      tokenStorage.save(pair);
      const me = await userService.me();
      setUser(me);
      setUserInfo(null);
      setSignCount(null);
      userInfoCache.current = null;
      signCountCache.current = null;
    },
    []
  );

  const sendCode = useCallback(async (phone: string, scene?: string) => {
    await userService.sendCode(phone, scene);
  }, []);

  const logout = useCallback(async () => {
    try {
      const refreshToken = tokenStorage.refreshToken();
      if (refreshToken) {
        await userService.logout(refreshToken);
      }
    } catch {
    } finally {
      tokenStorage.clear();
      setUser(null);
      setUserInfo(null);
      setSignCount(null);
      userInfoCache.current = null;
      signCountCache.current = null;
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, userInfo, signCount, login, register, sendCode, logout, refreshUser, refreshUserInfo, refreshSignCount }),
    [user, loading, userInfo, signCount, login, register, sendCode, logout, refreshUser, refreshUserInfo, refreshSignCount]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth 必须在 AuthProvider 内使用");
  }
  return ctx;
}
