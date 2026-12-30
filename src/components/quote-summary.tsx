import { COLORS, FINISHINGS, INFILLS, MATERIALS, PRINTER, QUALITIES, money } from "@/lib/pricing";
import { parseStoredQuote } from "@/lib/quote-draft";

const labelOf = <T extends { id: string; label: string }>(list: T[], id: string) => list.find((x) => x.id === id)?.label ?? id;
const round1 = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);

export function QuoteSummary({ raw, viewer = "client" }: { raw: string | null; viewer?: "client" | "admin" }) {
  const quote = parseStoredQuote(raw);
  if (!quote) return null;
  const { config, estimate, stats, transform, placement } = quote;
  const moved = placement.x !== 0 || placement.z !== 0;
  const lifted = placement.y > 0.5;
  const tilted = transform.rotationX !== 0 || transform.rotationY !== 0 || transform.rotationZ !== 0;
  const resized = transform.scale !== 100 || transform.unit === "inch";

  const rows: [string, string][] = [
    ["Part size", `${round1(stats.width)} × ${round1(stats.depth)} × ${round1(stats.height)} mm`],
    ["On the plate", moved ? `${round1(placement.x)}, ${round1(placement.z)} mm from centre` : "Centred"],
    ["Above the bed", lifted ? `${round1(placement.y)} mm` : "Resting on it"],
    ["Orientation", tilted ? `${transform.rotationX}° / ${transform.rotationY}° / ${transform.rotationZ}°` : "As modelled"],
    ["Plastic used", `${round1(estimate.grams)} g`],
    ["Machine time", `${estimate.hours.toFixed(2)} h`],
    ["Triangles", stats.triangles.toLocaleString()],
    ["Scale", resized ? `${transform.scale}%${transform.unit === "inch" ? " · inch file" : ""}` : "100%"],
    ["Material", labelOf(MATERIALS, config.material)],
    ["Quality", labelOf(QUALITIES, config.quality)],
    ["Infill", labelOf(INFILLS, config.infill)],
    ["Colour", labelOf(COLORS, config.color)],
    ["Finishing", labelOf(FINISHINGS, config.finishing)],
    ["Quantity", `×${config.quantity}`],
    ["Support material", config.support ? "yes" : "no"],
    ["Rush order", config.rush ? "yes" : "no"],
  ];

  const costs: [string, number][] = [
    ["Material", estimate.materialCost],
    ["Machine time", estimate.machineCost],
    ["Setup", estimate.setupCost],
    ...(estimate.supportCost ? ([["Support", estimate.supportCost]] as [string, number][]) : []),
    ...(estimate.finishingCost ? ([["Finishing", estimate.finishingCost]] as [string, number][]) : []),
    ...(estimate.rushCost ? ([["Rush multiplier", estimate.rushCost]] as [string, number][]) : []),
  ];

  return (
    <section className="rounded-xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-bold">Configurator quote</h2>
        <p className="font-display text-2xl font-bold text-brand">{money(estimate.total)}</p>
      </div>
      <p className="mt-1 text-xs text-ink-soft">
        Estimated delivery {estimate.deliveryDate} · {PRINTER.label} · {estimate.fits ? "fits one plate" : "does not fit the plate as oriented"}
      </p>

      <dl className="mt-5 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([key, value]) => (
          <div key={key} className="flex items-baseline justify-between gap-3 border-b border-line/60 pb-1.5">
            <dt className="text-ink-soft">{key}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <table className="mt-5 w-full text-sm">
        <tbody>
          {costs.map(([key, value]) => (
            <tr key={key}>
              <td className="py-1 text-ink-soft">{key}</td>
              <td className="py-1 text-right tabular-nums">{money(value)}</td>
            </tr>
          ))}
          <tr className="border-t border-line">
            <td className="py-2 font-bold">Total</td>
            <td className="py-2 text-right font-display text-lg font-bold text-brand">{money(estimate.total)}</td>
          </tr>
        </tbody>
      </table>

      {estimate.warnings.length > 0 && (
        <ul className="mt-4 space-y-1.5 rounded-lg bg-mist px-4 py-3 text-xs leading-5 text-ink-soft">
          {estimate.warnings.map((w) => (
            <li key={w}>• {w}</li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs leading-5 text-ink-soft">
        {viewer === "admin"
          ? "Generated from the customer's own mesh and our standard rates. Confirm or change the quote below — nothing is charged until they approve it in chat."
          : "Generated from your own mesh and our standard rates. A person checks the file before printing and confirms the final price with you."}
      </p>
    </section>
  );
}
