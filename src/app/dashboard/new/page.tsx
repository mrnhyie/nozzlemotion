import type { Metadata } from "next";
import { ModelConfigurator } from "@/components/model-configurator";

export const metadata: Metadata = { title: "New job" };

export const instant = false;

export default function NewJobPage() {
  return (
    <div>
      <h1 className="font-display text-2xl font-bold">Start a new job</h1>
      <p className="mb-8 mt-1 max-w-2xl text-sm text-ink-soft">
        Set the part on the plate, choose how it should be printed, and we quote against exactly what you configured.
      </p>
      <ModelConfigurator mode="job" />
    </div>
  );
}
