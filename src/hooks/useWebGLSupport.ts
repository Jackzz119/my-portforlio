import { useMemo } from "react";

/** One-shot capability probe. Fail-closed: any error means we use the 2D poster. */
export function useWebGLSupport(): boolean {
  return useMemo(() => {
    try {
      const canvas = document.createElement("canvas");
      return !!(
        window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
      );
    } catch {
      return false;
    }
  }, []);
}
