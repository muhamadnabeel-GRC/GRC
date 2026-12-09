// @ts-nocheck

/* ════════════════════ TOAST SYSTEM (replaces raw alerts) ════════════════════ */
let _toastSeq = 0;
export const toast = (msg, type = "success") => window.dispatchEvent(new CustomEvent("ks-toast", { detail: { msg, type, id: ++_toastSeq } }));
