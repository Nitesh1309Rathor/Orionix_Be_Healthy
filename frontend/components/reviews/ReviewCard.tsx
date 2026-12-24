"use client";

import { useEffect, useRef, useState } from "react";
import { Star, X } from "lucide-react";
import type { CustomerReview } from "@/lib/types";

export function ReviewStars({ rating }: { rating: number }) {
  return <span className="review-stars" aria-label={`${rating} out of 5 stars`} role="img">
    {Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill={index < rating ? "currentColor" : "none"} aria-hidden="true" />)}
  </span>;
}

function reviewDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(date));
}

export function ReviewCard({ review }: { review: CustomerReview }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    if (!open && element?.open) element.close();
  }, [open]);

  return <article className="review-card">
    {review.photoUrl && <div className="review-photo"><img src={review.photoUrl} alt={review.sampleKey ? "Illustrative review image" : `Photo shared with ${review.authorName}'s review`} loading="lazy" /></div>}
    <div className="review-card-copy">
      <h3>{review.authorName}</h3>
      <div className="review-meta"><ReviewStars rating={review.rating} /><time dateTime={review.reviewedAt}>{reviewDate(review.reviewedAt)}</time></div>
      {review.productName && <p className="review-product">{review.productName}</p>}
      <p className="review-excerpt">{review.body}</p>
      <button type="button" className="review-read" onClick={() => setOpen(true)}>Read full review</button>
    </div>
    <dialog ref={dialog} className="review-dialog" onClose={() => setOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }} aria-label={`Review by ${review.authorName}`}>
      <button type="button" className="review-close" aria-label="Close review" onClick={() => setOpen(false)}><X size={20} /></button>
      {review.photoUrl && <img className="review-dialog-photo" src={review.photoUrl} alt={review.sampleKey ? "Illustrative review image" : "Customer review photo"} />}
      <h2>{review.authorName}</h2>
      <div className="review-meta"><ReviewStars rating={review.rating} /><time dateTime={review.reviewedAt}>{reviewDate(review.reviewedAt)}</time></div>
      {review.productName && <p className="review-product">{review.productName}</p>}
      <p className="review-full-text">{review.body}</p>
    </dialog>
  </article>;
}
