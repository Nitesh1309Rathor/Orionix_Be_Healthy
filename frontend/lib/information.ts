type Section = { heading?: string; paragraphs?: string[]; bullets?: string[] };
export type InformationPage = { title: string; intro: string; sections: Section[] };

export const information: Record<string, InformationPage> = {
  about: {
    title: "About Orionix",
    intro: "Everyday care, made for real life.",
    sections: [
      { paragraphs: ["Orionix brings together personal care and comfort products for the small moments in your day. From patches and skincare to everyday essentials, our collection is made to fit into your routine.", "We believe looking after yourself should feel simple. Explore the range and find the products that work for you."] },
      { heading: "Get in touch", paragraphs: ["For questions about a product or an order, contact us at healthyorionixbe@gmail.com or call +91 96675 85266."] },
    ],
  },
  privacy: {
    title: "Privacy policy", intro: "How Orionix uses information provided through the store.",
    sections: [
      { heading: "Information we collect", paragraphs: ["We collect information you provide when creating an account, adding an address, or placing an order, such as your name, email address, phone number, delivery address and order details. The site uses cookies to maintain sessions and shopping bags."] },
      { heading: "How information is used", paragraphs: ["We use this information to operate your account, process and deliver orders, and respond to support requests. Delivery details may be shared with delivery partners as needed to fulfil an order."] },
      { heading: "Contact", paragraphs: ["For questions about your information, contact healthyorionixbe@gmail.com."] },
    ],
  },
  returns: {
    title: "Returns & cancellations", intro: "Information about cancelling an order and requesting a return.",
    sections: [
      { heading: "Cancellation", paragraphs: ["You can cancel a cash-on-delivery order from your account while it is pending or confirmed, before it is shipped. Once shipped, please contact us for help."] },
      { heading: "Returns and exchanges", paragraphs: ["Returns and exchanges apply to eligible products. The standard return window for most products is 3 days after delivery. Contact us at healthyorionixbe@gmail.com with your order number to discuss eligibility and the return process."], bullets: ["Products should be unused and in their original packaging with any tags in place.", "If pickup is not available at your location, you may need to ship the product back.", "Return or exchange charges may apply depending on the case."] },
    ],
  },
  shipping: {
    title: "Shipping policy", intro: "Delivery information for Orionix orders.",
    sections: [
      { heading: "Delivery", paragraphs: ["Delivery is free on Orionix orders. Orders placed Monday through Saturday are generally processed on the same or following business day and dispatched within two business days, subject to availability.", "Delivery timing depends on your location. For questions about your order, contact healthyorionixbe@gmail.com."] },
    ],
  },
  terms: {
    title: "Terms of service", intro: "Information about using the Orionix store.",
    sections: [
      { heading: "Using the store", paragraphs: ["Please use the website lawfully and provide accurate details when placing an order. Products are subject to availability and prices may change; the price shown when you place your order applies to that order."] },
      { heading: "Products and orders", paragraphs: ["Product images and colours may appear different on different screens. See our shipping and return policies for delivery, cancellation and return information."] },
      { heading: "Questions", paragraphs: ["Contact healthyorionixbe@gmail.com if you have questions about these terms or an order."] },
    ],
  },
};
