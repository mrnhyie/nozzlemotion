import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrderByTrackingToken, listFilesForOrder } from "@/lib/queries";
import { CopyTrackId } from "@/components/copy-track-id";

export const instant = false;

const STATUS_ORDER = ["new", "quoted", "approved", "printing", "qa", "shipped", "done"] as const;

const STATUS_LABELS: Record<string, { label: string; description: string }> = {
  new: { label: "Received", description: "We have your file and will confirm printability shortly." },
  quoted: { label: "Quoted", description: "Your quote is ready." },
  approved: { label: "Queued", description: "Approved and waiting for the printer." },
  printing: { label: "Printing", description: "Your part is currently on the build plate." },
  qa: { label: "Quality Check", description: "Inspecting dimensions and surface finish." },
  shipped: { label: "Out for Delivery", description: "On the way to you." },
  done: { label: "Delivered", description: "Order completed." },
};

export default async function TrackOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await getOrderByTrackingToken(token);
  if (!order) notFound();

  const files = await listFilesForOrder(order.id);
  const statusInfo = STATUS_LABELS[order.status] ?? { label: order.status, description: "Order in progress." };
  const stepIndex = Math.max(0, STATUS_ORDER.indexOf(order.status as (typeof STATUS_ORDER)[number]));
  const progressPct = Math.round(((stepIndex + 1) / STATUS_ORDER.length) * 100);

  return (
    <div className="min-h-screen bg-neutral-950 text-white selection:bg-white selection:text-neutral-950">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6 sm:px-10">
        <Link
          href="/"
          className="text-sm font-medium tracking-tight text-white/95 transition-opacity hover:opacity-80"
        >
          Nozzle Motion
        </Link>
        <Link
          href="/quote"
          className="text-sm font-medium text-white/75 transition-colors hover:text-white"
        >
          New Quote
        </Link>
      </header>

      <main className="mx-auto max-w-2xl px-6 pb-20 pt-6">
        <div className="rounded-full border border-neutral-800 bg-neutral-900/60 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">
                Order #{order.id}
              </p>
              <h1 className="mt-1 text-2xl font-medium tracking-tight text-white">{order.title}</h1>
            </div>
            <span className="rounded-full bg-white px-3.5 py-1 text-xs font-medium text-neutral-950">
              {statusInfo.label}
            </span>
          </div>

          <CopyTrackId token={token} />

          <p className="mt-3 text-sm text-neutral-400">
            {statusInfo.description}{" "}
            <span className="font-mono text-xs text-neutral-500">
              (Updated {order.updated_at || order.created_at})
            </span>
          </p>

          <div className="mt-5">
            <div className="h-1.5 w-full bg-neutral-800">
              <div
                className="h-full bg-white transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[10px] uppercase tracking-wider text-neutral-500">
              <span>Received</span>
              <span>Printing</span>
              <span>Delivered</span>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-neutral-800 pt-6 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-neutral-400">Customer</dt>
              <dd className="mt-0.5 font-medium text-white">{order.customer_name || "Guest"}</dd>
            </div>
            <div>
              <dt className="text-neutral-400">Phone / WhatsApp</dt>
              <dd className="mt-0.5 font-medium text-white">{order.customer_phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-neutral-400">Estimated Total</dt>
              <dd className="mt-0.5 font-medium text-white">{order.quote_amount || "Pending"}</dd>
            </div>
            <div>
              <dt className="text-neutral-400">Payment</dt>
              <dd className="mt-0.5 font-medium text-white">
                {order.payment_method === "pay_now" ? "Pay now" : "Pay on delivery"}
              </dd>
            </div>
            {order.delivery_address && (
              <div className="sm:col-span-2">
                <dt className="text-neutral-400">Delivery / Pickup</dt>
                <dd className="mt-0.5 font-medium text-white">{order.delivery_address}</dd>
              </div>
            )}
          </dl>

          {files.length > 0 && (
            <div className="mt-6 border-t border-neutral-800 pt-6">
              <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-400">Uploaded Files</h2>
              <ul className="mt-3 space-y-2">
                {files.map((f) => (
                  <li key={f.id} className="flex items-center justify-between rounded-full border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-sm">
                    <span className="truncate font-medium text-neutral-200">{f.filename}</span>
                    <span className="ml-3 shrink-0 text-xs text-neutral-500">
                      {(f.size_bytes / 1024).toFixed(1)} KB
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 border-t border-neutral-800 pt-6">
            <a
              href={`https://wa.me/233548581287?text=${encodeURIComponent(`Hi, I have a question about Order #${order.id} (Track: ${token})`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 w-full items-center justify-center bg-[#25D366] px-5 text-sm font-medium text-white transition hover:bg-[#20bd5a]"
            >
              Chat on WhatsApp
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
