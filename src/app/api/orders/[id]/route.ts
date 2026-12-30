import { NextResponse } from "next/server";
import { guardAdmin } from "@/lib/api";
import { deleteOrder, getOrder } from "@/lib/queries";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await guardAdmin();
  if (error) return error;

  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isFinite(orderId)) {
    return NextResponse.json({ error: "Invalid order id." }, { status: 400 });
  }

  const existing = await getOrder(orderId);
  if (!existing) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  await deleteOrder(orderId);
  return NextResponse.json({ ok: true });
}
