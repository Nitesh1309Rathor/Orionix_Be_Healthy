// Storefront configuration: edit these lists to change the current curated content.
// Product prices, stock and full descriptions continue to come from the backend.
import { Moon, Sparkles, Sun, Sunset } from "lucide-react";

export const storefrontCategories = [
  {
    name: "Pain & comfort",
    slug: "pain-and-comfort",
    description: "Stick-on patches and everyday comfort care.",
    images: ["knee.webp", "migraine.webp", "heat.webp"],
  },
  {
    name: "Skincare",
    slug: "skincare",
    description: "Everyday care for your skin.",
    images: ["under-eye.webp", "mask.webp", "nail.webp"],
  },
  {
    name: "Nasal & sleep",
    slug: "nasal-and-sleep",
    description: "Essentials for your routine.",
    images: ["nasal.webp", "nasal-kit.webp"],
  },
  {
    name: "Body & wardrobe",
    slug: "body-and-wardrobe",
    description: "Simple daily essentials.",
    images: ["sweat.webp", "tape.webp"],
  },
];

export const concerns = [
  { label: "Knee pain", slug: "knee-pain", terms: ["knee"] },
  { label: "Migraine", slug: "migraine", terms: ["migraine", "headache"] },
  { label: "Acne", slug: "acne", terms: ["acne", "pimple"] },
  { label: "Under-eye", slug: "under-eye", terms: ["under-eye", "under eye"] },
  { label: "Snoring", slug: "snoring", terms: ["nasal", "dilator"] },
  { label: "Sweat", slug: "sweat", terms: ["sweat", "underarm"] },
  { label: "Tired feet", slug: "tired-feet", terms: ["foot", "feet"] },
];

export const catalogueNames: Record<string, string> = {
  "knee-support-patch": "Knee patch",
  "cooling-migraine-forehead-patch": "Migraine patch",
  "acne-pimple-patch": "Pimple patch",
  "collagen-under-eye-patches": "Under-eye patches",
  "nasal-strips": "Nasal strips",
  "underarm-sweat-pads": "Underarm sweat pads",
  "thermal-heating-patch": "Heating patch",
  "cooling-gel-migraine-cap": "Cooling migraine cap",
  "leg-comfort-patch": "Leg comfort patch",
  "charcoal-clay-sheet-mask": "Cleansing sheet mask",
  "tea-tree-nail-patch": "Nail patch",
  "magnetic-nasal-dilator-kit": "Nasal dilator kit",
  "bamboo-charcoal-foot-pads": "Foot pads",
  "clothing-tape": "Clothing tape",
};

export const galleryOrder = [
  "knee-support-patch",
  "cooling-migraine-forehead-patch",
  "acne-pimple-patch",
  "nasal-strips",
  "underarm-sweat-pads",
  "thermal-heating-patch",
  "bamboo-charcoal-foot-pads",
  "magnetic-nasal-dilator-kit",
  "clothing-tape",
  "collagen-under-eye-patches",
  "leg-comfort-patch",
  "tea-tree-nail-patch",
  "cooling-gel-migraine-cap",
  "charcoal-clay-sheet-mask",
];

export const materials = [
  {
    name: "Hydrogel",
    description: "A soft, water-rich gel layer.",
    image: "material-hydrogel.webp",
  },
  {
    name: "Hydrocolloid",
    description: "A thin, gel-forming patch material.",
    image: "material-hydrocolloid.webp",
  },
  {
    name: "Self-heating layer",
    description: "A warming layer in selected patches.",
    image: "material-heating.webp",
  },
  {
    name: "Bamboo charcoal and ginger",
    description: "Ingredients in selected foot pads.",
    image: "material-foot.webp",
  },
  {
    name: "Charcoal and kaolin clay",
    description: "Ingredients in selected sheet masks.",
    image: "material-charcoal.webp",
  },
  {
    name: "Silicone",
    description: "A soft, reusable material.",
    image: "material-silicone.webp",
  },
];

