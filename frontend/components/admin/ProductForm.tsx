"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { AdminProduct, AdminProductInput, Category } from "@/lib/types";

type ProductFormProps = {
  product: AdminProduct | null;
  categories: Category[];
  onSaved: () => Promise<void>;
  onCancel: () => void;
};

function rupees(paise: number | null | undefined) {
  return paise == null ? "" : (paise / 100).toFixed(2);
}

function parsePrice(value: string) {
  const trimmed = value.trim();
  if (!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(trimmed)) throw new Error("Enter a valid price in rupees, with up to two decimal places.");
  const [whole, decimal = ""] = trimmed.split(".");
  const result = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
  if (result > 2147483647) throw new Error("Price is too high.");
  return result;
}

const lines = (value: string) =>
  value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
const optional = (value: string) => value.trim() || null;

export function ProductForm({ product, categories, onSaved, onCancel }: ProductFormProps) {
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [category, setCategory] = useState(product?.category?.id ?? "");
  const [price, setPrice] = useState(rupees(product?.pricePaise));
  const [compareAt, setCompareAt] = useState(rupees(product?.compareAtPaise));
  const [stock, setStock] = useState(String(product?.stock ?? 0));
  const [active, setActive] = useState(product?.isActive ?? false);
  const [description, setDescription] = useState(product?.description ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [pack, setPack] = useState(product?.packDetails ?? "");
  const [features, setFeatures] = useState(product?.features.join("\n") ?? "");
  const [goodFor, setGoodFor] = useState(product?.goodFor.join("\n") ?? "");
  const [usage, setUsage] = useState(product?.usage ?? "");
  const [ingredients, setIngredients] = useState(product?.ingredients ?? "");
  const [origin, setOrigin] = useState(product?.countryOfOrigin ?? "");
  const [safety, setSafety] = useState(product?.safetyNote ?? "");
  const initialImages = product?.images.map((image) => image.url).join("\n") ?? "";
  const [images, setImages] = useState(initialImages);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const pricePaise = parsePrice(price);
      const compareAtPaise = compareAt.trim() ? parsePrice(compareAt) : null;
      if (compareAtPaise !== null && compareAtPaise < pricePaise) throw new Error("The original price must be at least the selling price.");
      if (!/^\d+$/.test(stock) || Number(stock) > 2147483647) throw new Error("Stock must be a whole number between 0 and 2,147,483,647.");
      const data: AdminProductInput = {
        name: name.trim(),
        slug: slug.trim(),
        categoryId: category || null,
        pricePaise,
        compareAtPaise,
        stock: Number(stock),
        isActive: active,
        description: optional(description),
        sku: optional(sku),
        brand: optional(brand),
        packDetails: optional(pack),
        features: lines(features),
        goodFor: lines(goodFor),
        usage: optional(usage),
        ingredients: optional(ingredients),
        countryOfOrigin: optional(origin),
        safetyNote: optional(safety),
      };
      if (!product || images !== initialImages) {
        data.images = lines(images).map((url, position) => ({ url, altText: null, position }));
      }
      if (product) await api.updateAdminProduct(product.slug, data);
      else await api.createAdminProduct(data);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this product.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      <div className="admin-form-title">
        <div>
          <h2>{product ? "Edit product" : "Add product"}</h2>
          <p>Set stock to 0 when the product is unavailable.</p>
        </div>
        <Button type="button" className="admin-text-button" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
      <div className="admin-form-grid">
        <label>
          Product name
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required />
        </label>
        <label>
          Slug
          <Input value={slug} onChange={(event) => setSlug(event.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} required />
          <small>Lowercase words separated by hyphens.</small>
        </label>
        <label>
          Category
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">No category</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          SKU
          <Input value={sku} onChange={(event) => setSku(event.target.value)} maxLength={100} />
        </label>
        <label>
          Selling price (₹)
          <Input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="349.00" required />
        </label>
        <label>
          Original price (₹)
          <Input inputMode="decimal" value={compareAt} onChange={(event) => setCompareAt(event.target.value)} placeholder="Optional" />
        </label>
        <label>
          Stock quantity
          <Input type="number" min="0" max="2147483647" step="1" value={stock} onChange={(event) => setStock(event.target.value)} required />
        </label>
        <label>
          Pack size
          <Input value={pack} onChange={(event) => setPack(event.target.value)} placeholder="10 patches" maxLength={5000} />
        </label>
        <label>
          Brand
          <Input value={brand} onChange={(event) => setBrand(event.target.value)} maxLength={5000} />
        </label>
        <label>
          Country of origin
          <Input value={origin} onChange={(event) => setOrigin(event.target.value)} maxLength={5000} />
        </label>
        <label className="admin-wide">
          Description
          <Textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} rows={3} />
        </label>
        <label>
          Features
          <Textarea value={features} onChange={(event) => setFeatures(event.target.value)} rows={4} />
          <small>One feature per line.</small>
        </label>
        <label>
          Good for
          <Textarea value={goodFor} onChange={(event) => setGoodFor(event.target.value)} rows={4} />
          <small>One use per line.</small>
        </label>
        <label>
          How to use
          <Textarea value={usage} onChange={(event) => setUsage(event.target.value)} maxLength={5000} rows={4} />
        </label>
        <label>
          Ingredients / material
          <Textarea value={ingredients} onChange={(event) => setIngredients(event.target.value)} maxLength={5000} rows={4} />
        </label>
        <label className="admin-wide">
          Safety note
          <Textarea value={safety} onChange={(event) => setSafety(event.target.value)} maxLength={5000} rows={3} />
        </label>
        <label className="admin-wide">
          Image URLs
          <Textarea value={images} onChange={(event) => setImages(event.target.value)} rows={3} />
          <small>One HTTP(S) URL or local /products/.../*.webp path per line. Editing this list replaces the existing image metadata.</small>
        </label>
      </div>
      <label className="admin-checkbox">
        <Input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Visible in the shop
      </label>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      <div className="admin-form-actions">
        <Button className="admin-primary" type="submit" disabled={busy}>
          {busy ? "Saving..." : "Save product"}
        </Button>
        <Button className="admin-secondary" type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
