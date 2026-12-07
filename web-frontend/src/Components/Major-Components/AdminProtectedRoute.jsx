import { useEffect, useState } from "react";
import {
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import useApi from "../hooks/useApi";
import {
  isTokenValid,
  parseJwt,
  clearAuthSession,
  isEmployeeAccount,
  hasRequiredEmployeeFields,
  getStoredSession,
  getAuthBroadcastChannel,
  isAdminSessionVerified,
  setAdminSessionVerified,
} from "../hooks/useAuth";
import { resolvePostLoginDashboard } from "../../Login/UserLogin";

/**
 * Resolves the appropriate destination dashboard for an authenticated user.
 */
export const getAuthenticatedDashboardDestination = (user, payload = null) => {
  if (!user && !payload) return "/login";

  const effectiveRole = String(
    user?.role || payload?.role || ""
  ).trim().toLowerCase();

  if (effectiveRole === "admin") {
    return "/admin/dashboard";
  }

  // Employee required profile check
  if (
    isEmployeeAccount(user, payload) &&
    !hasRequiredEmployeeFields(user)
  ) {
    return "/complete-profile";
  }

  // Mandatory password change or incomplete profile check
  if (user?.must_change_password || user?.profile_incomplete) {
    return "/complete-profile";
  }

  const combined = { ...(payload || {}), ...(user || {}) };
  return resolvePostLoginDashboard(combined) || "/login";
};

// ============================================================
// PUBLIC AUTH ROUTE GUARD
// Protects: LandingPage, /login, /admin-login, /register, /forgot-password, etc.
// Ensures:
// 1. Authenticated users are never allowed on public auth routes.
// 2. Automatic recognition and redirect when opening new tabs in the same profile.
// 3. Browser Back button returns them to their dashboard boundary, never login.
// 4. Synchronous evaluation prevents login page flashes.
// ============================================================

export const PublicAuthRoute = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const { token, user } = getStoredSession();
  const payload = parseJwt(token);

  const isAuthenticated =
    Boolean(token) &&
    Boolean(user) &&
    isTokenValid(token);

  useEffect(() => {
    const handleSessionChange = () => {
      const { token: curToken, user: curUser } = getStoredSession();
      if (curToken && curUser && isTokenValid(curToken)) {
        const curPayload = parseJwt(curToken);
        const destination = getAuthenticatedDashboardDestination(curUser, curPayload);
        navigate(destination, { replace: true });
      }
    };

    const handleBroadcast = (event) => {
      if (!event || !event.data) return;
      if (event.data.type === "LOGIN") {
        handleSessionChange();
      }
    };

    const channel = getAuthBroadcastChannel();
    if (channel) {
      channel.addEventListener("message", handleBroadcast);
    }

    // Handles browser bfcache restoration and back/forward navigation
    window.addEventListener("pageshow", handleSessionChange);
    window.addEventListener("popstate", handleSessionChange);
    window.addEventListener("storage", handleSessionChange);
    window.addEventListener("grainrise_login", handleSessionChange);

    return () => {
      if (channel) {
        channel.removeEventListener("message", handleBroadcast);
      }
      window.removeEventListener("pageshow", handleSessionChange);
      window.removeEventListener("popstate", handleSessionChange);
      window.removeEventListener("storage", handleSessionChange);
      window.removeEventListener("grainrise_login", handleSessionChange);
    };
  }, [navigate]);

  if (isAuthenticated) {
    const destination = getAuthenticatedDashboardDestination(user, payload);
    return <Navigate to={destination} replace />;
  }

  return <Outlet />;
};

// ============================================================
// USER & EMPLOYEE PROTECTED ROUTE
// Protects: Miller, Warehouse, Retailer, Farmer, and Employees
// ============================================================

