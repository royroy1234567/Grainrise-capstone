import { useEffect, useState } from "react";


const TOKEN_KEY = "grainrise_token";
const USER_KEY = "grainrise_user";

// ============================================================
// IN-MEMORY SESSION VERIFICATION CACHE (NO PERSISTENT STORAGE)
// Keyed strictly by active JWT token string with a bounded TTL.
// Cleared immediately on logout, unauthorized, or token change.
// ============================================================

const VERIFIED_SESSION_TTL_MS = 5 * 60 * 1000; // 5 minutes
const verifiedProfileStatusByToken = new Map();
const inFlightProfileVerifications = new Map();
const verifiedAdminSessionsByToken = new Map();

export const clearVerifiedSessionCache = () => {
  verifiedProfileStatusByToken.clear();
  inFlightProfileVerifications.clear();
  verifiedAdminSessionsByToken.clear();
};

export const getVerifiedProfileStatus = (token) => {
  if (!token || !isTokenValid(token)) {
    return null;
  }
  const entry = verifiedProfileStatusByToken.get(token);
  if (!entry) return null;
  if (Date.now() - entry.verifiedAt > VERIFIED_SESSION_TTL_MS) {
    verifiedProfileStatusByToken.delete(token);
    return null;
  }
  return entry;
};

export const setVerifiedProfileStatus = (token, statusData) => {
  if (!token || !isTokenValid(token) || !statusData) return;
  verifiedProfileStatusByToken.set(token, {
    role: String(statusData.role || "").trim().toLowerCase(),
    mustChangePassword: Boolean(statusData.mustChangePassword),
    profileIncomplete: Boolean(statusData.profileIncomplete),
    verifiedAt: Date.now(),
  });
};

export const getOrRunProfileVerification = (token, verifierFn) => {
  if (!token) return verifierFn();
  const existing = inFlightProfileVerifications.get(token);
  if (existing) return existing;

  const promise = Promise.resolve()
    .then(() => verifierFn())
    .finally(() => {
      inFlightProfileVerifications.delete(token);
    });

  inFlightProfileVerifications.set(token, promise);
  return promise;
};

export const isAdminSessionVerified = (token) => {
  if (!token || !isTokenValid(token)) return false;
  const verifiedAt = verifiedAdminSessionsByToken.get(token);
  if (!verifiedAt) return false;
  if (Date.now() - verifiedAt > VERIFIED_SESSION_TTL_MS) {
    verifiedAdminSessionsByToken.delete(token);
    return false;
  }
  return true;
};

export const setAdminSessionVerified = (token) => {
  if (!token || !isTokenValid(token)) return;
  verifiedAdminSessionsByToken.set(token, Date.now());
};

// ============================================================
// TOKEN VALIDATION & SESSION UTILITIES
// ============================================================

export const parseJwt = (token) => {
  if (!token || typeof token !== "string") {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    );
    const binaryString = atob(padded);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const text = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

export const isTokenValid = (token) => {
  const payload = parseJwt(token);
  if (!payload || !payload.exp || typeof payload.exp !== "number") {
    return false;
  }
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    return false;
  }
  return true;
};

export const clearAuthSession = () => {
  clearVerifiedSessionCache();
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem("access_token");
    sessionStorage.clear();
  } catch (error) {
    console.error("Failed to clear auth session:", error);
  }
};

export const AUTH_CHANNEL_NAME = "grainrise_auth_channel";

let authBroadcastChannel = null;
export const getAuthBroadcastChannel = () => {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) {
    return null;
  }
  if (!authBroadcastChannel) {
    try {
      authBroadcastChannel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    } catch (e) {
      console.warn("BroadcastChannel not supported or failed to initialize:", e);
      return null;
    }
  }
  return authBroadcastChannel;
};

export const broadcastAuthMessage = (message) => {
  try {
    const channel = getAuthBroadcastChannel();
    if (channel) {
      channel.postMessage(message);
    }
  } catch (e) {
    console.warn("Failed to broadcast auth message:", e);
  }
};

