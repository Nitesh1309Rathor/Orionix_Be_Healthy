import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import {
  CoolingBanner,
  DaySection,
  MaterialsSection,
} from "@/components/landing/StorySections";
import { ConcernFinder } from "@/components/landing/ConcernFinder";
import { Categories } from "@/components/landing/Categories";
import { FeaturedProducts } from "@/components/landing/FeaturedProducts";
import { ProductGallery } from "@/components/landing/ProductGallery";
import { CustomerReviews } from "@/components/reviews/CustomerReviews";
import { contact, faqs, hero, patchSteps } from "@/lib/storefront-config";
import { buttonVariants } from "@/components/ui/button";

export function LandingPage() {
  return (
    <main>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <h1>
              {hero.titleFirst}
              <br className="hero-break" /> {hero.titleSecond}
            </h1>
            <p>
              {hero.description}
            </p>
            <div className="hero-buttons">
              <Link className={buttonVariants({ size: "lg" })} href="/shop">
                Shop all products <ArrowRight size={17} />
              </Link>
              <Link
                className={buttonVariants({ variant: "outline", size: "lg" })}
                href="/#categories"
              >
                Explore categories
              </Link>
            </div>
            <div className="hero-foot">
              {hero.benefits.map((benefit) => (
                <span key={benefit}><Check size={16} /> {benefit}</span>
              ))}
            </div>
          </div>
          <div className="hero-art">
            <div className="hero-image-card">
              <span className="hero-watermark" aria-hidden="true">
                {hero.watermark}
              </span>
              <img
                src={hero.image}
                alt={hero.imageAlt}
              />
              <span className="hero-badge hero-badge-top">{hero.badges[0]}</span>
              <span className="hero-badge hero-badge-left">
                {hero.badges[1]}
              </span>
              <span className="hero-badge hero-badge-bottom">
                {hero.badges[2]}
              </span>
            </div>
          </div>
        </div>
      </section>
      <section className="section container" id="categories">
        <div className="section-heading">
          <div>
            <h2>Shop by category</h2>
          </div>
        </div>
        <Categories />
      </section>
      <ConcernFinder />
      <section className="section range-section">
        <div className="container range-container">
          <FeaturedProducts />
        </div>
      </section>
      <CoolingBanner />
      <ProductGallery />
      <section className="section container how-section">
        <div className="section-heading">
          <div>
            <h2>How a patch works</h2>
            <p>Always follow the directions on your product pack.</p>
          </div>
        </div>
        <div className="how-grid">
          {patchSteps.map((step) => (
            <article key={step.number}>
              <span>{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>
      <MaterialsSection />
      <DaySection />
      <CustomerReviews />
      <section className="section section-soft" id="questions">
        <div className="container">
          <div className="section-heading">
            <div>
              <h2>Questions before you order</h2>
            </div>
          </div>
          <div className="faq-list">
            {faqs.map((faq) => (
              <details key={faq.question}>
                <summary>{faq.question}</summary>
                {faq.showContact ? (
                  <p>Call <a href={`tel:${contact.phoneLink}`}>{contact.phone}</a> or email <a href={`mailto:${contact.email}`}>{contact.email}</a>.</p>
                ) : <p>{faq.answer}</p>}
              </details>
            ))}
          </div>
        </div>
      </section>
      <section className="bottom-cta">
        <div className="container bottom-cta-inner">
          <div>
            <h2>Not sure where to start?</h2>
            <p>
              Explore the range and find the right everyday essential for you.
            </p>
          </div>
          <Link
            href="/shop"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Shop all products <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}
