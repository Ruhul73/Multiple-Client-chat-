/**
 * Synchronizes `aria-invalid` with `:user-invalid` (and provides a post-interaction
 * fallback where `:user-invalid` is unsupported) per modern-web-guidance
 * `validate-input-after-interaction`.
 */
export function initAriaValidationSync(): () => void {
  const supportsUserInvalid =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("selector(:user-invalid)");

  const dirtyMap = new WeakMap<Element, { interacted: boolean; blurred: boolean }>();

  const updateControl = (el: Element) => {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) {
      return;
    }

    if (supportsUserInvalid) {
      let invalid = false;
      try {
        invalid = el.matches(":user-invalid");
      } catch {
        invalid = false;
      }
      el.setAttribute("aria-invalid", invalid ? "true" : "false");
      return;
    }

    const state = dirtyMap.get(el);
    if (!state || (!state.blurred && !state.interacted)) {
      el.setAttribute("aria-invalid", "false");
      return;
    }
    const valid = el.validity.valid;
    el.classList.toggle("user-invalid-fallback", !valid);
    el.classList.toggle("user-valid-fallback", valid);
    el.setAttribute("aria-invalid", valid ? "false" : "true");
  };

  const onBlur = (e: Event) => {
    const target = e.target as Element | null;
    if (!target) return;
    const prev = dirtyMap.get(target) || { interacted: false, blurred: false };
    prev.blurred = true;
    dirtyMap.set(target, prev);
    updateControl(target);
  };

  const onInput = (e: Event) => {
    const target = e.target as Element | null;
    if (!target) return;
    const prev = dirtyMap.get(target) || { interacted: false, blurred: false };
    prev.interacted = true;
    dirtyMap.set(target, prev);
    updateControl(target);
  };

  const onInvalid = (e: Event) => {
    const target = e.target as Element | null;
    if (!target) return;
    dirtyMap.set(target, { interacted: true, blurred: true });
    updateControl(target);
  };

  document.addEventListener("blur", onBlur, true);
  document.addEventListener("input", onInput, true);
  document.addEventListener("invalid", onInvalid, true);

  return () => {
    document.removeEventListener("blur", onBlur, true);
    document.removeEventListener("input", onInput, true);
    document.removeEventListener("invalid", onInvalid, true);
  };
}
