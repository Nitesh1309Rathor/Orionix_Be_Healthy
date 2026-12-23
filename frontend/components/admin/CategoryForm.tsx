"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { Category } from "@/lib/types";

export function CategoryForm({ category, onSaved, onCancel }: { category: Category | null; onSaved: () => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const data = { name: name.trim(), slug: slug.trim(), description: description.trim() || null };
      if (category) await api.updateAdminCategory(category.slug, data);
      else await api.createAdminCategory(data);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save category.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      <div className="admin-form-title">
        <div>
          <h2>{category ? "Edit category" : "Add category"}</h2>
          <p>Categories appear in the shop filters.</p>
        </div>
        <Button type="button" className="admin-text-button" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
      <div className="admin-form-grid">
        <label>
          Category name
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required />
        </label>
        <label>
          Slug
          <Input value={slug} onChange={(event) => setSlug(event.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} required />
          <small>Changing the slug can affect existing links.</small>
        </label>
        <label className="admin-wide">
          Description
          <Textarea rows={3} maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
      </div>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      <div className="admin-form-actions">
        <Button type="submit" className="admin-primary" disabled={busy}>
          {busy ? "Saving..." : "Save category"}
        </Button>
        <Button type="button" className="admin-secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
