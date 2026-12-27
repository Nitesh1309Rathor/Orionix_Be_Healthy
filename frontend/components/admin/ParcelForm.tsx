"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Parcel } from "@/lib/types";

export function ParcelForm({ busy, onCancel, onSubmit }: { busy: boolean; onCancel: () => void; onSubmit: (parcel: Parcel) => void }) {
  const [values, setValues] = useState<Record<keyof Parcel, string>>({ weightKg: "", lengthCm: "", breadthCm: "", heightCm: "" });
  const fields: [keyof Parcel, string][] = [
    ["weightKg", "Packed weight (kg)"],
    ["lengthCm", "Length (cm)"],
    ["breadthCm", "Breadth (cm)"],
    ["heightCm", "Height (cm)"],
  ];
  return (
    <form
      className="admin-parcel-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          weightKg: Number(values.weightKg),
          lengthCm: Number(values.lengthCm),
          breadthCm: Number(values.breadthCm),
          heightCm: Number(values.heightCm),
        });
      }}
    >
      <h3>Confirm parcel details</h3>
      <p>Enter the dimensions and weight of the complete packed order. Booking can charge your Shiprocket wallet.</p>
      <div className="admin-parcel-fields">
        {fields.map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type="number"
              min="0.001"
              max="1000"
              step="any"
              required
              value={values[key]}
              onChange={(event) => setValues((previous) => ({ ...previous, [key]: event.target.value }))}
            />
          </label>
        ))}
      </div>
      <div className="admin-order-actions">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving..." : "Confirm and book delivery"}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
