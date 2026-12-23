import prisma from "../src/lib/prisma.js";

async function main() {
  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { slug: "test-knee-patch" } });
    if (!product) return "Test Knee Patch was not found; no changes made.";
    if (product.name !== "Test Knee Patch") {
      throw new Error("The product name does not match the expected test product; no changes made.");
    }
    const removedFromCarts = await tx.cartItem.deleteMany({ where: { productId: product.id } });
    await tx.product.delete({ where: { id: product.id } });
    return `Removed Test Knee Patch and its ${removedFromCarts.count} cart item(s).`;
  });
  console.log(result);
}

main().catch((error) => {
  console.error("Could not remove the test product:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
