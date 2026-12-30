import Link from "next/link";
import { HeroBackground } from "@/components/hero-background";
import { TrackOrderInline } from "@/components/track-order-inline";
import { LogoMark } from "@/components/logo";

export default function HomePage() {
  return (
    <main className="relative flex h-dvh w-full flex-col justify-between overflow-hidden text-white selection:bg-white selection:text-neutral-950">
      <HeroBackground />

      {/* Top navigation */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6 sm:px-10">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-medium tracking-tight text-white/95 transition-opacity hover:opacity-80"
        >
          <LogoMark className="h-5 w-5 text-orange-500" />
          Nozzle Motion
        </Link>
        <Link
          href="/quote"
          className="text-sm font-medium text-white/75 transition-colors hover:text-white"
        >
          Instant Quote
        </Link>
      </header>

      {/* Hero */}
      <section className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-start px-6 sm:px-10">
        <div className="max-w-xl">
          <h1 className="text-4xl font-medium tracking-[-0.03em] text-white sm:text-6xl sm:leading-[1.06]">
            Custom 3D prints, quoted in seconds.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-neutral-300 sm:text-lg">
            Upload your STL or OBJ, preview it on the build plate, and place your order—no account required.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="/quote"
              className="inline-flex h-12 items-center justify-center rounded-full bg-white px-6 text-sm font-medium text-neutral-950 transition-colors hover:bg-neutral-200 active:bg-neutral-300"
            >
              Click to upload your files
            </Link>
            <TrackOrderInline />
          </div>
        </div>
      </section>

      {/* Bottom spacer for balanced vertical rhythm */}
      <div className="relative z-10 h-16" aria-hidden="true" />
    </main>
  );
}
