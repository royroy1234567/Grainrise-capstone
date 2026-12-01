import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Logo from "../../assets/Logo.png";

// ============================================================
// COORDINATED FULL-PAGE LOADER REGISTRY
// Ensures only ONE standardized GrainRise branded loading screen
// is ever displayed at a time (no consecutive duplicate loaders).
// ============================================================

const activeLoaderTasks = new Set();
const loaderListeners = new Set();

const notifyLoaderListeners = () => {
  const count = activeLoaderTasks.size;
  loaderListeners.forEach((listener) => {
    try {
      listener(count);
    } catch {
      // Ignore listener errors
    }
  });
};

export const acquireGlobalLoader = (taskId) => {
  if (!taskId) return;
  if (!activeLoaderTasks.has(taskId)) {
    activeLoaderTasks.add(taskId);
    notifyLoaderListeners();
  }
};

export const releaseGlobalLoader = (taskId) => {
  if (!taskId) return;
  if (activeLoaderTasks.delete(taskId)) {
    notifyLoaderListeners();
  }
};

const PETALS = [
  { color: "bg-teal-700", angle: 0 },
  { color: "bg-green-600", angle: 45 },
  { color: "bg-lime-500", angle: 90 },
  { color: "bg-yellow-500", angle: 135 },
  { color: "bg-amber-400", angle: 180 },
  { color: "bg-yellow-400", angle: 225 },
  { color: "bg-lime-400", angle: 270 },
  { color: "bg-teal-500", angle: 315 },
];

/**
 * Reusable GrainRise branded full-page loading screen.
 * Preserves the exact approved GrainRise logo, "Loading..." text,
 * animated petal spinner, and light/dark styling.
 */
export function GrainRiseLoadingScreen({ visible = true }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={`global-loading-screen fixed inset-0 z-[999999] flex flex-col items-center justify-center transition-all duration-400 ease-in-out pointer-events-auto select-none ${
        visible
          ? "opacity-100 scale-100"
          : "opacity-0 scale-95 pointer-events-none"
      }`}
    >
      {/* Brand Logo with Smooth Scaling Pulse */}
      <div className="mb-8 transition-transform duration-700 ease-in-out transform hover:scale-105">
        <img
          src={Logo}
          alt="GrainRise Logo"
          className="h-12 md:h-14 object-contain drop-shadow-xs animate-pulse"
          style={{ animationDuration: "2s" }}
        />
      </div>

      {/* Loading Label with Soft Fade Pulse */}
      <div
        className="text-green-700 font-bold text-lg md:text-xl tracking-wider mb-8 animate-pulse"
        style={{ animationDuration: "1.5s" }}
      >
        Loading...
      </div>

      {/* Custom Petal Spinner Container */}
      <div className="relative flex items-center justify-center w-28 h-28 bg-green-100/50 backdrop-blur-sm rounded-full shadow-inner border border-green-200/40">
        <div
          className="w-16 h-16 relative animate-spin will-change-transform"
          style={{
            animationDuration: "1.4s",
            animationTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        >
          {PETALS.map((petal, index) => (
            <div
              key={index}
              className={`absolute top-0 left-1/2 w-2.5 h-4.5 ${petal.color} rounded-full shadow-xs`}
              style={{
                transform: `translateX(-50%) rotate(${petal.angle}deg)`,
                transformOrigin: "50% 170%",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function GlobalLoadingScreen() {
  const { pathname } = useLocation();
  const initialPathname = useRef(pathname);
  const isBrowserReload = useRef(() => {
    const navigationEntry = performance.getEntriesByType("navigation")[0];
    return navigationEntry?.type === "reload" || performance.navigation?.type === 1;
  }).current();
  const hasStartedLandingLoader = useRef(false);
  const hasFinishedLandingLoader = useRef(false);
  const hasLeftLandingPage = useRef(false);
  const splashTimerRef = useRef(null);
  const removeTimerRef = useRef(null);

  const [splashActive, setSplashActive] = useState(() => {
    const navigationEntry = performance.getEntriesByType("navigation")[0];
    const reloaded = navigationEntry?.type === "reload" || performance.navigation?.type === 1;
    return pathname === "/" || reloaded;
  });
  const [externalTaskCount, setExternalTaskCount] = useState(
    () => activeLoaderTasks.size
  );

  const isActive = splashActive || externalTaskCount > 0;
  const [shouldRender, setShouldRender] = useState(isActive);
  const [visible, setVisible] = useState(isActive);

  // Subscribe to coordinated blocking full-page loading tasks (e.g., initial auth guard)
  useEffect(() => {
    const handleTaskChange = (count) => {
      setExternalTaskCount(count);
    };
    loaderListeners.add(handleTaskChange);
    setExternalTaskCount(activeLoaderTasks.size);
    return () => {
      loaderListeners.delete(handleTaskChange);
    };
  }, []);

  // Initial landing page / browser reload splash lifecycle
  useEffect(() => {
    const isInitialEntry = pathname === initialPathname.current;

    if (!isInitialEntry && hasStartedLandingLoader.current) {
      hasLeftLandingPage.current = true;
      clearTimeout(splashTimerRef.current);
      splashTimerRef.current = null;
      setSplashActive(false);
      return undefined;
    }

    if (!hasStartedLandingLoader.current && pathname !== "/" && !isBrowserReload) {
      return undefined;
    }

    if (hasFinishedLandingLoader.current || hasLeftLandingPage.current) {
      return undefined;
    }

    hasStartedLandingLoader.current = true;
    setSplashActive(true);

    splashTimerRef.current = setTimeout(() => {
      hasFinishedLandingLoader.current = true;
      setSplashActive(false);
    }, 850);

    return () => {
      clearTimeout(splashTimerRef.current);
      splashTimerRef.current = null;
    };
  }, [pathname]);

  // Unified visibility & fade-out transition: never shows two consecutive loaders
  useEffect(() => {
    if (isActive) {
      if (removeTimerRef.current) {
        clearTimeout(removeTimerRef.current);
        removeTimerRef.current = null;
      }
      setShouldRender(true);
      setVisible(true);
      return undefined;
    }

    if (!shouldRender) return undefined;

    setVisible(false);
    removeTimerRef.current = setTimeout(() => {
      setShouldRender(false);
      removeTimerRef.current = null;
    }, 300);

    return () => {
      if (removeTimerRef.current) {
        clearTimeout(removeTimerRef.current);
        removeTimerRef.current = null;
      }
    };
  }, [isActive, shouldRender]);

  if (!shouldRender) return null;

  return <GrainRiseLoadingScreen visible={visible} />;
}
