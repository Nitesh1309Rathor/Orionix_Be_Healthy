import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ContactDetails } from "@/components/layout/ContactDetails";

export const metadata = { title: "Help & support | Orionix" };

export default function HelpSupportPage() {
  return <main className="container support-page">
    <Link href="/" className="order-back-link"><ArrowLeft size={16} /> Back to home</Link>
    <div className="information-heading"><span className="section-kicker">ORIONIX SUPPORT</span>
      <h1>Help & support</h1><p>Get in touch for help with an order, a product or your account.</p></div>
    <section className="support-panel"><h2>Contact us</h2><ContactDetails /></section>
    <section className="support-panel"><h2>Order and policy help</h2>
      <nav className="support-links" aria-label="Support resources">
        <Link href="/orders">My orders</Link><Link href="/return-policy">Return policy</Link>
        <Link href="/shipping-policy">Shipping policy</Link><Link href="/#questions">Frequently asked questions</Link>
      </nav>
    </section>
  </main>;
}
