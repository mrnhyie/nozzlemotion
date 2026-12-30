import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { requireAdmin, getUserById } from "@/lib/auth";
import { getOrder, listFilesForOrder } from "@/lib/queries";
import { formatBytes } from "@/lib/format";
import { StatusChip } from "@/components/status-chip";
import { OrderStatusControl } from "@/components/order-status-control";
import { JobStepper } from "@/components/job-stepper";
import { QuoteSummary } from "@/components/quote-summary";
import { FileViewer } from "@/components/file-viewer";
import { CURRENCY } from "@/lib/pricing";

export const metadata: Metadata = { title: "Job details" };

export const instant = false;

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const order = await getOrder(Number(id));
  if (!order) notFound();
  const files = await listFilesForOrder(order.id);
  const hdrs = await headers();
  const host = hdrs.get("host") || "localhost:3000";
  const proto = hdrs.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  const baseUrl = `${proto}://${host}`;

  const client = order.user_id ? await getUserById(order.user_id) : null;
  const clientName = client ? String(client.name) : order.customer_name || "Guest";
  const whatsappText = encodeURIComponent(
    [
      `New Print #${order.id}: ${order.title}`,
      `Customer: ${clientName}${order.customer_phone ? ` (${order.customer_phone})` : ""}`,
      `Material: ${order.material || "TBD"}`,
      `Quote: ${order.quote_amount || "Pending"}`,
      `Payment: ${order.payment_method === "pay_now" ? "Pay now" : "Pay on delivery"}`,
      order.delivery_address ? `Delivery: ${order.delivery_address}` : null,
      order.notes ? `Notes: ${order.notes}` : null,
      `Order & Files: ${order.tracking_token ? `${baseUrl}/print/${order.tracking_token}` : `${baseUrl}/admin/orders/${order.id}`}`,
    ]
      .filter(Boolean)
      .join("\n")
  );

  const clientDigits = order.customer_phone ? order.customer_phone.replace(/\D/g, "") : "";
  const clientWaNumber = clientDigits.startsWith("0") ? `233${clientDigits.slice(1)}` : clientDigits;
  const clientWaText = encodeURIComponent(
    `Hi ${clientName}, this is Nozzle Motion regarding your Order #${order.id} (${order.title}).`
  );

  return (
    <div>
      <div className="mb-6 rounded-xl border border-line bg-white p-5 sm:p-6">
        <JobStepper status={order.status} />
      </div>

      <div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="font-display text-2xl font-bold">#{order.id} · {order.title}</h1>
          <div className="flex flex-wrap items-center gap-3">
            <StatusChip status={order.status} />
            {clientWaNumber && (
              <a
                href={`https://wa.me/${clientWaNumber}?text=${clientWaText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
              >
                Chat Client on WhatsApp
              </a>
            )}
            <a
              href={`https://wa.me/233545554890?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#20bd5a]"
            >
              Send to WhatsApp
            </a>
            <OrderStatusControl orderId={order.id} status={order.status} quote={order.quote_amount} />
          </div>
        </div>
        <dl className="mt-6 space-y-4 rounded-xl border border-line bg-white p-5 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Material</dt>
            <dd className="font-semibold">{order.material || "To be advised"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Quote</dt>
            <dd className="font-semibold">{order.quote_amount ? `${CURRENCY}${order.quote_amount}` : "Not quoted yet"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Submitted</dt>
            <dd className="font-semibold">{order.created_at}</dd>
          </div>
          {order.notes && (
            <div>
              <dt className="text-ink-soft">Client notes</dt>
              <dd className="mt-1 whitespace-pre-wrap">{order.notes}</dd>
            </div>
          )}
        </dl>

        {order.config && (
          <div className="mt-4">
            <QuoteSummary raw={order.config} viewer="admin" />
          </div>
        )}

        <h2 className="mt-8 font-display text-lg font-bold">Files</h2>
        <ul className="mt-3 space-y-2">
          {files.map((f) => (
            <li key={f.id} className="rounded-lg border border-line bg-white px-4 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate font-medium">{f.filename}</span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-ink-soft">{formatBytes(f.size_bytes)}</span>
                  <a href={`/api/files/${f.id}`} className="font-semibold text-brand hover:underline">Download</a>
                </span>
              </div>
              <FileViewer fileId={f.id} filename={f.filename} sizeBytes={f.size_bytes} config={order.config} />
            </li>
          ))}
          {files.length === 0 && <li className="text-sm text-ink-soft">No files.</li>}
        </ul>
      </div>
    </div>
  );
}
