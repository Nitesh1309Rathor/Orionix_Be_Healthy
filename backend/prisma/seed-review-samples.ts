import prisma from "../src/lib/prisma.js";

// Fictional examples for checking the storefront layout. These remain labelled
// as samples even if edited in the dashboard.
const samples = [
  { name: "Vikramaditya Singh", product: "Underarm Sweat Pads", slug: "vikramaditya", rating: 4, date: "2026-11-17", body: "The pads fit neatly inside my formal shirts. The small pack is convenient to keep in my work bag." },
  { name: "Rajesh Iyer", product: "Thermal Heating Patch", slug: "rajesh", rating: 4, date: "2026-10-26", body: "The patch was easy to position and stayed in place during my work day. The instructions were clear." },
  { name: "Natasha Roy", product: "Clothing Tape", slug: "natasha", rating: 5, date: "2026-10-30", body: "The tape was easy to apply to my outfit. I like how compact the roll is for travel." },
  { name: "Ananya Deshmukh", product: "Cooling Migraine Forehead Patch", slug: "ananya", rating: 5, date: "2026-10-30", body: "The cooling patch felt comfortable on my forehead and was simple to apply." },
  { name: "Gopalakrishnan Nair", product: "Leg Comfort Patch", slug: "gopalakrishnan", rating: 4, date: "2026-11-11", body: "The patch was easy to place on my calf. I appreciated the straightforward application steps." },
  { name: "Shalini Saxena", product: "Bamboo Charcoal Foot Pads", slug: "shalini", rating: 4, date: "2026-11-05", body: "The foot pads were easy to apply before bed. I liked the individual packaging." },
];

try {
  for (const [index, sample] of samples.entries()) {
    const sampleKey = `storefront-demo-${index + 1}`;
    await prisma.customerReview.upsert({
      where: { sampleKey },
      update: {},
      create: {
        sampleKey, authorName: sample.name, productName: sample.product,
        body: sample.body, rating: sample.rating,
        reviewedAt: new Date(`${sample.date}T12:00:00.000Z`),
        photoUrl: `/review-demo/${sample.slug}.webp`, published: true,
      },
    });
  }
  console.log("Added six labelled sample reviews. Remove them from Admin → Reviews before launch.");
} finally {
  await prisma.$disconnect();
}
