"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { loadQuoteDraft } from "@/lib/quote-draft";
import { money } from "@/lib/pricing";

export function GuestCheckout({
  selectedFiles,
  totalCheckoutPrice = 0,
}: {
  selectedFiles: File[];
  totalCheckoutPrice?: number;
}) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"pay_on_delivery" | "pay_now">("pay_on_delivery");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (selectedFiles.length === 0) {
      setError("Please upload your 3D model file in the viewer above first.");
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("customerName", customerName);
      form.append("customerPhone", customerPhone);
      if (customerEmail) form.append("customerEmail", customerEmail);
      if (deliveryAddress) form.append("deliveryAddress", deliveryAddress);
      form.append("paymentMethod", paymentMethod);
      if (notes) form.append("notes", notes);

      const draft = loadQuoteDraft();
      if (draft) {
        form.append("material", draft.config.material);
        form.append("config", JSON.stringify(draft));
      }

      for (const f of selectedFiles) {
        form.append("files", f);
      }

      const res = await fetch("/api/guest-orders", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit order.");
        setSubmitting(false);
        return;
      }

      const whatsappMsg = encodeURIComponent(
        `Hi! I just submitted Order #${data.orderId} (Track ID: ${data.trackingToken})${
          totalCheckoutPrice > 0 ? ` — Est. Total: ${money(totalCheckoutPrice)}` : ""
        }.`
      );
      window.location.href = `https://wa.me/233548581287?text=${whatsappMsg}`;
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-10 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-semibold tracking-tight text-neutral-950">Place your order</h2>
      <p className="mt-1 text-sm text-neutral-600">
        No account needed. Attach your file, choose payment, and get an instant tracking link.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-neutral-700">Full name *</label>
          <input
            type="text"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Kwame Mensah"
            className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 outline-none focus:border-neutral-950"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-700">WhatsApp Number *</label>
          <input
            type="tel"
            required
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="024 000 0000"
            className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 outline-none focus:border-neutral-950"
          />
          <p className="mt-1 text-xs text-neutral-500">We&apos;ll text you on WhatsApp with order updates.</p>
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-700">Email (optional)</label>
          <input
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 outline-none focus:border-neutral-950"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-700">Payment method</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as "pay_on_delivery" | "pay_now")}
            className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 outline-none focus:border-neutral-950"
          >
            <option value="pay_on_delivery">Pay on delivery</option>
            <option value="pay_now">Pay now (Mobile Money / Card)</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-neutral-700">Delivery address or Pickup</label>
          <input
            type="text"
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="e.g. East Legon, Accra — or Pickup"
            className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 outline-none focus:border-neutral-950"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-neutral-700">Notes (optional)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any special instructions, tolerances, or colour requests..."
            className="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 outline-none focus:border-neutral-950"
          />
        </div>

        {error && (
          <p className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5 sm:col-span-2">
          <div>
            <p className="text-xs uppercase tracking-wider text-neutral-500">Total Checkout Price</p>
            <p className="mt-0.5 text-2xl font-semibold text-neutral-950">
              {totalCheckoutPrice > 0 ? money(totalCheckoutPrice) : "—"}
            </p>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-12 w-full items-center justify-center rounded-full bg-neutral-950 px-8 text-sm font-medium text-white shadow-sm transition hover:bg-neutral-800 disabled:opacity-50 sm:w-auto"
          >
            {submitting ? "Submitting order..." : "Submit order & Chat on WhatsApp"}
          </button>
        </div>
      </form>
    </section>
  );
}