export const ProtectedRoute = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const token = localStorage.getItem("grainrise_token");
  const user = localStorage.getItem("grainrise_user");
  const payload = parseJwt(token);

  const isValidUser =
    Boolean(token) &&
    Boolean(user) &&
    isTokenValid(token) &&
    payload?.role !== "admin";

  const [sessionActive, setSessionActive] = useState(() => isValidUser);

  useEffect(() => {
    const checkSession = () => {
      const curToken = localStorage.getItem("grainrise_token");
      const curUser = localStorage.getItem("grainrise_user");
      const curPayload = parseJwt(curToken);
      if (
        !curToken ||
        !curUser ||
        !isTokenValid(curToken) ||
        curPayload?.role === "admin"
      ) {
        clearAuthSession();
        setSessionActive(false);
        window.location.replace("/login");
      }
    };

    const handleUnauthorized = () => {
      clearAuthSession();
      setSessionActive(false);
      navigate("/login", { replace: true });
    };

    const handleBroadcast = (event) => {
      if (!event || !event.data) return;
      if (event.data.type === "LOGOUT") {
        handleUnauthorized();
      } else if (event.data.type === "LOGIN") {
        const { user: newUser } = event.data;
        if (newUser && String(newUser.id || newUser.user_id) !== String(payload?.id || payload?.user_id)) {
          // Account switched in another tab - redirect to new role dashboard
          const destination = getAuthenticatedDashboardDestination(newUser, parseJwt(event.data.token));
          navigate(destination || "/login", { replace: true });
        }
      }
    };

    const channel = getAuthBroadcastChannel();
    if (channel) {
      channel.addEventListener("message", handleBroadcast);
    }

    // Strict bfcache and navigation boundary protection
    window.addEventListener("pageshow", checkSession);
    window.addEventListener("popstate", checkSession);
    window.addEventListener("storage", checkSession);
    window.addEventListener("grainrise_unauthorized", handleUnauthorized);
    window.addEventListener("grainrise_logout", handleUnauthorized);

    // If an employee with complete required fields navigates to Complete Profile directly,
    // redirect them to their assigned role dashboard.
    if (isValidUser && location.pathname === "/complete-profile") {
      let parsedUser = null;
      try {
        parsedUser = user ? JSON.parse(user) : null;
      } catch {}

      const curPayload = parseJwt(token);
      if (
        isEmployeeAccount(parsedUser, curPayload) &&
        hasRequiredEmployeeFields(parsedUser)
      ) {
        const destination = getAuthenticatedDashboardDestination(parsedUser, curPayload);
        navigate(destination || "/login", { replace: true });
      }
    }

    return () => {
      if (channel) {
        channel.removeEventListener("message", handleBroadcast);
      }
      window.removeEventListener("pageshow", checkSession);
      window.removeEventListener("popstate", checkSession);
      window.removeEventListener("storage", checkSession);
      window.removeEventListener("grainrise_unauthorized", handleUnauthorized);
      window.removeEventListener("grainrise_logout", handleUnauthorized);
    };
  }, [navigate, location.pathname, isValidUser, token, user, payload]);

  if (!isValidUser || !sessionActive) {
    if (token && user && isTokenValid(token) && payload?.role === "admin" && payload?.auth_source === "django_admin") {
      return <Navigate to="/admin/dashboard" replace />;
    }
    clearAuthSession();
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: location.pathname,
        }}
      />
    );
  }

  return <Outlet />;
};

// ============================================================
// ADMIN PROTECTED ROUTE
// Protects: Admin account modules
// ============================================================

export const AdminProtectedRoute = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { request } = useApi();

  const token = localStorage.getItem("grainrise_token");
  const user = localStorage.getItem("grainrise_user");
  const payload = parseJwt(token);

  const isValidAdmin =
    Boolean(token) &&
    Boolean(user) &&
    isTokenValid(token) &&
    payload?.role === "admin" &&
    payload?.auth_source === "django_admin";

  const [sessionActive, setSessionActive] = useState(() => isValidAdmin);

  useEffect(() => {
    let isMounted = true;

    const checkAdminSession = () => {
      const curToken = localStorage.getItem("grainrise_token");
      const curUser = localStorage.getItem("grainrise_user");
      const curPayload = parseJwt(curToken);
      if (
        !curToken ||
        !curUser ||
        !isTokenValid(curToken) ||
        curPayload?.role !== "admin" ||
        curPayload?.auth_source !== "django_admin"
      ) {
        clearAuthSession();
        setSessionActive(false);
        window.location.replace("/admin-login");
      }
    };

    const handleUnauthorized = () => {
      clearAuthSession();
      setSessionActive(false);
      navigate("/admin-login", { replace: true });
    };

    const handleBroadcast = (event) => {
      if (!event || !event.data) return;
      if (event.data.type === "LOGOUT") {
        handleUnauthorized();
      }
    };

    const channel = getAuthBroadcastChannel();
    if (channel) {
      channel.addEventListener("message", handleBroadcast);
    }

    window.addEventListener("pageshow", checkAdminSession);
    window.addEventListener("popstate", checkAdminSession);
    window.addEventListener("storage", checkAdminSession);
    window.addEventListener("grainrise_unauthorized", handleUnauthorized);
    window.addEventListener("grainrise_logout", handleUnauthorized);

    // Backend JWT Validation for Admin (once per valid JWT session in memory)
    const validateAdminWithBackend = async () => {
      if (isAdminSessionVerified(token)) {
        return;
      }
      try {
        await request("/admin/dashboard/", {
          method: "GET",
          throwOnError: true,
        });
        if (isMounted) {
          setAdminSessionVerified(token);
        }
      } catch (err) {
        if (!isMounted) return;
        if (err?.status === 401 || err?.status === 403) {
          clearAuthSession();
          setSessionActive(false);
          navigate("/admin-login", { replace: true });
        }
      }
    };

    if (isValidAdmin) {
      validateAdminWithBackend();
    }

    return () => {
      isMounted = false;
      if (channel) {
        channel.removeEventListener("message", handleBroadcast);
      }
      window.removeEventListener("pageshow", checkAdminSession);
      window.removeEventListener("popstate", checkAdminSession);
      window.removeEventListener("storage", checkAdminSession);
      window.removeEventListener("grainrise_unauthorized", handleUnauthorized);
      window.removeEventListener("grainrise_logout", handleUnauthorized);
    };
  }, [navigate, request, isValidAdmin]);

  if (!isValidAdmin || !sessionActive) {
    if (token && user && isTokenValid(token) && payload?.role !== "admin") {
      let parsedUser = null;
      try {
        parsedUser = JSON.parse(user);
      } catch {
        parsedUser = null;
      }
      const ownDest = getAuthenticatedDashboardDestination(parsedUser, payload);
      return <Navigate to={ownDest || "/login"} replace />;
    }
    clearAuthSession();
    return (
      <Navigate
        to="/admin-login"
        replace
        state={{
          from: location.pathname,
        }}
      />
    );
  }

  return <Outlet />;
};

export default AdminProtectedRoute;
