import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { ContactDetails } from "@/components/layout/ContactDetails";
import { contact } from "@/lib/storefront-config";

const informationLinks = [
  ["About us", "/about"], ["Privacy policy", "/privacy-policy"],
  ["Return policy", "/return-policy"], ["Shipping policy", "/shipping-policy"],
  ["Terms & conditions", "/terms"],
] as const;

const popularLinks = [
  ["Comfort patches", "/shop?category=pain-and-comfort"],
  ["Everyday skincare", "/shop?category=skincare"],
  ["Wardrobe accessories", "/shop?category=body-and-wardrobe"],
  ["Nasal supports", "/shop?category=nasal-and-sleep"],
  ["Cooling therapy", "/shop?concern=migraine"],
] as const;

export function Footer() {
  return <footer className="store-footer">
    <div className="container">
      <div className="store-footer-grid">
        <div className="store-footer-brand">
          <Link href="/" className="store-footer-logo" aria-label="Orionix home">
            <img src="/reference/orionix-wordmark.svg" alt="Orionix" />
          </Link>
          <h2>Orionix</h2>
          <p>Orionix offers trusted personal care and wellness essentials, from skincare solutions to comfort accessories. We help you look and feel your best every day.</p>
        </div>
        <nav className="store-footer-links" aria-label="Useful links">
          <h2>Useful links</h2>
          {informationLinks.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
          <Link href="/help-support">Help & support</Link>
        </nav>
        <div className="store-footer-contact">
          <h2>Contact us</h2>
          <p className="store-footer-company">{contact.companyName}</p>
          <ContactDetails />
        </div>
      </div>
      <div className="store-footer-popular">
        <strong>Explore the collection</strong>
        <Link href="/shop">All products</Link>
        {popularLinks.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
      </div>
    </div>
    <div className="store-footer-end"><div className="container">
      <span>© {new Date().getFullYear()} Orionix. All rights reserved.</span>
      <a href="#top"><ArrowUp size={16} /> Go to top</a>
    </div></div>
  </footer>;
}
