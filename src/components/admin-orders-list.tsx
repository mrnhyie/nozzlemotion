"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StatusChip } from "@/components/status-chip";
import { OrderStatusControl } from "@/components/order-status-control";
import { CURRENCY } from "@/lib/pricing";
import type { OrderRow } from "@/lib/queries";

type AdminOrder = OrderRow & { user_name: string; user_email: string };

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "quoted", label: "Quoted" },
  { id: "approved", label: "Queued" },
  { id: "printing", label: "Printing" },
  { id: "qa", label: "QA" },
  { id: "shipped", label: "Shipped" },
  { id: "done", label: "Done" },
];

const DAY_FILTERS = [
  { id: "all", label: "All time", days: null },
  { id: "1", label: "Today", days: 1 },
  { id: "7", label: "Last 7 days", days: 7 },
  { id: "30", label: "Last 30 days", days: 30 },
];

export function AdminOrdersList({ initialOrders }: { initialOrders: AdminOrder[] }) {
  const router = useRouter();
  const [orders, setOrders] = useState(initialOrders);
  const [statusFilter, setStatusFilter] = useState("all");
  const [dayFilter, setDayFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtered = orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (dayFilter !== "all") {
      const days = Number(dayFilter);
      const createdMs = Date.parse(o.created_at.replace(" ", "T") + "Z");
      if (Number.isFinite(createdMs)) {
        const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
        if (createdMs < cutoff) return false;
      }
    }
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      String(o.id).includes(q) ||
      (o.tracking_token?.toLowerCase().includes(q) ?? false) ||
      o.title.toLowerCase().includes(q) ||
      o.user_name.toLowerCase().includes(q) ||
      o.user_email.toLowerCase().includes(q) ||
      o.material.toLowerCase().includes(q)
    );
  });

  async function handleDelete(orderId: number) {
    setDeletingId(orderId);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}`, { method: "DELETE" });
      if (res.ok) {
        setOrders((prev) => prev.filter((o) => o.id !== orderId));
        setConfirmDeleteId(null);
        router.refresh();
      } else {
        const data = await res.json().catch(() => ({}));
        setDeleteError(data.error || `Failed to delete order #${orderId} (${res.status})`);
      }
    } catch {
      setDeleteError("Network error while deleting order.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                statusFilter === f.id
                  ? "bg-neutral-950 text-white"
                  : "border border-line bg-white text-ink-soft hover:border-neutral-400"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={dayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            aria-label="Filter by days"
            className="rounded-full border border-line bg-white px-4 py-2 text-sm outline-none focus:border-neutral-950"
          >
            {DAY_FILTERS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search #id, track ID, name, file..."
            className="w-full rounded-full border border-line bg-white px-4 py-2 text-sm outline-none focus:border-neutral-950 sm:w-64"
          />
        </div>
      </div>

      {deleteError && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {deleteError}
        </p>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-white p-12 text-center text-sm text-ink-soft">
          No matching orders.
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((o) => (
            <li key={o.id} className="rounded-xl border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <Link href={`/admin/orders/${o.id}`} className="font-display text-base font-bold hover:text-brand">
                    #{o.id} · {o.title}
                  </Link>
                  <p className="mt-1 text-sm text-ink-soft">
                    {o.user_name} ({o.user_email}) · {o.material || "material TBD"}
                    {o.quote_amount ? ` · quote ${CURRENCY}${o.quote_amount}` : ""}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-3">
                  <div className="flex items-center gap-2">
                    <StatusChip status={o.status} />
                    {confirmDeleteId === o.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === o.id}
                          onClick={() => handleDelete(o.id)}
                          className="rounded-full bg-red-600 px-3 py-1 text-xs font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                        >
                          {deletingId === o.id ? "Deleting..." : "Confirm delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-full border border-line px-3 py-1 text-xs font-medium text-ink-soft hover:bg-mist"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(o.id)}
                        className="rounded-full border border-red-200 px-3 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                  <OrderStatusControl orderId={o.id} status={o.status} quote={o.quote_amount} />
                </div>
              </div>
              {o.notes && <p className="mt-3 whitespace-pre-wrap border-t border-line pt-3 text-sm text-ink-soft">{o.notes}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
