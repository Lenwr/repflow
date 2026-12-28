import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef } from "react";

export function useAndroidBack(onPageBack: () => boolean) {
  const current = useRef(onPageBack);
  current.current = onPageBack;
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    const listener = NativeApp.addListener("backButton", () => {
      // Prefer explicit in-sheet navigation, then let Radix dismiss its top layer.
      const back = document.querySelector<HTMLElement>(
        "[data-repflow-back]:not([aria-hidden=true])",
      );
      if (back) return back.click();
      if (
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"]',
        )
      ) {
        document.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
            cancelable: true,
          }),
        );
        return;
      }
      if (!current.current()) void NativeApp.minimizeApp();
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, []);
}
