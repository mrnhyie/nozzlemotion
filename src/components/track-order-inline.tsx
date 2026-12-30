"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function TrackOrderInline() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [trackId, setTrackId] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = trackId.trim();
    if (!cleaned) return;
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-12 items-center justify-center border border-white/30 bg-black/40 px-6 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:border-white hover:bg-black/60"
      >
        Track your order
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex h-12 items-stretch">
      <input
        type="text"
        autoFocus
        value={trackId}
        onChange={(e) => setTrackId(e.target.value)}
        placeholder="Enter tracking ID"
        className="w-48 border border-white/40 bg-neutral-950/90 px-3.5 text-sm text-white placeholder:text-neutral-400 outline-none focus:border-white sm:w-56"
      />
      <button
        type="submit"
        className="border border-l-0 border-white/40 bg-white px-4 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200"
      >
        Track
      </button>
    </form>
  );
}
