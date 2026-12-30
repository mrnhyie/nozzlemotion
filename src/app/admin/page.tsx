import type { Metadata } from "next";
import { listAllOrders } from "@/lib/queries";
import { AdminOrdersList } from "@/components/admin-orders-list";

export const metadata: Metadata = { title: "Order queue" };

export const instant = false;

export default async function AdminPage() {
  const orders = await listAllOrders();

  return (
    <div>
      <h1 className="font-display text-2xl font-bold">Order queue</h1>
      <p className="mb-6 mt-1 text-sm text-ink-soft">Newest first. Filter by status, search, or manage orders.</p>
      <AdminOrdersList initialOrders={orders} />
    </div>
  );
}
