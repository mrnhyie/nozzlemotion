"use client";

import { useState } from "react";
import { ChatPanel } from "./chat-panel";
import { FileViewer } from "./file-viewer";
import { formatBytes } from "@/lib/format";
import type { ThreadSummary } from "@/lib/queries";

export function InboxClient({ threads }: { threads: ThreadSummary[] }) {
  const [selected, setSelected] = useState(threads[0]?.threadKey ?? "");
  const thread = threads.find((t) => t.threadKey === selected);
  const files = thread?.files ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <ul className="max-h-[620px] space-y-2 overflow-y-auto pr-1">
        {threads.map((t) => {
          const label = t.threadKey.startsWith("order:")
            ? `#${t.threadKey.slice(6)} · ${t.orderTitle ?? "Job"}`
            : `General · ${t.userName}`;
          return (
            <li key={t.threadKey}>
              <button
                onClick={() => setSelected(t.threadKey)}
                className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition ${
                  selected === t.threadKey ? "border-brand bg-white shadow-sm" : "border-line bg-white hover:border-brand/50"
                }`}
              >
                <span className="block truncate font-semibold">{label}</span>
                <span className="mt-0.5 block truncate text-ink-soft">{t.lastBody}</span>
                <span className="mt-0.5 block text-xs text-ink-soft/70">{t.userEmail} · {t.lastAt}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div>
        {selected ? (
          <>
            {files.length > 0 && (
              <div className="mb-4 rounded-xl border border-line bg-white p-4">
                <h2 className="font-display text-sm font-bold uppercase tracking-[0.12em]">Design files</h2>
                <ul className="mt-3 space-y-3">
                  {files.map((f) => (
                    <li key={f.id}>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium">{f.filename}</span>
                        <span className="ml-3 flex shrink-0 items-center gap-3">
                          <span className="text-ink-soft">{formatBytes(f.sizeBytes)}</span>
                          <a href={`/api/files/${f.id}`} className="font-semibold text-brand hover:underline">Download</a>
                        </span>
                      </div>
                      <FileViewer fileId={f.id} filename={f.filename} sizeBytes={f.sizeBytes} config={thread?.orderConfig ?? null} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ChatPanel
              key={selected}
              threadKey={selected}
              height="h-[580px]"
              viewerRole="admin"
              clientName={thread?.userName}
              allowUpload={selected.startsWith("order:")}
              orderId={selected.startsWith("order:") ? Number(selected.slice(6)) : undefined}
            />
          </>
        ) : (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-line bg-white text-sm text-ink-soft">
            Select a conversation
          </div>
        )}
      </div>
    </div>
  );
}