export const getStoredSession = () => {
  try {
    const storedToken =
      localStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem("access_token") ||
      "";
    const storedUser = localStorage.getItem(USER_KEY) || "";

    if (storedToken && isTokenValid(storedToken)) {
      let parsedUser = null;
      if (storedUser) {
        try {
          parsedUser = JSON.parse(storedUser);
        } catch {
          parsedUser = null;
        }
      }
      if (!parsedUser) {
        parsedUser = parseJwt(storedToken);
      }
      return { token: storedToken, user: parsedUser };
    }
  } catch (err) {
    console.error("Failed to read stored session:", err);
  }
  return { token: null, user: null };
};

export const isEmployeeAccount = (user, payload = null) => {
  if (!user && !payload) return false;
  const accountType = String(
    user?.account_type || payload?.account_type || ""
  ).trim().toLowerCase();
  const role = String(
    user?.role || payload?.role || ""
  ).trim().toLowerCase();
  const position = String(
    user?.position || payload?.position || ""
  ).trim().toLowerCase();

  const orgType = String(
    user?.organization_type || payload?.organization_type || ""
  ).trim().toLowerCase();

  // Main accounts are never employee accounts
  if (
    accountType === "main_user" ||
    accountType === "admin" ||
    role === "admin" ||
    role === "farmer" ||
    role === "retailer" ||
    role === "warehouse_manager" ||
    role === "miller_manager" ||
    role === "supplier"
  ) {
    return false;
  }

  if (
    accountType === "warehouse_employee" ||
    accountType === "supplier_employee" ||
    role === "warehouse_employee" ||
    role === "supplier_employee" ||
    orgType === "warehouse" ||
    orgType === "supplier"
  ) {
    return true;
  }

  const employeePositions = [
    "encoder",
    "procurement",
    "finance",
    "seller",
    "sales",
    "fulfillment_logistics_coordinator",
    "fulfillment & logistics",
    "fulfillment and logistics",
    "logistics",
    "flc",
    "driver",
    "delivery_driver",
    "branch_manager",
    "branch manager",
  ];
  if (position && employeePositions.includes(position)) {
    return true;
  }

  const employeeRoles = [
    "supplier_encoder",
    "miller_encoder",
    "miller_procurement",
    "miller_finance",
    "miller_sales",
    "miller_logistics",
    "miller_flc",
    "supplier_logistics",
    "miller_driver",
    "supplier_driver",
    "miller_branch_manager",
    "warehouse_encoder",
    "warehouse_sales",
    "warehouse_logistics",
    "warehouse_flc",
    "warehouse_procurement",
    "warehouse_finance",
    "warehouse_driver",
    "branch_manager",
  ];
  if (employeeRoles.includes(role)) {
    return true;
  }

  return false;
};

// ============================================================
// CANONICAL 19-ROLE RESOLUTION & PATH MAPPERS
// Single source of truth matching App.jsx, UserSidebar.jsx,
// UserLogin.jsx, and backend JWT claims.
// ============================================================

export const ROLE_DASHBOARD_PATHS = {
  admin: "/admin/dashboard",
  farmer: "/farmer/dashboard",
  retailer: "/retailer/dashboard",
  warehouse_manager: "/warehouse-manager/dashboard",
  branch_manager: "/branch-manager/dashboard",
  warehouse_encoder: "/warehouse-encoder/dashboard",
  warehouse_procurement: "/warehouse-procurement/dashboard",
  warehouse_logistics: "/warehouse-logistics/dashboard",
  warehouse_finance: "/warehouse-finance/dashboard",
  warehouse_sales: "/warehouse-sales/dashboard",
  warehouse_driver: "/warehouse-driver/dashboard",
  miller_manager: "/miller-manager/dashboard",
  miller_branch_manager: "/miller-branch-manager/dashboard",
  supplier_encoder: "/supplier-encoder/dashboard",
  miller_procurement: "/miller-procurement/dashboard",
  miller_logistics: "/miller-logistics/dashboard",
  miller_finance: "/miller-finance/dashboard",
  miller_sales: "/miller-sales/dashboard",
  miller_driver: "/miller-driver/dashboard",
};

