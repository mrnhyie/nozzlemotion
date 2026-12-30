"use client";

import { useMemo, useState } from "react";
import { ModelViewer } from "./model-viewer";
import { parseStoredQuote } from "@/lib/quote-draft";
import { COLORS } from "@/lib/pricing";
import { IDENTITY_PLACEMENT, IDENTITY_TRANSFORM, parseModel, supportsPreview } from "@/lib/stl";

type Props = {
  fileId: number;
  filename: string;
  sizeBytes: number;
  config: string | null;
};

const PARSE_LIMIT_BYTES = 60 * 1024 * 1024;

export function FileViewer({ fileId, filename, sizeBytes, config }: Props) {
  const [open, setOpen] = useState(false);
  const [positions, setPositions] = useState<Float32Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const quote = useMemo(() => parseStoredQuote(config), [config]);
  const transform = quote?.transform ?? IDENTITY_TRANSFORM;
  const placement = quote?.placement ?? IDENTITY_PLACEMENT;
  const tint = COLORS.find((c) => c.id === quote?.config.color)?.hex ?? "#c0392b";

  async function reveal() {
    setOpen(true);
    if (sizeBytes > PARSE_LIMIT_BYTES) {
      setNotice("This file is over 60 MB, too large to draw here — download it instead.");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/files/${fileId}`, { credentials: "same-origin" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const parsed = await parseModel(filename, await res.arrayBuffer());
      setPositions(parsed.positions);
    } catch {
      setNotice("Could not load the file for preview — download it and tell us if it opens.");
    } finally {
      setBusy(false);
    }
  }

  if (!supportsPreview(filename)) return null;

  return (
    <div className="mt-3 w-full border-t border-line pt-3">
      {open ? (
        <div className="space-y-2">
          <ModelViewer
            positions={positions}
            tint={tint}
            dims={quote?.stats ?? null}
            transform={transform}
            placement={placement}
            notice={busy ? "Reading the customer's file…" : notice}
          />
          <p className="text-xs text-ink-soft">
            {quote
              ? "Drawn from the uploaded file in the colour and plate position the customer left it in."
              : "Drawn from the uploaded file — this job came in without a saved configurator pose."}
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={reveal}
          className="rounded-lg border border-line bg-mist/40 px-3 py-2 text-xs font-semibold text-ink transition hover:border-ink"
        >
          View in 3D
        </button>
      )}
    </div>
  );
}
