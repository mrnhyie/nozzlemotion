"use client";

import { useState } from "react";

export function CopyTrackId({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-neutral-800 bg-neutral-950 px-4 py-3">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
          Tracking ID
        </p>
        <p className="mt-0.5 break-all font-mono text-xl font-semibold tracking-wider text-white sm:text-2xl">
          {token}
        </p>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="shrink-0 border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-medium text-white transition hover:border-white hover:bg-neutral-800"
      >
        {copied ? "Copied!" : "Click to copy"}
      </button>
    </div>
  );
}