export const ROLE_PROFILE_PATHS = {
  admin: "/admin/profile",
  farmer: "/farmer/profile",
  retailer: "/retailer/profile",
  warehouse_manager: "/warehouse-manager/profile",
  branch_manager: "/branch-manager/profile",
  warehouse_encoder: "/warehouse-encoder/profile",
  warehouse_procurement: "/warehouse-procurement/profile",
  warehouse_logistics: "/warehouse-logistics/profile",
  warehouse_finance: "/warehouse-finance/profile",
  warehouse_sales: "/warehouse-sales/profile",
  warehouse_driver: "/warehouse-driver/profile",
  miller_manager: "/miller-manager/profile",
  miller_branch_manager: "/miller-branch-manager/profile",
  supplier_encoder: "/supplier-encoder/profile",
  miller_procurement: "/miller-procurement/profile",
  miller_logistics: "/miller-logistics/profile",
  miller_finance: "/miller-finance/profile",
  miller_sales: "/miller-sales/profile",
  miller_driver: "/miller-driver/profile",
};

export const resolveEffectiveRole = (user, payload = null) => {
  if (!user && !payload) return null;

  const combined = { ...(payload || {}), ...(user || {}) };
  const authSource = String(combined.auth_source || payload?.auth_source || "")
    .trim()
    .toLowerCase();
  const role = String(combined.role || "").trim().toLowerCase();
  const accountType = String(combined.account_type || "").trim().toLowerCase();
  const orgType = String(combined.organization_type || "").trim().toLowerCase();
  const position = String(combined.position || "").trim().toLowerCase();

  // 1. System / Account Admin
  if (
    authSource === "django_admin" ||
    role === "admin" ||
    role === "account_admin" ||
    role === "system_admin"
  ) {
    return "admin";
  }

  // 2. Main Business Accounts
  if (role === "farmer") return "farmer";
  if (role === "retailer") return "retailer";
  if (role === "warehouse_manager") return "warehouse_manager";
  if (role === "miller_manager" || role === "supplier") return "miller_manager";

  // 3. Supplier / Miller Employees
  const isSupplierEmp =
    accountType === "supplier_employee" ||
    role === "supplier_employee" ||
    orgType === "supplier" ||
    role.startsWith("miller_") ||
    role.startsWith("supplier_");

  if (isSupplierEmp) {
    if (position === "encoder" || role === "supplier_encoder" || role === "miller_encoder") {
      return "supplier_encoder";
    }
    if (position === "procurement" || role === "miller_procurement") {
      return "miller_procurement";
    }
    if (position === "finance" || role === "miller_finance") {
      return "miller_finance";
    }
    if (position === "seller" || position === "sales" || role === "miller_sales") {
      return "miller_sales";
    }
    if (
      position === "fulfillment_logistics_coordinator" ||
      position === "fulfillment & logistics" ||
      position === "fulfillment and logistics" ||
      position === "logistics" ||
      position === "flc" ||
      role === "miller_logistics" ||
      role === "miller_flc" ||
      role === "supplier_logistics"
    ) {
      return "miller_logistics";
    }
    if (
      position === "driver" ||
      position === "delivery_driver" ||
      role === "miller_driver" ||
      role === "supplier_driver"
    ) {
      return "miller_driver";
    }
    if (
      position === "branch_manager" ||
      position === "branch manager" ||
      role === "miller_branch_manager"
    ) {
      return "miller_branch_manager";
    }
  }

  // 4. Warehouse Employees
  const isWarehouseEmp =
    accountType === "warehouse_employee" ||
    role === "warehouse_employee" ||
    orgType === "warehouse" ||
    role.startsWith("warehouse_") ||
    role === "branch_manager";

  if (isWarehouseEmp) {
    if (position === "encoder" || role === "warehouse_encoder") {
      return "warehouse_encoder";
    }
    if (position === "procurement" || role === "warehouse_procurement") {
      return "warehouse_procurement";
    }
    if (position === "finance" || role === "warehouse_finance") {
      return "warehouse_finance";
    }
    if (position === "seller" || position === "sales" || role === "warehouse_sales") {
      return "warehouse_sales";
    }
    if (
      position === "fulfillment_logistics_coordinator" ||
      position === "fulfillment & logistics" ||
      position === "fulfillment and logistics" ||
      position === "logistics" ||
      position === "flc" ||
      role === "warehouse_logistics" ||
      role === "warehouse_flc"
    ) {
      return "warehouse_logistics";
    }
    if (
      position === "driver" ||
      position === "delivery_driver" ||
      role === "warehouse_driver"
    ) {
      return "warehouse_driver";
    }
    if (
      position === "branch_manager" ||
      position === "branch manager" ||
      role === "branch_manager"
    ) {
      return "branch_manager";
    }
  }

  if (ROLE_DASHBOARD_PATHS[role]) {
    return role;
  }

  return null;
};

