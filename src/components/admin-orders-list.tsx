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
  { id: "all", label: "All time" },
  { id: "1", label: "Today" },
  { id: "7", label: "Last 7 days" },
  { id: "30", label: "Last 30 days" },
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

  const totalRevenue = orders.reduce((sum, o) => {
    const num = Number(String(o.quote_amount ?? "").replace(/[^0-9.]/g, ""));
    return Number.isFinite(num) ? sum + num : sum;
  }, 0);
  const activeCount = orders.filter((o) => o.status !== "done").length;
  const printingCount = orders.filter((o) => o.status === "printing").length;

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
    <div className="space-y-6">
      {/* Velo-inspired bento summary row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-400">Estimated Volume</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950">
            {CURRENCY}
            {totalRevenue.toFixed(2)}
          </p>
          <span className="mt-3 inline-flex rounded-full bg-neutral-950 px-3 py-1 text-[11px] font-medium text-white">
            {orders.length} total orders
          </span>
        </div>

        <div className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-400">Active Queue</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950">{activeCount}</p>
          <p className="mt-3 text-xs text-neutral-500">Orders in progress</p>
        </div>

        <div className="rounded-3xl border border-neutral-200/80 bg-neutral-950 p-6 text-white shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-neutral-400">Currently Printing</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{printingCount}</p>
          <p className="mt-3 text-xs text-neutral-400">On the build plate</p>
        </div>
      </div>

      {/* Filter & search bar */}
      <div className="flex flex-col gap-3 rounded-3xl border border-neutral-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                statusFilter === f.id
                  ? "bg-neutral-950 text-white"
                  : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 hover:text-neutral-950"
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
            className="rounded-full border border-neutral-200 bg-neutral-50 px-4 py-2 text-xs font-medium text-neutral-700 outline-none focus:border-neutral-950"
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
            placeholder="Search #id, track ID, name..."
            className="w-full rounded-full border border-neutral-200 bg-neutral-50 px-4 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none focus:border-neutral-950 sm:w-60"
          />
        </div>
      </div>

      {deleteError && (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {deleteError}
        </p>
      )}

      {/* Orders list */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-white p-12 text-center text-sm text-neutral-500">
          No matching orders.
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-neutral-200/80 bg-white shadow-sm">
          <ul className="divide-y divide-neutral-100">
            {filtered.map((o) => (
              <li key={o.id} className="p-5 transition hover:bg-neutral-50/70 sm:px-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="text-base font-semibold tracking-tight text-neutral-950 hover:underline"
                    >
                      #{o.id} · {o.title}
                    </Link>
                    <p className="mt-1 text-sm text-neutral-500">
                      {o.user_name} ({o.user_email}) · {o.material || "material TBD"}
                      {o.quote_amount ? ` · ${CURRENCY}${o.quote_amount}` : ""}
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
                            className="rounded-full bg-red-600 px-3.5 py-1 text-xs font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                          >
                            {deletingId === o.id ? "Deleting..." : "Confirm delete"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-full bg-neutral-100 px-3.5 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-200"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(o.id)}
                          className="rounded-full border border-red-200 px-3.5 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                    <OrderStatusControl orderId={o.id} status={o.status} quote={o.quote_amount} />
                  </div>
                </div>
                {o.notes && (
                  <p className="mt-3 whitespace-pre-wrap border-t border-neutral-100 pt-3 text-sm text-neutral-500">
                    {o.notes}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
