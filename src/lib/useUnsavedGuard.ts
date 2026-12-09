"use client";

import { useEffect } from "react";

export const UNSAVED_MESSAGE = "Changes are not saved. Leave without saving?";

export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}

export function confirmDiscard(dirty: boolean, message = UNSAVED_MESSAGE) {
  if (!dirty) return true;
  return window.confirm(message);
}
