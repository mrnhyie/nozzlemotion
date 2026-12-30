"use client";

import { useCallback, useState } from "react";
import { ModelConfigurator } from "@/components/model-configurator";
import { GuestCheckout } from "@/components/guest-checkout";
import { money } from "@/lib/pricing";

const fileKey = (f: File) => `${f.name}:${f.size}`;

export function QuoteWorkspace() {
  const [files, setFiles] = useState<File[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [filePrices, setFilePrices] = useState<Record<string, number>>({});

  function handleFileAdded(file: File | null) {
    if (!file) return;
    setFiles((prev) => {
      const existingIdx = prev.findIndex((f) => f.name === file.name && f.size === file.size);
      if (existingIdx !== -1) {
        setActiveIndex(existingIdx);
        return prev;
      }
      const next = [...prev, file];
      setActiveIndex(next.length - 1);
      return next;
    });
  }

  const handleQuoteChange = useCallback((file: File, total: number) => {
    const key = fileKey(file);
    setFilePrices((prev) => (prev[key] === total ? prev : { ...prev, [key]: total }));
  }, []);

  function handleRemove(index: number) {
    const target = files[index];
    if (target) {
      const key = fileKey(target);
      setFilePrices((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
    setFiles((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length === 0) {
        setActiveIndex(-1);
      } else if (activeIndex >= next.length) {
        setActiveIndex(next.length - 1);
      } else if (activeIndex === index) {
        setActiveIndex(0);
      }
      return next;
    });
  }

  const activeFile = activeIndex >= 0 ? files[activeIndex] ?? null : null;
  const totalCheckoutPrice = files.reduce((sum, f) => sum + (filePrices[fileKey(f)] ?? 0), 0);

  return (
    <>
      {files.length > 0 && (
        <div className="mt-8 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-950">
              Uploaded Files ({files.length})
            </h2>
            <span className="text-xs text-neutral-500">Click a file to view it in 3D</span>
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            {files.map((f, i) => {
              const isActive = i === activeIndex;
              const price = filePrices[fileKey(f)];
              return (
                <li
                  key={`${f.name}-${f.size}-${i}`}
                  onClick={() => setActiveIndex(i)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 text-sm transition ${
                    isActive
                      ? "border-neutral-950 bg-neutral-950 text-white shadow-sm"
                      : "border-neutral-200 bg-neutral-50 text-neutral-800 hover:border-neutral-400"
                  }`}
                >
                  <span className="max-w-[200px] truncate font-medium">
                    {f.name}
                  </span>
                  <span className={`font-mono text-xs ${isActive ? "text-neutral-300" : "text-neutral-500"}`}>
                    {price !== undefined ? money(price) : "—"}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(i);
                    }}
                    aria-label={`Remove ${f.name}`}
                    className={`rounded-md px-1.5 py-0.5 text-xs font-bold transition ${
                      isActive ? "text-neutral-400 hover:text-white" : "text-neutral-400 hover:text-neutral-950"
                    }`}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-neutral-200 bg-white p-4 text-neutral-950 shadow-sm sm:p-6">
        <ModelConfigurator
          mode="draft"
          onFileChange={handleFileAdded}
          externalFile={activeFile}
          onQuoteChange={handleQuoteChange}
        />
      </div>

      <GuestCheckout selectedFiles={files} totalCheckoutPrice={totalCheckoutPrice} />
    </>
  );
}
