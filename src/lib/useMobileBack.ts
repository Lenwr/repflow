import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef } from "react";

export function useMobileBack(onPageBack: () => boolean) {
  const current = useRef(onPageBack);
  current.current = onPageBack;
  useEffect(() => {
    const back = () => {
      const dialog = document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"], [role="menu"]');
      const control = Array.from((dialog ?? document).querySelectorAll<HTMLElement>(
        "[data-repflow-back]:not([aria-hidden=true])",
      )).find(el => el.getClientRects().length > 0);
      if (control) {
        control.click();
        return true;
      }
      if (dialog) {
        document.dispatchEvent(new KeyboardEvent("keydown", {
          key: "Escape", bubbles: true, cancelable: true,
        }));
        return true;
      }
      return current.current();
    };
    const platform = Capacitor.getPlatform();
    if (platform === "android") {
      const listener = NativeApp.addListener("backButton", () => {
        if (!back()) void NativeApp.minimizeApp();
      });
      return () => { void listener.then(handle => handle.remove()); };
    }
    // Safari handles its own edge gesture. Only handle the native iOS WebView.
    if (platform !== "ios") return;
    let origin: Touch | undefined;
    const reset = () => { origin = undefined; };
    const start = (e: TouchEvent) => {
      reset();
      if (e.touches.length !== 1 || e.touches[0].clientX > 24) return;
      if (e.target instanceof Element && e.target.closest("input,textarea,select,video,audio,[contenteditable=true],[role=slider]")) return;
      origin = e.touches[0];
    };
    const move = (e: TouchEvent) => {
      if (!origin) return;
      const t = e.touches[0];
      if (e.touches.length !== 1 || Math.abs(t.clientY - origin.clientY) > 48 || t.clientX < origin.clientX - 8) reset();
    };
    const end = (e: TouchEvent) => {
      const from = origin;
      reset();
      const t = e.changedTouches[0];
      if (!from || !t || t.identifier !== from.identifier) return;
      const dx = t.clientX - from.clientX;
      if (dx >= 80 && dx > 2 * Math.abs(t.clientY - from.clientY)) back();
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", reset);
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", reset);
    };
  }, []);
}
