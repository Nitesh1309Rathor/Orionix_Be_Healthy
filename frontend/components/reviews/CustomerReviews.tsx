"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/api";
import type { CustomerReview } from "@/lib/types";
import { ReviewCard } from "@/components/reviews/ReviewCard";

export function CustomerReviews() {
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [perPage, setPerPage] = useState(3);
  const [page, setPage] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const carousel = useRef<HTMLDivElement>(null);
  const pages = Math.max(1, Math.ceil(reviews.length / perPage));
  const current = Math.min(page, pages - 1);

  useEffect(() => {
    let active = true;
    api.reviews(1, 12).then((data) => { if (active) setReviews(data.reviews); })
      .catch(() => { if (active) setReviews([]); });
    const resize = () => {
      const count = window.innerWidth <= 650 ? 1 : window.innerWidth <= 900 ? 2 : 3;
      setPerPage(count);
      setPage(0);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => { active = false; window.removeEventListener("resize", resize); };
  }, []);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(motion.matches);
    update();
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const element = carousel.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [reviews.length]);

  useEffect(() => {
    if (pages < 2 || reducedMotion || hovered || focused || !visible) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setPage((previous) => (previous + 1) % pages);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [pages, reducedMotion, hovered, focused, visible, current]);

  if (!reviews.length) return null;
  return <section className="customer-reviews section" aria-labelledby="customer-reviews-title">
    <div className="container">
      <div className="reviews-heading">
        <h2 id="customer-reviews-title">From our customers</h2>
        <p>Read what customers have shared about their Orionix experience.</p>
        <Link href="/reviews" className="review-view-all">View all reviews</Link>
      </div>
      <div ref={carousel} className="review-carousel" role="region" aria-roledescription="carousel" aria-label="Customer reviews"
        onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
        onPointerLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
        {pages > 1 && <button type="button" className="review-arrow" aria-label="Previous reviews" onClick={() => setPage((current + pages - 1) % pages)}><ChevronLeft size={20} /></button>}
        <div className="review-slide-viewport">
          <div className="review-slide-track" style={{ transform: `translateX(-${current * 100}%)` }} aria-live="off">
            {Array.from({ length: pages }, (_, index) => <div key={index} className="review-slide"
              inert={index !== current} aria-hidden={index !== current}>
              <div className="review-carousel-grid" style={{ gridTemplateColumns: `repeat(${perPage}, minmax(0, 1fr))` }}>
                {reviews.slice(index * perPage, (index + 1) * perPage).map((review) => <ReviewCard key={review.id} review={review} />)}
              </div>
            </div>)}
          </div>
        </div>
        {pages > 1 && <button type="button" className="review-arrow" aria-label="Next reviews" onClick={() => setPage((current + 1) % pages)}><ChevronRight size={20} /></button>}
      </div>
      {pages > 1 && <div className="review-controls">
        <div className="review-dots" aria-label="Review pages">
          {Array.from({ length: pages }, (_, index) => <button type="button" key={index} aria-label={`Review page ${index + 1}`} aria-current={current === index ? "true" : undefined} onClick={() => setPage(index)} />)}
        </div>
      </div>}
    </div>
  </section>;
}

export function AllCustomerReviews() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ reviews: CustomerReview[]; total: number } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    api.reviews(page, 12).then((result) => {
      if (active) setData(result);
    }).catch(() => {
      if (active) setError("Could not load reviews. Please try again.");
    });
    return () => { active = false; };
  }, [page]);
  return <main className="container reviews-page">
    <Link href="/" className="section-link">Back to home</Link>
    <div className="reviews-heading"><h1>Customer reviews</h1><p>Experiences shared by Orionix customers.</p></div>
    {error ? <p role="alert">{error}</p> : !data ? <p role="status">Loading reviews...</p> : data.reviews.length === 0 ? <p>No reviews have been published yet.</p> : <>
      <div className="reviews-all-grid">{data.reviews.map((review) => <ReviewCard key={review.id} review={review} />)}</div>
      <div className="review-pagination">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page} of {Math.ceil(data.total / 12)}</span>
        <button disabled={page * 12 >= data.total} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </>}
  </main>;
}
