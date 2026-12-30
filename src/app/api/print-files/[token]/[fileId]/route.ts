import { NextResponse } from "next/server";
import { getFile, getOrderByTrackingToken } from "@/lib/queries";
import { readFileBuffer } from "@/lib/storage";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; fileId: string }> }
) {
  const { token, fileId } = await params;
  const order = await getOrderByTrackingToken(token);
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const file = await getFile(Number(fileId));
  if (!file || file.order_id !== order.id) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const bytes = await readFileBuffer(file.storage_key, file.url);
  if (!bytes) return NextResponse.json({ error: "File unavailable" }, { status: 404 });

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${file.filename.replace(/"/g, "")}"`,
    },
  });
}