export const getRoleDashboardPath = (effectiveRole) => {
  if (!effectiveRole) return null;
  return ROLE_DASHBOARD_PATHS[String(effectiveRole).trim().toLowerCase()] || null;
};

export const getRoleProfilePath = (effectiveRole) => {
  if (!effectiveRole) return "/account-profile";
  return ROLE_PROFILE_PATHS[String(effectiveRole).trim().toLowerCase()] || "/account-profile";
};

export const hasRequiredEmployeeFields = (user) => {
  if (!user || typeof user !== "object") return false;

  const firstName = String(user.first_name || "").trim();
  const lastName = String(user.last_name || "").trim();
  const email = String(user.email || "").trim();
  const username = String(user.username || "").trim();
  const position = String(user.position || "").trim();

  // Basic required NOT NULL fields in employee database schema
  if (!firstName || !lastName || !email || !username || !position) {
    return false;
  }

  // contact_number is required in DB schema; if provided, ensure it's not empty string
  if (user.contact_number !== undefined && user.contact_number !== null) {
    if (!String(user.contact_number).trim()) {
      return false;
    }
  }

  // Nullable fields (middle_initial, suffix, gender, province, municipality, postal_code, barangay, street_address) are optional and must not trigger Complete Profile
  return true;
};


// ============================================================
// GRAINRISE AUTH HOOK
// ============================================================

