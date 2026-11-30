import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import LoadingScreenVisual from "./LoadingScreenVisual";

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
  const hideTimerRef = useRef(null);
  const removeTimerRef = useRef(null);

  const [shouldRender, setShouldRender] = useState(() => {
    const navigationEntry = performance.getEntriesByType("navigation")[0];
    const reloaded = navigationEntry?.type === "reload" || performance.navigation?.type === 1;
    return pathname === "/" || reloaded;
  });

  const [visible, setVisible] = useState(shouldRender);

  useEffect(() => {
    const isInitialEntry = pathname === initialPathname.current;

    if (!isInitialEntry && hasStartedLandingLoader.current) {
      hasLeftLandingPage.current = true;
      clearTimeout(hideTimerRef.current);
      clearTimeout(removeTimerRef.current);
      hideTimerRef.current = null;
      removeTimerRef.current = null;
      setVisible(false);
      setShouldRender(false);
      return undefined;
    }

    if (!hasStartedLandingLoader.current && pathname !== "/" && !isBrowserReload) {
      return undefined;
    }

    if (hasFinishedLandingLoader.current || hasLeftLandingPage.current) {
      return undefined;
    }

    hasStartedLandingLoader.current = true;
    setShouldRender(true);
    setVisible(true);

    // Trigger visual fade-out right before unmounting
    hideTimerRef.current = setTimeout(() => {
      setVisible(false);
      removeTimerRef.current = setTimeout(() => {
        hasFinishedLandingLoader.current = true;
        setShouldRender(false);
      }, 400);
    }, 850);

    return () => {
      clearTimeout(hideTimerRef.current);
      clearTimeout(removeTimerRef.current);
      hideTimerRef.current = null;
      removeTimerRef.current = null;
    };
  }, [pathname]);

  if (!shouldRender) return null;

  return <LoadingScreenVisual visible={visible} />;
}