import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { InformationPage as Content } from "@/lib/information";

export function InformationPage({ content }: { content: Content }) {
  return <main className="container information-page">
    <Link href="/" className="order-back-link"><ArrowLeft size={16} /> Back to home</Link>
    <div className="information-heading"><span className="section-kicker">ORIONIX</span><h1>{content.title}</h1><p>{content.intro}</p></div>
    <div className="information-content">{content.sections.map((section, index) => <section key={index}>
      {section.heading && <h2>{section.heading}</h2>}
      {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      {section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
    </section>)}</div>
  </main>;
}
