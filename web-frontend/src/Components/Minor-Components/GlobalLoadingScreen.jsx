import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import LoadingScreenVisual from "./LoadingScreenVisual";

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

/**
 * Reusable GrainRise branded full-page loading screen.
 * Delegates to Kerbie's LoadingScreenVisual while preserving the named export.
 */
export function GrainRiseLoadingScreen({ visible = true, label = "Loading..." }) {
  return <LoadingScreenVisual visible={visible} label={label} />;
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
