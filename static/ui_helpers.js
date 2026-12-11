/**
 * VagaPulse — Helpers Compartilhados & Acessibilidade de Modais (Versão Flask)
 */
(() => {
  const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    'input:not([disabled]):not([type="hidden"])',
    "select:not([disabled])",
    "textarea:not([disabled])",
    '[tabindex]:not([tabindex="-1"])',
  ].join(",");

  const triggerByModal = new WeakMap();
  let activeModalStack = [];

  function getFocusable(modalEl) {
    return Array.from(modalEl.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (el) => el.offsetParent !== null && !el.closest(".hidden")
    );
  }

  function initModalAccessibility() {
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.attributeName !== "class") continue;
        const el = m.target;
        if (!el.classList.contains("modal-overlay")) continue;
        if (!el.classList.contains("hidden")) {
          if (!activeModalStack.includes(el)) {
            triggerByModal.set(el, document.activeElement);
            activeModalStack.push(el);
          }
          requestAnimationFrame(() => {
            const list = getFocusable(el);
            if (list.length) {
              const pref = list.find((f) => f.matches('input[type="text"], input[type="search"], textarea')) || list[0];
              try { pref.focus(); } catch {}
            }
          });
        } else {
          activeModalStack = activeModalStack.filter((x) => x !== el);
          const trg = triggerByModal.get(el);
          triggerByModal.delete(el);
          if (trg && typeof trg.focus === "function" && document.contains(trg)) {
            try { trg.focus(); } catch {}
          }
        }
      }
    });
    document.querySelectorAll(".modal-overlay").forEach((m) => observer.observe(m, { attributes: true, attributeFilter: ["class"] }));

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Tab" || !activeModalStack.length) return;
      const top = activeModalStack[activeModalStack.length - 1];
      if (!top || top.classList.contains("hidden")) { activeModalStack.pop(); return; }
      const list = getFocusable(top);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && (document.activeElement === first || !top.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !top.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  window.VagaPulseUI = {
    initModalAccessibility,
    isSupportedResumeFile(file) {
      const n = String(file?.name || "").toLowerCase();
      return n.endsWith(".pdf") || n.endsWith(".docx");
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initModalAccessibility);
  } else {
    initModalAccessibility();
  }
})();
