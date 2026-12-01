import { useState, useEffect, useLayoutEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import UserNavbar, { getUserNavbarMenuItems } from "./UserNavbar";
import UserSidebar from "./UserSidebar";
import useApi from "../hooks/useApi";
import useAuth from "../hooks/useAuth";

const GUARDED_ROLES = ["miller_manager", "warehouse_manager", "retailer", "farmer"];
const GUARD_LOADER_ID = "main-layout-auth-guard";

const MainPageLayout = ({ role = "warehouse_encoder" }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarMinimized, setSidebarMinimized] = useState(false);
  const [userRole] = useState(role);
  const location = useLocation();
  const navigate = useNavigate();
  const { request } = useApi();
  const { user: authUser, token: authToken } = useAuth();

  const isGuardedRole = GUARDED_ROLES.includes(role);
  const activeToken = authToken || getStoredSession().token;

  const [isCheckingGuard, setIsCheckingGuard] = useState(() => {
    if (!isGuardedRole) return false;
    if (!activeToken || !isTokenValid(activeToken)) return true;
    const cached = getVerifiedProfileStatus(activeToken);
    if (!cached) return true;
    if (role === "farmer" && cached.role !== "farmer") return true;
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
    if (!isGuardedRole) {
      setIsCheckingGuard(false);
      return undefined;
    }

    const token = authToken || getStoredSession().token;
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
      if (role === "farmer" && cached.role !== "farmer") {
        setIsCheckingGuard(false);
        navigate("/login", { replace: true });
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

        const activeRole = String(res?.user?.role || "")
          .trim()
          .toLowerCase();
        const mustChange = Boolean(
          res?.must_change_password ?? res?.user?.must_change_password
        );
        const incomplete = Boolean(
          res?.profile_incomplete ?? res?.user?.profile_incomplete
        );

        setVerifiedProfileStatus(token, {
          role: activeRole,
          mustChangePassword: mustChange,
          profileIncomplete: incomplete,
        });

        if (role === "farmer" && activeRole !== "farmer") {
          navigate("/login", { replace: true });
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
  }, [isGuardedRole, navigate, request, role, authToken]);

  const handleToggleSidebar = () => {
    const isMobile = window.innerWidth < 768;
    if (isMobile) {
      setSidebarOpen((prev) => !prev);
    } else {
      setSidebarMinimized((prev) => !prev);
    }
  };

  const user = {
    name: authUser
      ? `${authUser.first_name || ""} ${authUser.last_name || ""}`.trim() ||
        authUser.username ||
        "User"
      : "User",
    email: authUser?.email || "",
    avatarUrl: "",
  };

  // While initial session verification is running, do not mount protected Outlet content;
  // the single shared GlobalLoadingScreen handles the branded loading overlay.
  if (isCheckingGuard) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-[3px] border-gray-200 border-t-[#08511f]" />
          <p className="text-sm font-semibold text-gray-600">Verifying account access...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <UserSidebar
        role={userRole}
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
          role={userRole}
          onToggleSidebar={handleToggleSidebar}
          menuItems={getUserNavbarMenuItems(navigate)}
        />

        {/* Scrollable Content Area - each page renders inside here */}
        <div className="flex-1 overflow-y-auto">
          <div className="app-content min-w-0 px-4 py-6 md:px-8 md:py-8 space-y-6 w-full">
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
