"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LogoMark } from "@/components/logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Invalid email or password.");
        setPending(false);
        return;
      }
      const next = new URLSearchParams(window.location.search).get("next");
      const target = data.role === "admin" ? "/admin" : next || "/dashboard";
      router.replace(target);
      router.refresh();
    } catch {
      setError("Network error — check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-neutral-950 text-white selection:bg-white selection:text-neutral-950">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6 sm:px-10">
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

      <main className="flex flex-1 items-center justify-center px-6 pb-20">
        <div className="w-full max-w-sm rounded-full border border-neutral-800 bg-neutral-900/60 p-8">
          <h1 className="text-2xl font-medium tracking-tight text-white">Admin Sign In</h1>
          <p className="mt-1.5 text-sm text-neutral-400">
            Sign in to manage print orders and quotes.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-neutral-300">Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-300">Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-full border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-white"
              />
            </div>

            {error && (
              <p className="rounded-full border border-red-900 bg-red-950/60 px-3.5 py-2.5 text-sm text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-full bg-white px-5 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
            >
              {pending ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
