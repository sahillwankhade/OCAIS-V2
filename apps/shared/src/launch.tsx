"use client";
import { useEffect } from "react";
export function LaunchWorker({
  portal,
}: {
  portal: "patient" | "hospital" | "admin";
}) {
  useEffect(() => {
    if (
      !("serviceWorker" in navigator) ||
      !["/", "/" + portal].includes(location.pathname)
    )
      return;
    navigator.serviceWorker
      .register("/launch-worker.js?v=1", {
        scope: "/" + portal,
        updateViaCache: "none",
      })
      .catch(() => {
        /* Ordinary navigation remains available when installation is blocked. */
      });
  }, [portal]);
  return null;
}
