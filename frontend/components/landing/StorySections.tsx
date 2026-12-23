import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { coolingBanner, dayFeature, materials, moments } from "@/lib/storefront-config";
import { buttonVariants } from "@/components/ui/button";

export function CoolingBanner() {
  return (
    <section className="cooling-banner">
      <img
        src={coolingBanner.image}
        alt={coolingBanner.imageAlt}
      />
      <div className="container cooling-content">
        <h2>
          {coolingBanner.titleFirst}
          <br /> {coolingBanner.titleSecond}
        </h2>
        <p>
          {coolingBanner.description}
        </p>
        <Link href="/shop" className={buttonVariants({ size: "lg" })}>
          Explore products <ArrowRight size={16} />
        </Link>
      </div>
    </section>
  );
}

export function MaterialsSection() {
  return (
    <section className="section container materials-section">
      <div className="section-heading">
        <div>
          <h2>What our products are made of</h2>
          <p>Explore some of the materials used in personal care products.</p>
        </div>
      </div>
      <div className="materials-grid">
        {materials.map((material) => (
          <article className="material-card" key={material.name}>
            <img src={`/reference/${material.image}`} alt="" />
            <div>
              <h3>{material.name}</h3>
              <p>{material.description}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function DaySection() {
  return (
    <section className="section day-section">
      <div className="container day-grid">
        <div className="day-intro">
          <span className="day-eyebrow"><Sparkles size={15} aria-hidden="true" /> A little care, every day</span>
          <h2>A day with Orionix</h2>
          <p>
            Small things for the small moments of an ordinary day, from the
            morning rush to the last hour before sleep.
          </p>
          <Link className="day-feature" href={`/shop/${dayFeature.slug}`}>
            <img src={dayFeature.image} alt="" />
            <span className="day-feature-caption">
              <span>{dayFeature.caption}</span>
              <strong>{dayFeature.title}</strong>
              <span className="day-feature-link">{dayFeature.linkLabel} <ArrowRight size={16} aria-hidden="true" /></span>
            </span>
          </Link>
        </div>
        <div className="day-timeline" aria-label="Explore products throughout the day">
          {moments.map((moment) => (
            <article key={moment.time}>
              <Link href={`/shop/${moment.slug}`} className="day-moment-link">
                <div className="day-moment-icon"><moment.icon size={20} aria-hidden="true" /></div>
                <div className="day-moment-copy">
                  <span>{moment.time}</span>
                  <h3>{moment.title}</h3>
                  <p>{moment.detail}</p>
                  <span className="day-product-link">{moment.product} <ArrowRight size={14} aria-hidden="true" /></span>
                </div>
                <div className="day-moment-image"><img src={`/reference/${moment.image}`} alt="" /></div>
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
