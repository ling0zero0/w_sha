import { useEffect, useState } from "react";

/** 对局中仅在前台请求常亮。系统撤销或拒绝后，等页面再次可见时重试。 */
export function useScreenWakeLock(enabled: boolean): { active: boolean; supported: boolean } {
  const [active, setActive] = useState(false);
  const supported = typeof navigator !== "undefined" && Boolean(navigator.wakeLock?.request);

  useEffect(() => {
    if (!enabled || !supported) {
      setActive(false);
      return;
    }

    let sentinel: WakeLockSentinel | null = null;
    let pending: Promise<WakeLockSentinel> | null = null;

    function onRelease() {
      sentinel = null;
      setActive(false);
    }

    function release() {
      pending = null;
      if (sentinel) {
        sentinel.removeEventListener("release", onRelease);
        void sentinel.release().catch(() => undefined);
        sentinel = null;
      }
    }

    async function request() {
      if (sentinel || pending) return;
      const attempt = navigator.wakeLock.request("screen");
      pending = attempt;
      try {
        const lock = await attempt;
        // 切后台、卸载或再次进入前台后，旧请求可能才完成。
        if (pending !== attempt || document.visibilityState !== "visible" || lock.released) {
          void lock.release().catch(() => undefined);
          return;
        }
        sentinel = lock;
        lock.addEventListener("release", onRelease, { once: true });
        setActive(true);
      } catch {
        if (pending === attempt) setActive(false);
      } finally {
        if (pending === attempt) pending = null;
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        void request();
      } else {
        release();
        setActive(false);
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    onVisibilityChange();
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      release();
    };
  }, [enabled, supported]);

  return { active, supported };
}
