"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ImagePlus, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, uploadReviewImage } from "@/lib/api";
import type { CustomerReview } from "@/lib/types";

export function AdminReviews() {
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [editing, setEditing] = useState<CustomerReview | "new" | null>(null);
  const [message, setMessage] = useState("Loading reviews...");
  const [busy, setBusy] = useState(false);

  async function load() {
    try { setReviews(await api.adminReviews()); setMessage(""); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not load reviews."); }
  }
  useEffect(() => { void load(); }, []);

  async function remove(review: CustomerReview) {
    if (!window.confirm(`Delete the review by ${review.authorName}?`)) return;
    setBusy(true);
    try { await api.deleteReview(review.id); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not delete review."); }
    finally { setBusy(false); }
  }
  if (editing) return <ReviewForm key={editing === "new" ? "new" : editing.id} review={editing === "new" ? null : editing}
    onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />;

  return <section className="dashboard-panel admin-review-panel">
    <div className="dashboard-panel-heading"><div><h2>Customer reviews</h2><p>Published customer reviews appear on the storefront. Seeded samples remain hidden.</p></div>
      <Button onClick={() => setEditing("new")}>Add review</Button></div>
    {message && <p role="status">{message} <button type="button" onClick={() => void load()}>Refresh</button></p>}
    {!message && reviews.length === 0 && <p>No reviews yet. Add a genuine customer review to get started.</p>}
    <div className="admin-review-list">{reviews.map((review) => <article key={review.id}>
      {review.photoUrl && <img src={review.photoUrl} alt="" />}
      <div><strong>{review.authorName}</strong><p>{review.rating}/5 · {review.published ? "Published" : "Draft"}{review.sampleKey ? " · Sample" : ""}</p></div>
      <div className="admin-review-buttons"><Button variant="outline" disabled={busy} onClick={() => setEditing(review)}>Edit</Button>
        <Button variant="outline" disabled={busy} onClick={() => void remove(review)}>Delete</Button></div>
    </article>)}</div>
  </section>;
}

function ReviewForm({ review, onCancel, onSaved }: { review: CustomerReview | null; onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState(review?.authorName ?? "");
  const [body, setBody] = useState(review?.body ?? "");
  const [rating, setRating] = useState(review?.rating ?? 5);
  const [product, setProduct] = useState(review?.productName ?? "");
  const [date, setDate] = useState(review?.reviewedAt.slice(0, 10) ?? new Date().toISOString().slice(0, 10));
  const [photoUrl, setPhotoUrl] = useState(review?.photoUrl ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [published, setPublished] = useState(review?.published ?? false);
  const [consent, setConsent] = useState(Boolean(review?.published));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (published && !consent)) return;
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setError("Choose a JPEG, PNG or WebP image up to 5 MB."); return;
    }
    setBusy(true); setError("");
    try {
      const url = file ? await uploadReviewImage(file) : photoUrl;
      setPhotoUrl(url); setFile(null);
      await api.saveReview({ authorName: name.trim(), body: body.trim(), rating, productName: product.trim() || null,
        reviewedAt: new Date(`${date}T12:00:00.000Z`).toISOString(), photoUrl: url, published }, review?.id);
      onSaved();
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save review."); }
    finally { setBusy(false); }
  }
  return <form className="dashboard-panel admin-review-form" onSubmit={(event) => void submit(event)}>
    <h2>{review ? "Edit review" : "Add customer review"}</h2>
    <label>Customer name<input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
    <label>Product name (optional)<input maxLength={160} value={product} onChange={(e) => setProduct(e.target.value)} /></label>
    <label>Rating<select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
      {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} stars</option>)}
    </select></label>
    <label>Review date<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
    <label>Review text<textarea required minLength={10} maxLength={3000} rows={5} value={body} onChange={(e) => setBody(e.target.value)} /></label>
    <ReviewPhotoPicker file={file} photoUrl={photoUrl} disabled={busy} onFile={setFile}
      onRemove={() => { if (file) setFile(null); else setPhotoUrl(null); }} />
    <label className="review-checkbox"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Publish on storefront</label>
    {published && <label className="review-checkbox"><input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I have permission to publish this genuine review and any photo.</label>}
    {error && <p role="alert" className="admin-error">{error}</p>}
    <div className="admin-review-buttons"><Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save review"}</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button></div>
  </form>;
}

function ReviewPhotoPicker({ file, photoUrl, disabled, onFile, onRemove }: {
  file: File | null; photoUrl: string | null; disabled: boolean;
  onFile: (file: File) => void; onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectFile(selected: FileList | null) {
    if (disabled || !selected?.length) return;
    if (selected.length !== 1 || !["image/jpeg", "image/png", "image/webp"].includes(selected[0].type) || selected[0].size > 5 * 1024 * 1024) {
      setError("Choose one JPEG, PNG or WebP image up to 5 MB.");
      return;
    }
    setError("");
    onFile(selected[0]);
  }

  const image = file ? preview : photoUrl;
  return <fieldset className="review-photo-picker">
    <legend>Customer photo <span>(optional)</span></legend>
    <div className={`review-photo-drop${dragging ? " is-dragging" : ""}`}
      onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files); }}>
      <span className="review-upload-icon" aria-hidden="true"><UploadCloud size={24} /></span>
      <strong>Drag and drop a photo here</strong>
      <span className="review-upload-hint">or choose one from your device</span>
      <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" disabled={disabled}
        onChange={(event) => { selectFile(event.target.files); event.target.value = ""; }} />
      <Button type="button" variant="outline" disabled={disabled} onClick={() => input.current?.click()}>
        <ImagePlus size={16} /> Choose photo
      </Button>
      <small>JPEG, PNG or WebP · Max 5 MB</small>
    </div>
    {image && <div className="review-upload-preview">
      <img src={image} alt="Review photo preview" />
      <span>{file ? file.name : "Current photo"}</span>
      <Button type="button" variant="outline" disabled={disabled} onClick={() => { setError(""); onRemove(); }}>Remove</Button>
    </div>}
    {error && <p role="alert" className="admin-error">{error}</p>}
  </fieldset>;
}
