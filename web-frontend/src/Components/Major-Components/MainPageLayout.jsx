import { useState, useEffect, useLayoutEffect } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import UserNavbar, { getUserNavbarMenuItems } from "./UserNavbar";
import UserSidebar from "./UserSidebar";
import useApi from "../hooks/useApi";
import useAuth, {
  clearAuthSession,
  getOrRunProfileVerification,
  getStoredSession,
  getVerifiedProfileStatus,
  isTokenValid,
  parseJwt,
  resolveEffectiveRole,
  setVerifiedProfileStatus,
} from "../hooks/useAuth";
import {
  acquireGlobalLoader,
  releaseGlobalLoader,
} from "../Minor-Components/GlobalLoadingScreen";
import { getAuthenticatedDashboardDestination } from "./AdminProtectedRoute";

const GUARDED_ROLES = ["miller_manager", "warehouse_manager", "retailer", "farmer"];
const GUARD_LOADER_ID = "main-layout-auth-guard";

const MainPageLayout = ({ role = "warehouse_encoder" }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarMinimized, setSidebarMinimized] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { request } = useApi();
  const { user: authUser, token: authToken } = useAuth();

  const storedSession = getStoredSession();
  const activeToken = authToken || storedSession.token;
  const activeUser = authUser || storedSession.user;
  const activePayload = parseJwt(activeToken);
  const effectiveUserRole = resolveEffectiveRole(activeUser, activePayload);

  // Support dynamic "auto" role (e.g., /account-profile) while strictly enforcing
  // explicit layout roles for all 19 role-scoped sections in App.jsx.
  const requiredRole = role === "auto" ? effectiveUserRole || "retailer" : role;
  const isRoleAuthorized =
    role === "auto" ||
    (Boolean(effectiveUserRole) && effectiveUserRole === requiredRole);

  const isGuardedRole = isRoleAuthorized && GUARDED_ROLES.includes(requiredRole);

  const [isCheckingGuard, setIsCheckingGuard] = useState(() => {
    if (!isRoleAuthorized) return false;
    if (!isGuardedRole) return false;
    if (!activeToken || !isTokenValid(activeToken)) return true;
    const cached = getVerifiedProfileStatus(activeToken);
    if (!cached) return true;
    if (cached.role && cached.role !== requiredRole) return true;
    if (cached.mustChangePassword || cached.profileIncomplete) return true;
    return false;
  });

  // Coordinate blocking guard state synchronously before paint with the single shared GlobalLoadingScreen
  useLayoutEffect(() => {
    if (isCheckingGuard) {
      acquireGlobalLoader(GUARD_LOADER_ID);
    } else {
      releaseGlobalLoader(GUARD_LOADER_ID);
    }
    return () => {
      releaseGlobalLoader(GUARD_LOADER_ID);
    };
  }, [isCheckingGuard]);

  useEffect(() => {
    if (!isRoleAuthorized || !isGuardedRole) {
      setIsCheckingGuard(false);
      return undefined;
    }

    const token = authToken || getStoredSession().token;
    const latestUser = authUser || getStoredSession().user;
    const latestPayload = parseJwt(token);
    if (!token || !isTokenValid(token)) {
      clearAuthSession();
      setIsCheckingGuard(false);
      navigate("/login", { replace: true });
      return undefined;
    }

    // Reuse verified in-memory session state for the current active JWT
    // during ordinary navigation without repeating full-screen verification.
    const cached = getVerifiedProfileStatus(token);
    if (cached) {
      if (cached.role && cached.role !== requiredRole) {
        setIsCheckingGuard(false);
        const fallback = getAuthenticatedDashboardDestination(
          { ...(latestUser || {}), role: cached.role },
          latestPayload
        );
        navigate(fallback || "/login", { replace: true });
        return undefined;
      }
      if (cached.mustChangePassword || cached.profileIncomplete) {
        setIsCheckingGuard(false);
        navigate("/complete-profile", { replace: true });
        return undefined;
      }
      setIsCheckingGuard(false);
      return undefined;
    }

    let isMounted = true;
    setIsCheckingGuard(true);

    const verifyProfileStatus = async () => {
      try {
        const res = await getOrRunProfileVerification(token, () =>
          request("/auth/profile-status", {
            method: "GET",
            throwOnError: true,
          })
        );

        if (!isMounted) return;

        const backendUser = res?.user || {};
        const activeRole =
          resolveEffectiveRole(backendUser, latestPayload) ||
          String(backendUser.role || "")
            .trim()
            .toLowerCase();
        const mustChange = Boolean(
          res?.must_change_password ?? backendUser?.must_change_password
        );
        const incomplete = Boolean(
          res?.profile_incomplete ?? backendUser?.profile_incomplete
        );

        setVerifiedProfileStatus(token, {
          role: activeRole,
          mustChangePassword: mustChange,
          profileIncomplete: incomplete,
        });

        if (activeRole && activeRole !== requiredRole) {
          const fallback = getAuthenticatedDashboardDestination(
            { ...(latestUser || {}), ...backendUser },
            latestPayload
          );
          navigate(fallback || "/login", { replace: true });
          return;
        }

        if (mustChange || incomplete) {
          navigate("/complete-profile", { replace: true });
          return;
        }
      } catch (err) {
        console.error("MainPageLayout first-login guard check error:", err);
        if (err?.status === 401) {
          clearAuthSession();
          navigate("/login", { replace: true });
          return;
        }
      } finally {
        if (isMounted) {
          setIsCheckingGuard(false);
        }
      }
    };

    verifyProfileStatus();

    return () => {
      isMounted = false;
    };
  }, [isRoleAuthorized, isGuardedRole, navigate, request, requiredRole, authToken]);

  // Strictly block cross-role URL access (e.g., Farmer or Warehouse Encoder visiting /warehouse-manager/dashboard)
  if (!isRoleAuthorized) {
    if (!activeToken || !isTokenValid(activeToken)) {
      clearAuthSession();
      return <Navigate to={requiredRole === "admin" ? "/admin-login" : "/login"} replace />;
    }
    const ownDestination = getAuthenticatedDashboardDestination(activeUser, activePayload);
    return <Navigate to={ownDestination || "/login"} replace />;
  }

  const handleToggleSidebar = () => {
    const isMobile = window.innerWidth < 768;
    if (isMobile) {
      setSidebarOpen((prev) => !prev);
    } else {
      setSidebarMinimized((prev) => !prev);
    }
  };

  const user = {
    name: activeUser
      ? `${activeUser.first_name || ""} ${activeUser.last_name || ""}`.trim() ||
        activeUser.username ||
        "User"
      : "User",
    email: activeUser?.email || "",
    avatarUrl: "",
  };

  // While initial session verification is running, do not mount protected Outlet content;
  // the single shared GlobalLoadingScreen handles Kerbie's branded loading overlay.
  if (isCheckingGuard) {
    return <div className="min-h-screen bg-gray-50" aria-busy="true" />;
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <UserSidebar
        role={requiredRole}
        isMinimized={sidebarMinimized}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Overlay for mobile */}
      <div
        className={`fixed inset-0 z-[70] md:hidden bg-black/20 backdrop-blur-sm transition-opacity duration-300 ease-in-out ${
          sidebarOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Navbar */}
        <UserNavbar
          user={user}
          role={requiredRole}
          onToggleSidebar={handleToggleSidebar}
          menuItems={getUserNavbarMenuItems(navigate, undefined, requiredRole)}
        />

        {/* Scrollable Content Area - each page renders inside here */}
        <div className="flex-1 overflow-y-auto">
          <div className="app-content min-w-0 px-4 pt-4 pb-6 md:px-8 md:pt-6 md:pb-8 space-y-6 w-full">
            <div key={location.pathname} className="animate-page-fade">
              <Outlet />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default MainPageLayout;
