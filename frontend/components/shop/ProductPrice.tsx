import { formatPrice } from "@/lib/api";

export function ProductPrice({
  pricePaise,
  compareAtPaise,
}: {
  pricePaise: number;
  compareAtPaise: number | null;
}) {
  const hasDiscount = compareAtPaise !== null && compareAtPaise > pricePaise;
  const discount = hasDiscount
    ? Math.round(((compareAtPaise - pricePaise) / compareAtPaise) * 100)
    : 0;

  return (
    <div className="price-row">
      <strong>{formatPrice(pricePaise)}</strong>
      {hasDiscount && (
        <>
          <del aria-label="Original price">{formatPrice(compareAtPaise)}</del>
          <span className="discount-badge">{discount}% off</span>
        </>
      )}
    </div>
  );
}
