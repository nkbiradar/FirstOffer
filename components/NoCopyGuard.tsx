"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Job detail pages (app/opportunities/[id]): blocks copy, cut, right-click /
// long-press menus and dragging inside any `.no-copy` element (the whole
// page), except inside `.allow-copy` (the HR email, which members need to
// paste into Gmail — it also has a Copy button). A blocked copy attempt shows
// a warning popup. Note: no website can truly block screenshots — this only
// stops easy copy-paste and deters sharing. See Terms → "Personal use only".
export default function NoCopyGuard() {
  const [warn, setWarn] = useState(false);
  const lastShown = useRef(0);

  useEffect(() => {
    const allowed = (el: Element | null | undefined) =>
      Boolean(el?.closest(".allow-copy, input, textarea, select, [contenteditable='true']"));
    const guarded = (el: Element | null | undefined) => Boolean(el?.closest(".no-copy")) && !allowed(el);
    const targetEl = (e: Event) => (e.target instanceof Element ? e.target : null);
    const selectionEl = () => {
      const node = window.getSelection()?.anchorNode;
      return node instanceof Element ? node : node?.parentElement;
    };
    const showWarning = () => {
      const now = Date.now();
      if (now - lastShown.current < 1500) return;
      lastShown.current = now;
      setWarn(true);
    };
    const onCopy = (e: Event) => {
      if (guarded(targetEl(e)) || guarded(selectionEl())) {
        e.preventDefault();
        showWarning();
      }
    };
    const onMenu = (e: Event) => {
      if (guarded(targetEl(e))) {
        e.preventDefault();
        showWarning();
      }
    };
    const onQuiet = (e: Event) => {
      if (guarded(targetEl(e))) e.preventDefault();
    };
    // Best effort on desktop: wipe the clipboard after the PrintScreen key.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "PrintScreen") navigator.clipboard?.writeText("").catch(() => {});
    };
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    document.addEventListener("contextmenu", onMenu);
    document.addEventListener("dragstart", onQuiet);
    document.addEventListener("selectstart", onQuiet);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCopy);
      document.removeEventListener("contextmenu", onMenu);
      document.removeEventListener("dragstart", onQuiet);
      document.removeEventListener("selectstart", onQuiet);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    if (!warn) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setWarn(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [warn]);

  if (!warn) return null;
  return createPortal(
    <div className="nc-overlay" onClick={() => setWarn(false)} role="presentation">
      <div aria-labelledby="nc-title" aria-modal="true" className="nc-card" onClick={(e) => e.stopPropagation()} role="dialog">
        <div aria-hidden="true" className="nc-icon">
          ⚠️
        </div>
        <h2 id="nc-title">Copying is not allowed</h2>
        <p>
          Job details on FirstOffer are for members&apos; <strong>personal use only</strong>. Copying or sharing them
          in groups breaks our Terms, and <strong>accounts found doing this may be suspended</strong> without a refund.
        </p>
        <p className="nc-small">Need the HR email? Use the Copy button next to it.</p>
        <button className="nc-btn" onClick={() => setWarn(false)} type="button">
          I understand
        </button>
      </div>
    </div>,
    document.body,
  );
}
