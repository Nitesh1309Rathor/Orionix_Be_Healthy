import { contact } from "@/lib/storefront-config";

export function ContactDetails() {
  return <dl className="contact-details">
    <div><dt>Call</dt><dd><a href={`tel:${contact.phoneLink}`}>{contact.phone}</a></dd></div>
    <div><dt>WhatsApp</dt><dd><a href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">{contact.phone}</a></dd></div>
    <div><dt>Support hours</dt><dd>{contact.hours}</dd></div>
    <div><dt>Email</dt><dd><a href={`mailto:${contact.email}`}>{contact.email}</a></dd></div>
    <div><dt>Address</dt><dd>{contact.address}</dd></div>
  </dl>;
}
