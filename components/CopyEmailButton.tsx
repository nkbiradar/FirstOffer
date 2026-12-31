"use client";

import { useState } from "react";

// Small "Copy" button next to the HR email on job pages. Writes to the
// clipboard directly, so it works even though NoCopyGuard blocks normal copy.
export default function CopyEmailButton({ email }: { email: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="copy-email-btn"
      onClick={() => {
        navigator.clipboard
          ?.writeText(email)
          .then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1800);
          })
          .catch(() => {});
      }}
      type="button"
    >
      {done ? "Copied ✓" : "Copy"}
    </button>
  );
}