const useAuth = () => {
  const initialSession = getStoredSession();

  const [user, setUser] = useState(() => initialSession.user);
  const [token, setToken] = useState(() => initialSession.token);
  const [loading, setLoading] = useState(false);

  // ==========================================================
  // CROSS-TAB & GLOBAL SESSION SYNCHRONIZATION
  // ==========================================================

  useEffect(() => {
    const handleSync = () => {
      const { token: curToken, user: curUser } = getStoredSession();
      setToken(curToken);
      setUser(curUser);
    };

    const handleBroadcast = (event) => {
      if (!event || !event.data) return;
      const { type, token: msgToken, user: msgUser } = event.data;
      if (type === "LOGIN") {
        clearVerifiedSessionCache();
        setToken(msgToken);
        setUser(msgUser);
      } else if (type === "LOGOUT") {
        clearVerifiedSessionCache();
        setToken(null);
        setUser(null);
      }
    };

    const channel = getAuthBroadcastChannel();
    if (channel) {
      channel.addEventListener("message", handleBroadcast);
    }

    window.addEventListener("storage", handleSync);
    window.addEventListener("grainrise_logout", handleSync);
    window.addEventListener("grainrise_login", handleSync);
    window.addEventListener("grainrise_unauthorized", handleSync);

    return () => {
      if (channel) {
        channel.removeEventListener("message", handleBroadcast);
      }
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("grainrise_logout", handleSync);
      window.removeEventListener("grainrise_login", handleSync);
      window.removeEventListener("grainrise_unauthorized", handleSync);
    };
  }, []);

  // ==========================================================
  // LOGIN
  // ==========================================================

  const login = (
    accessToken,
    userData
  ) => {

    if (
      !accessToken ||
      !userData
    ) {
      return;
    }

    clearVerifiedSessionCache();

    localStorage.setItem(
      TOKEN_KEY,
      accessToken
    );

    localStorage.setItem(
      USER_KEY,
      JSON.stringify(
        userData
      )
    );

    // Prime in-memory verification cache when login/profile response already
    // includes authoritative backend status flags, preventing a redundant
    // immediate /auth/profile-status loader right after authentication.
    if (
      userData.role &&
      (userData.must_change_password !== undefined ||
        userData.profile_incomplete !== undefined)
    ) {
      setVerifiedProfileStatus(accessToken, {
        role: userData.role,
        mustChangePassword: Boolean(userData.must_change_password),
        profileIncomplete: Boolean(userData.profile_incomplete),
      });
    }

    setToken(
      accessToken
    );

    setUser(
      userData
    );

    broadcastAuthMessage({
      type: "LOGIN",
      token: accessToken,
      user: userData,
      timestamp: Date.now(),
    });

    window.dispatchEvent(
      new CustomEvent("grainrise_login", {
        detail: { token: accessToken, user: userData },
      })
    );
  };

  // ==========================================================
  // LOGOUT
  // ==========================================================

  const logout = () => {

    clearAuthSession();

    setToken(null);

    setUser(null);

    broadcastAuthMessage({
      type: "LOGOUT",
      timestamp: Date.now(),
    });

    window.dispatchEvent(
      new Event("grainrise_logout")
    );

  };


  // ==========================================================
  // AUTH STATE
  // ==========================================================

  const isAuthenticated =
    Boolean(token);


  const role =
    user?.role || null;


  const accountType =
    user?.account_type || null;


  const position =
    user?.position || null;


  // ==========================================================
  // ROLE HELPERS
  // ==========================================================

  const isAdmin =
    role === "admin";


  const isFarmer =
    role === "farmer";


  const isRetailer =
    role === "retailer";


  const isWarehouseManager =
    role === "warehouse_manager";


  const isMillerManager =
    role === "miller_manager";


  const orgType =
    user?.organization_type || null;

  const isWarehouseEmployee =
    role !== "warehouse_manager" &&
    (accountType === "warehouse_employee" ||
      role === "warehouse_employee" ||
      orgType === "warehouse" ||
      (typeof role === "string" && role.startsWith("warehouse_")) ||
      role === "branch_manager");

  const isSupplierEmployee =
    role !== "miller_manager" &&
    role !== "supplier" &&
    (accountType === "supplier_employee" ||
      role === "supplier_employee" ||
      orgType === "supplier" ||
      (typeof role === "string" && (role.startsWith("miller_") || role.startsWith("supplier_"))));

  const isMillerDriver =
    Boolean(isSupplierEmployee) &&
    (position === "driver" || position === "delivery_driver" || role === "miller_driver" || role === "supplier_driver");

  const isWarehouseDriver =
    Boolean(isWarehouseEmployee) &&
    (position === "driver" || position === "delivery_driver" || role === "warehouse_driver");

  const isMillerLogistics =
    Boolean(isSupplierEmployee) &&
    (position === "fulfillment_logistics_coordinator" ||
      position === "fulfillment & logistics" ||
      position === "fulfillment and logistics" ||
      position === "logistics" ||
      position === "flc" ||
      role === "miller_logistics" ||
      role === "miller_flc" ||
      role === "supplier_logistics");

  const isWarehouseLogistics =
    Boolean(isWarehouseEmployee) &&
    (position === "fulfillment_logistics_coordinator" ||
      position === "fulfillment & logistics" ||
      position === "fulfillment and logistics" ||
      position === "logistics" ||
      position === "flc" ||
      role === "warehouse_logistics" ||
      role === "warehouse_flc");

  // ==========================================================
  // RETURN AUTH DATA
  // ==========================================================

  return {

    user,
    token,
    loading,

    isAuthenticated,

    role,
    accountType,
    position,
    orgType,

    isAdmin,
    isFarmer,
    isRetailer,
    isWarehouseManager,
    isMillerManager,
    isWarehouseEmployee,
    isSupplierEmployee,
    isMillerDriver,
    isWarehouseDriver,
    isMillerLogistics,
    isWarehouseLogistics,

    login,
    logout,

  };

};


// ============================================================
// IMPORTANT:
// UserLogin.jsx and AdminLogin.jsx import this as DEFAULT.
// ============================================================

export default useAuth;