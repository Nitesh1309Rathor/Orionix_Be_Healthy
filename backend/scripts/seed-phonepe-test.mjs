// Local-only fixtures. Never run against a shared or production database.
const url = new URL(process.env.DATABASE_URL || "postgresql://invalid/invalid");
if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== "5432" || url.pathname !== "/orionix_phonepe_test") {
  throw new Error("Set DATABASE_URL to the local orionix_phonepe_test database on port 5432.");
}
const { default: prisma } = await import("../dist/lib/prisma.js");
const { hashPassword } = await import("../dist/services/Auth/auth.service.js");
const password = "PhonePeLocalTest123!";
try {
  const [database] = await prisma.$queryRaw`SELECT current_database() AS name`;
  if (database.name !== "orionix_phonepe_test") throw new Error("Unexpected database.");
  const passwordHash = await hashPassword(password);
  for (const [email, name, role] of [
    ["customer@phonepe.test", "PhonePe Test Customer", "CUSTOMER"],
    ["admin@phonepe.test", "PhonePe Test Admin", "ADMIN"],
  ]) {
    const user = await prisma.user.upsert({ where: { email }, update: {},
      create: { email, name, role, passwordHash, emailVerifiedAt: new Date() } });
    if (role === "CUSTOMER" && !await prisma.address.findFirst({ where: { userId: user.id } })) {
      await prisma.address.create({ data: { userId: user.id, fullName: name, phone: "9999999999",
        line1: "123 Test Street", city: "New Delhi", state: "Delhi", postalCode: "110059", country: "India" } });
    }
  }
  const category = await prisma.category.findFirst({ orderBy: { id: "asc" } });
  const image = await prisma.productImage.findFirst({ orderBy: { id: "asc" } });
  await prisma.product.upsert({ where: { slug: "phonepe-sandbox-test" }, update: {},
    create: { name: "PhonePe Sandbox Test Product", slug: "phonepe-sandbox-test", sku: "PHONEPE-TEST",
      pricePaise: 44900, compareAtPaise: 69900, stock: 10, isActive: true, categoryId: category?.id,
      description: "Local sandbox payment testing only.",
      ...(image ? { images: { create: { url: image.url, altText: "Test product" } } } : {}) } });
  console.log("Local PhonePe test accounts and product are ready.");
} finally { await prisma.$disconnect(); }
