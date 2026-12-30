import type { Metadata } from "next";
import Link from "next/link";
import { QuoteWorkspace } from "@/components/quote-workspace";
import { LogoMark } from "@/components/logo";

export const metadata: Metadata = {
  title: "Instant Quote — Nozzle Motion",
  description: "Upload an STL or OBJ, preview it on the build plate, and place your order.",
};

export default function QuotePage() {
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-950 selection:bg-neutral-950 selection:text-white">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6 sm:px-10">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-neutral-950 transition-opacity hover:opacity-75"
        >
          <LogoMark className="h-5 w-5 text-orange-500" />
          Nozzle Motion
        </Link>
        <Link
          href="/"
          className="rounded-full border border-neutral-200 bg-white px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-sm transition hover:border-neutral-300 hover:text-neutral-950"
        >
          Back to Home
        </Link>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 pb-20 pt-4 sm:px-10">
        <div className="max-w-xl">
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-neutral-950 sm:text-5xl">
            Upload &amp; Quote
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-neutral-600 sm:text-base">
            Drop your STL or OBJ to measure it on the build plate and get an instant price.
          </p>
        </div>

        <QuoteWorkspace />
      </main>
    </div>
  );
}
