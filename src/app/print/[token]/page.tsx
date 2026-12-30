import { notFound } from "next/navigation";
import { getOrderByTrackingToken, listFilesForOrder } from "@/lib/queries";

export const instant = false;

export default async function PrintFilesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await getOrderByTrackingToken(token);
  if (!order) notFound();

  const files = await listFilesForOrder(order.id);
  const parsedConfig = order.config
    ? (() => {
        try {
          return JSON.parse(order.config) as {
            config?: {
              material?: string;
              quality?: string;
              infill?: string;
              color?: string;
              finishing?: string;
              quantity?: number;
              support?: boolean;
              rush?: boolean;
            };
            estimate?: { grams?: number; hours?: number };
          };
        } catch {
          return null;
        }
      })()
    : null;
  const spec = parsedConfig?.config;

  return (
    <div className="min-h-screen bg-neutral-950 text-white selection:bg-white selection:text-neutral-950">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-6">
        <span className="text-sm font-medium tracking-tight text-white/95">Nozzle Motion · Print Queue</span>
        <span className="font-mono text-xs text-neutral-400">Order #{order.id}</span>
      </header>

      <main className="mx-auto max-w-3xl px-6 pb-20 pt-4">
        <div className="border border-neutral-800 bg-neutral-900/60 p-6 sm:p-8">
          <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">
            Print Job #{order.id}
          </p>
          <h1 className="mt-1 text-2xl font-medium tracking-tight text-white">{order.title}</h1>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-neutral-800 pt-6 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-neutral-400">Material</dt>
              <dd className="mt-0.5 font-medium text-white">{spec?.material || order.material || "See notes / TBD"}</dd>
            </div>
            <div>
              <dt className="text-neutral-400">Customer</dt>
              <dd className="mt-0.5 font-medium text-white">{order.customer_name || "Guest"}</dd>
            </div>
            {spec && (
              <>
                <div>
                  <dt className="text-neutral-400">Quality · Infill</dt>
                  <dd className="mt-0.5 font-medium text-white">
                    {spec.quality || "standard"} · {spec.infill || "50"}%
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-400">Colour · Quantity</dt>
                  <dd className="mt-0.5 font-medium text-white">
                    {spec.color || "white"} · {spec.quantity ?? 1}x
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-400">Finishing · Supports · Rush</dt>
                  <dd className="mt-0.5 font-medium text-white">
                    {spec.finishing || "none"} · {spec.support ? "Supports" : "No supports"} · {spec.rush ? "Rush" : "Standard"}
                  </dd>
                </div>
                {parsedConfig?.estimate && (
                  <div>
                    <dt className="text-neutral-400">Est. Weight · Print Time</dt>
                    <dd className="mt-0.5 font-medium text-white">
                      {parsedConfig.estimate.grams?.toFixed(1)} g · {parsedConfig.estimate.hours?.toFixed(2)} hrs
                    </dd>
                  </div>
                )}
              </>
            )}
            {order.notes && (
              <div className="sm:col-span-2">
                <dt className="text-neutral-400">Notes</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-neutral-200">{order.notes}</dd>
              </div>
            )}
          </dl>

          <div className="mt-6 border-t border-neutral-800 pt-6">
            <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-400">
              Files to Print ({files.length})
            </h2>
            <ul className="mt-3 space-y-2">
              {files.map((f) => (
                <li
                  key={f.id}
                  className="flex items-center justify-between gap-4 border border-neutral-800 bg-neutral-950 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{f.filename}</p>
                    <p className="text-xs text-neutral-500">{(f.size_bytes / 1024).toFixed(1)} KB</p>
                  </div>
                  <a
                    href={`/api/print-files/${token}/${f.id}`}
                    className="shrink-0 bg-white px-4 py-2 text-xs font-medium text-neutral-950 transition hover:bg-neutral-200"
                  >
                    Download
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