export const moments = [
  {
    time: "Morning",
    title: "Getting dressed",
    detail: "A little extra confidence as you get ready.",
    product: "Clothing tape",
    slug: "clothing-tape",
    image: "tape.webp",
    icon: Sun,
  },
  {
    time: "Afternoon",
    title: "A little time for yourself",
    detail: "A refreshing moment for your under-eyes.",
    product: "Under-eye patches",
    slug: "collagen-under-eye-patches",
    image: "under-eye.webp",
    icon: Sparkles,
  },
  {
    time: "Evening",
    title: "After the day",
    detail: "Make time to unwind after a long day.",
    product: "Heating patch",
    slug: "thermal-heating-patch",
    image: "heat.webp",
    icon: Sunset,
  },
  {
    time: "Night",
    title: "Before bed",
    detail: "Wind down with a simple bedtime routine.",
    product: "Nasal strips",
    slug: "nasal-strips",
    image: "nasal.webp",
    icon: Moon,
  },
];

// Update store contact details and FAQ answers here when your policies change.
export const contact = {
  companyName: "Orionix Be Healthy Private Limited",
  phone: "+91 96675 85266",
  phoneLink: "+919667585266",
  email: "healthyorionixbe@gmail.com",
  whatsappUrl: "https://wa.me/919667585266",
  hours: "24/7",
  address: "Uttam Nagar, Vikas Nagar, West Delhi, Delhi, New Delhi, 110059",
};

export const faqs = [
  {
    question: "How do I choose a product?",
    answer: "Browse the product details to find the option that suits your needs, and check the directions on the pack.",
  },
  { question: "Can I pay cash on delivery?", answer: "Yes, you can select cash on delivery at checkout." },
  { question: "How long does delivery take?", answer: "Delivery is free. Delivery times depend on your location and are being finalized." },
  { question: "What is the return policy?", answer: "Our return policy is being finalized. Please contact us before ordering if you have questions." },
  {
    question: "How do I use a patch?",
    answer:
      "Check the directions on your product pack. For stick-on patches, clean and dry the skin, remove the backing, and apply as directed. Follow the stated wear time.",
  },
  {
    question: "Are Orionix patches a medical treatment?",
    answer: "Orionix products are personal-care and comfort products, not medicines. If pain or a skin problem continues, consult a doctor.",
  },
  { question: "How do I reach Orionix?", answer: "", showContact: true },
  { question: "Can I place an order yet?", answer: "Yes. Sign in or create an account to place a cash-on-delivery order. Online payment will be added later." },
];

// Homepage copy and imagery.
export const hero = {
  titleFirst: "Feel better, one",
  titleSecond: "patch at a time.",
  description: "Stick-on patches and everyday personal care for knees, headaches, skin and sleep.",
  image: "/reference/hero-knee.webp",
  imageAlt: "Orionix knee patch pack",
  watermark: "patch",
  badges: ["Knee care", "Butterfly shape", "Everyday comfort"],
  benefits: ["Everyday care", "Easy to explore", "Shop the collection"],
};

export const patchSteps = [
  { number: "01", title: "Peel", description: "Open the pack and peel off the backing film." },
  { number: "02", title: "Stick", description: "Apply the patch as directed on the pack." },
  { number: "03", title: "Wear", description: "Follow the wear time and instructions on your pack." },
];

export const coolingBanner = {
  image: "/reference/cooling-banner.webp",
  imageAlt: "Ice, mint and a green towel",
  titleFirst: "Cool, when your head",
  titleSecond: "needs a break.",
  description: "Explore cooling products for moments when you need a little comfort.",
};

export const dayFeature = {
  slug: "knee-support-patch",
  image: "/reference/hero-knee.webp",
  caption: "Made for everyday moments",
  title: "Comfort that fits your day.",
  linkLabel: "Explore knee care",
};
