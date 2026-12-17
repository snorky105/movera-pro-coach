import { useEffect } from "react";

/** Con lo schermo spento il telefono non suona: dove si può, lo si tiene acceso. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | undefined;
    let ended = false;
    navigator.wakeLock?.request("screen").then(
      (l) => {
        if (ended) void l.release();
        else lock = l;
      },
      () => {},
    );
    return () => {
      ended = true;
      void lock?.release();
    };
  }, [active]);
}
