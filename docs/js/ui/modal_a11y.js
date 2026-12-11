/**
 * VagaPulse — Gerenciador de Acessibilidade de Modais (Focus Trap + Retorno de Foco + Teclado)
 * Observa todos os elementos `.modal-overlay`: ao abrir, captura o elemento acionador,
 * move o foco para dentro do diálogo e mantém Tab / Shift+Tab presos no modal.
 * Ao fechar, devolve o foco automaticamente ao elemento de origem.
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

const triggerByModal = new WeakMap();
let activeModalStack = [];

function getFocusableElements(modalEl) {
  return Array.from(modalEl.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null && !el.closest(".hidden")
  );
}

function onModalOpened(modalEl) {
  if (!activeModalStack.includes(modalEl)) {
    triggerByModal.set(modalEl, document.activeElement);
    activeModalStack.push(modalEl);
  }
  requestAnimationFrame(() => {
    const focusables = getFocusableElements(modalEl);
    if (focusables.length) {
      const preferred = focusables.find((el) => el.matches('input[type="text"], input[type="search"], textarea')) || focusables[0];
      try { preferred.focus(); } catch {}
    }
  });
}

function onModalClosed(modalEl) {
  activeModalStack = activeModalStack.filter((m) => m !== modalEl);
  const trigger = triggerByModal.get(modalEl);
  triggerByModal.delete(modalEl);
  if (trigger && typeof trigger.focus === "function" && document.contains(trigger)) {
    try { trigger.focus(); } catch {}
  }
}

export function initModalAccessibility() {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;

  const modals = document.querySelectorAll(".modal-overlay");
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.attributeName !== "class") continue;
      const el = m.target;
      if (!el.classList.contains("modal-overlay")) continue;
      const isHidden = el.classList.contains("hidden");
      if (!isHidden) onModalOpened(el);
      else onModalClosed(el);
    }
  });

  modals.forEach((modal) => observer.observe(modal, { attributes: true, attributeFilter: ["class"] }));

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || !activeModalStack.length) return;
    const topModal = activeModalStack[activeModalStack.length - 1];
    if (!topModal || topModal.classList.contains("hidden")) {
      activeModalStack.pop();
      return;
    }
    const focusables = getFocusableElements(topModal);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !topModal.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !topModal.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  });
}
