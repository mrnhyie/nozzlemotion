import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createGuestOrder, addFile } from "@/lib/queries";
import { money, priceQuote } from "@/lib/pricing";
import { parseQuoteDraft } from "@/lib/quote-draft";
import { saveFile } from "@/lib/storage";

const ALLOWED_EXT = [".stl", ".3mf", ".obj", ".step", ".stp", ".gcode"];
const MAX_BYTES = 200 * 1024 * 1024;

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid form data." }, { status: 400 });

  const customerName = String(form.get("customerName") ?? "").trim();
  const customerPhone = String(form.get("customerPhone") ?? "").trim();
  const customerEmail = String(form.get("customerEmail") ?? "").trim() || null;
  const deliveryAddress = String(form.get("deliveryAddress") ?? "").trim() || null;
  const paymentMethod = String(form.get("paymentMethod") ?? "pay_on_delivery").trim();
  const material = String(form.get("material") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);

  if (customerName.length < 2) {
    return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  }
  if (customerPhone.length < 6) {
    return NextResponse.json({ error: "Please enter a valid phone or WhatsApp number." }, { status: 400 });
  }
  if (files.length === 0) {
    return NextResponse.json({ error: "Attach at least one 3D model file." }, { status: 400 });
  }

  for (const f of files) {
    const lower = f.name.toLowerCase();
    if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
      return NextResponse.json({ error: `${f.name}: unsupported format. Use ${ALLOWED_EXT.join(", ")}.` }, { status: 400 });
    }
    if (f.size > MAX_BYTES) {
      return NextResponse.json({ error: `${f.name} exceeds the 200 MB limit.` }, { status: 400 });
    }
  }

  const title = String(form.get("title") ?? "").trim() || files[0].name;
  const draft = parseQuoteDraft(form.get("config"));
  const estimate = draft ? priceQuote({ ...draft.config, stats: draft.stats, placement: draft.placement }) : null;
  const trackingToken = randomBytes(12).toString("hex");

  const orderId = await createGuestOrder({
    title,
    material,
    notes,
    config: draft && estimate ? JSON.stringify({ ...draft, estimate }) : null,
    quoteAmount: estimate ? money(estimate.total) : null,
    trackingToken,
    customerName,
    customerPhone,
    customerEmail,
    deliveryAddress,
    paymentMethod: paymentMethod === "pay_now" ? "pay_now" : "pay_on_delivery",
  });

  for (const f of files) {
    const buf = Buffer.from(await f.arrayBuffer());
    const stored = await saveFile(f.name, buf);
    await addFile(orderId, null, f.name, stored.storageKey, stored.url, buf.length);
  }

  return NextResponse.json({ ok: true, orderId, trackingToken });
}
