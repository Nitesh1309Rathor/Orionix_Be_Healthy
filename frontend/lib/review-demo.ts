import type { CustomerReview } from "@/lib/types";

// Layout previews using the supplied images. These are never real testimonials.
const examples = [
  ["Vikramaditya Singh", "Underarm Sweat Pads", "vikramaditya", 4, "2026-11-17", "The pads fit neatly inside my formal shirts. The small pack is convenient to keep in my work bag."],
  ["Rajesh Iyer", "Thermal Heating Patch", "rajesh", 4, "2026-10-26", "The patch was easy to position and stayed in place during my work day. The instructions were clear."],
  ["Natasha Roy", "Clothing Tape", "natasha", 5, "2026-10-30", "The tape was easy to apply to my outfit. I like how compact the roll is for travel."],
  ["Ananya Deshmukh", "Cooling Migraine Forehead Patch", "ananya", 5, "2026-10-30", "The cooling patch felt comfortable on my forehead and was simple to apply."],
  ["Gopalakrishnan Nair", "Leg Comfort Patch", "gopalakrishnan", 4, "2026-11-11", "The patch was easy to place on my calf. I appreciated the straightforward application steps."],
  ["Shalini Saxena", "Bamboo Charcoal Foot Pads", "shalini", 4, "2026-11-05", "The foot pads were easy to apply before bed. I liked the individual packaging."],
] as const;

export const demoReviews: CustomerReview[] = examples.map(([authorName, productName, image, rating, date, body]) => ({
  id: `demo-${image}`, sampleKey: `photo-preview-${image}`, authorName, productName, rating, body,
  reviewedAt: `${date}T12:00:00.000Z`, photoUrl: `/review-demo/${image}.webp`,
}));

// Older demo seeds used product packshots. Show the supplied photo preview
// for those untouched examples until the admin replaces or removes them.
const legacyNames = ["Aarav S.", "Meera R.", "Kabir M.", "Nisha P.", "Rohan D.", "Anika V."];
export function reviewPreview(reviews: CustomerReview[], total: number): CustomerReview[] {
  if (reviews.length === legacyNames.length && total === reviews.length &&
      reviews.every((review, index) => review.authorName === legacyNames[index] &&
        review.sampleKey === `storefront-demo-${index + 1}` && review.photoUrl?.startsWith("/products/"))) {
    return demoReviews;
  }
  return reviews;
}
