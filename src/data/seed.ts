import type { AudienceId, CategoryId, StageId } from "@/config/store";
import type { Product, Review, Variant } from "./types";

/**
 * Demo catalogue: an everyday clothing store (Men / Women / Juniors).
 * `npm run setup` loads this into Postgres; the catalog layer reads it
 * directly until then. Product lines are fictional in-house labels.
 * Photos are from Unsplash (free licence) and were checked for brand logos.
 */

const u = (id: string) => `https://images.unsplash.com/photo-${id}`;

let skuCounter = 1000;
const v = (id: string, label: string, price: number, stock: number, weightGrams: number, compareAt?: number): Variant => ({
  id,
  label,
  sku: `KSK-${(skuCounter++).toString()}`,
  price,
  stock,
  weightGrams,
  compareAt,
});

const r = (id: string, author: string, rating: number, date: string, title: string, body: string): Review => ({
  id,
  author,
  rating,
  date,
  title,
  body,
});

const ADULT = ["XS", "S", "M", "L", "XL"];
const KIDS = ["3-4Y", "5-6Y", "7-8Y", "9-10Y"];

/** Deterministic, varied stock per size (some sizes run low or sell out). */
function stockFor(seed: number, i: number) {
  const n = (seed * 37 + i * 53) % 41;
  return n < 3 ? 0 : n < 7 ? n - 2 : n;
}

type Item = {
  id: string;
  slug: string;
  name: string;
  line: string;
  category: CategoryId;
  audience: AudienceId[];
  stages: StageId[];
  colour: string;
  swatch: string;
  photo: string;
  alt: string;
  price: number;
  compareAt?: number;
  grams: number;
  summary: string;
  description: string;
  details: string[];
  tags: string[];
  rating: number;
  reviewCount: number;
  popularity: number;
  createdAt: string;
  sizes?: string[];
  reviews?: Review[];
};

function item(x: Item): Product {
  const seed = Number(x.id.slice(1));
  const sizes = x.sizes ?? ADULT;
  return {
    id: x.id,
    slug: x.slug,
    name: x.name,
    brand: x.line,
    category: x.category,
    audience: x.audience,
    stages: x.stages,
    tags: x.tags,
    // "tshirt"/"tee" so searches without the hyphen still find T-shirts
    keywords: [x.colour.toLowerCase(), ...x.tags, ...(x.category === "tshirts" ? ["tshirt", "tee", "tees"] : [])],
    summary: x.summary,
    description: x.description,
    details: x.details,
    rating: x.rating,
    reviewCount: x.reviewCount,
    popularity: x.popularity,
    createdAt: x.createdAt,
    art: { kind: "box", color: x.swatch, accent: "#FFFFFF", panel: "#ECECEA", photo: u(x.photo), photoAlt: x.alt },
    optionName: "Size",
    variants: sizes.map((s, i) => v(`${x.id}-${s.toLowerCase()}`, s, x.price, stockFor(seed, i), x.grams, x.compareAt)),
    reviews: x.reviews ?? [],
  };
}

export const products: Product[] = [
  // ---------------- Men ----------------
  item({
    id: "p1", slug: "essential-crew-neck-tee-white", name: "Essential Crew Neck Tee", line: "Kiosk Basics",
    category: "tshirts", audience: ["men"], stages: ["essentials"], colour: "White", swatch: "#F4F4F2",
    photo: "1581655353564-df123a1eb820", alt: "A plain white crew neck T-shirt on a hanger against a concrete wall",
    price: 1499, grams: 180, tags: ["t-shirt", "crew neck", "cotton"],
    summary: "A clean, midweight cotton tee that keeps its shape wash after wash.",
    description: "Combed cotton jersey with a ribbed crew neck and a regular fit. Pre-shrunk, so the size you buy is the size it stays.",
    details: ["100% combed cotton, 180 gsm", "Regular fit", "Ribbed crew neck", "Machine wash 30°C"],
    rating: 4.7, reviewCount: 318, popularity: 98, createdAt: "2026-10-12",
    reviews: [
      r("r1", "Hamza K.", 5, "2026-11-02", "Bought three", "Thick enough not to be see-through, and it didn't shrink."),
      r("r2", "Owen P.", 4, "2026-10-21", "Good basic", "Fits true to size. Neck holds its shape."),
    ],
  }),
  item({
    id: "p2", slug: "heavyweight-crew-tee-white", name: "Heavyweight Crew Tee", line: "Kiosk Studio",
    category: "tshirts", audience: ["men"], stages: ["new"], colour: "White", swatch: "#FAFAF8",
    photo: "1592994238317-fcf75c5466fd", alt: "A man in a heavyweight white crew neck T-shirt",
    price: 1999, grams: 240, tags: ["t-shirt", "heavyweight", "boxy"],
    summary: "A dense 240 gsm tee with a slightly boxy cut and dropped shoulders.",
    description: "Structured heavyweight cotton that drapes rather than clings. Dropped shoulders and a slightly cropped body.",
    details: ["100% cotton, 240 gsm", "Boxy fit", "Dropped shoulders", "Machine wash 30°C"],
    rating: 4.8, reviewCount: 142, popularity: 94, createdAt: "2026-11-18",
  }),
  item({
    id: "p3", slug: "slub-cotton-tee-grey", name: "Slub Cotton Tee", line: "Kiosk Basics",
    category: "tshirts", audience: ["men"], stages: ["essentials"], colour: "Grey", swatch: "#8D9093",
    photo: "1552642986-ccb41e7059e7", alt: "A man in a grey slub cotton T-shirt",
    price: 1699, compareAt: 1999, grams: 170, tags: ["t-shirt", "slub", "v-neck"],
    summary: "Soft slub cotton with a lived-in texture and a relaxed neck.",
    description: "Slub yarn gives the fabric a subtle, uneven texture. Garment-dyed for a soft hand from day one.",
    details: ["100% slub cotton", "Regular fit", "Garment dyed", "Machine wash 30°C"],
    rating: 4.5, reviewCount: 96, popularity: 77, createdAt: "2026-08-30",
  }),
  item({
    id: "p4", slug: "classic-denim-jacket-light-wash", name: "Classic Denim Jacket, Light Wash", line: "Kiosk Denim",
    category: "outerwear", audience: ["men"], stages: ["essentials"], colour: "Light wash", swatch: "#9DB4CC",
    photo: "1516257984-b1b4d707412e", alt: "A man in a light wash denim jacket over a printed shirt",
    price: 5999, compareAt: 6999, grams: 780, tags: ["denim jacket", "jacket", "trucker"],
    summary: "The light-wash trucker that goes with everything you own.",
    description: "Rigid 12 oz denim that softens with wear. Two chest pockets, side hand pockets and adjustable waist tabs.",
    details: ["100% cotton denim, 12 oz", "Regular fit", "Button front", "Wash cold, inside out"],
    rating: 4.6, reviewCount: 204, popularity: 91, createdAt: "2026-09-14",
    reviews: [r("r3", "Danyal R.", 5, "2026-10-08", "Proper denim", "Heavy and stiff at first, perfect after a few wears.")],
  }),
  item({
    id: "p5", slug: "trucker-denim-jacket-mid-wash", name: "Trucker Denim Jacket, Mid Wash", line: "Kiosk Denim",
    category: "outerwear", audience: ["men"], stages: ["new"], colour: "Mid wash", swatch: "#3E5E86",
    photo: "1555583743-991174c11425", alt: "A man in a mid wash denim trucker jacket over a white tee",
    price: 6499, grams: 800, tags: ["denim jacket", "jacket", "trucker"],
    summary: "A classic trucker in a deep mid-blue wash.",
    description: "Washed for a broken-in look with natural fading at the seams. Fits over a hoodie.",
    details: ["100% cotton denim, 12 oz", "Regular fit", "Button front", "Wash cold, inside out"],
    rating: 4.7, reviewCount: 88, popularity: 89, createdAt: "2026-11-05",
  }),
  item({
    id: "p6", slug: "sherpa-collar-denim-jacket-black", name: "Sherpa Collar Denim Jacket", line: "Kiosk Denim",
    category: "outerwear", audience: ["men"], stages: ["new"], colour: "Washed black", swatch: "#2B2C2E",
    photo: "1549237511-bbe6a0979d6a", alt: "A man in a washed black denim jacket with a cream sherpa collar",
    price: 7999, grams: 1100, tags: ["denim jacket", "sherpa", "winter"],
    summary: "Washed black denim with a warm sherpa collar and lining.",
    description: "Fleece-lined body and sleeves with a cream sherpa collar. Warm enough for cold mornings without a coat.",
    details: ["Cotton denim shell", "Polyester sherpa lining", "Regular fit", "Wash cold, inside out"],
    rating: 4.8, reviewCount: 61, popularity: 86, createdAt: "2026-11-20",
  }),
  item({
    id: "p7", slug: "faux-leather-biker-jacket-black", name: "Faux Leather Biker Jacket", line: "Kiosk Studio",
    category: "outerwear", audience: ["men"], stages: ["limited"], colour: "Black", swatch: "#151515",
    photo: "1575608734989-c6fad46a3178", alt: "A man in a black faux leather jacket on a city street",
    price: 8999, grams: 1200, tags: ["leather jacket", "biker", "jacket"],
    summary: "A clean-lined zip jacket in soft, supple faux leather.",
    description: "Matte faux leather with a zip front, zip cuffs and a quilted lining. Limited run for this season.",
    details: ["Polyurethane shell, viscose lining", "Slim fit", "Zip front and cuffs", "Wipe clean"],
    rating: 4.6, reviewCount: 47, popularity: 84, createdAt: "2026-10-28",
  }),
  item({
    id: "p8", slug: "relaxed-pullover-hoodie-black", name: "Relaxed Pullover Hoodie, Black", line: "Kiosk Basics",
    category: "knitwear", audience: ["men"], stages: ["essentials"], colour: "Black", swatch: "#1C1C1D",
    photo: "1596075780750-81249df16d19", alt: "A man in a plain black pullover hoodie with arms crossed",
    price: 3999, grams: 560, tags: ["hoodie", "sweatshirt", "fleece"],
    summary: "Brushed-back fleece hoodie with a relaxed fit and a deep hood.",
    description: "Heavy brushed fleece, double-layer hood and a kangaroo pocket. No drawcords, so nothing to lose in the wash.",
    details: ["80% cotton, 20% polyester, 400 gsm", "Relaxed fit", "Double-layer hood", "Machine wash 30°C"],
    rating: 4.8, reviewCount: 276, popularity: 96, createdAt: "2026-09-25",
    reviews: [r("r4", "Bilal A.", 5, "2026-11-12", "Warmest one I own", "Thick, soft inside and the hood actually covers your head.")],
  }),
  item({
    id: "p9", slug: "relaxed-pullover-hoodie-stone", name: "Relaxed Pullover Hoodie, Stone", line: "Kiosk Basics",
    category: "knitwear", audience: ["men"], stages: ["essentials"], colour: "Stone", swatch: "#CBBBA6",
    photo: "1564557287817-3785e38ec1f5", alt: "A man in a stone coloured pullover hoodie leaning on a wall",
    price: 3999, compareAt: 4999, grams: 560, tags: ["hoodie", "sweatshirt", "fleece"],
    summary: "The same heavy hoodie in a warm stone colour.",
    description: "Heavy brushed fleece, double-layer hood and a kangaroo pocket. Garment dyed for a soft, slightly washed look.",
    details: ["80% cotton, 20% polyester, 400 gsm", "Relaxed fit", "Double-layer hood", "Machine wash 30°C"],
    rating: 4.7, reviewCount: 133, popularity: 90, createdAt: "2026-09-25",
  }),
  item({
    id: "p10", slug: "fleece-hoodie-mint", name: "Fleece Hoodie, Mint", line: "Kiosk Basics",
    category: "knitwear", audience: ["men"], stages: ["new"], colour: "Mint", swatch: "#A9D9D3",
    photo: "1617171594207-430a01a9da3f", alt: "A smiling man in a mint fleece hoodie and a hat",
    price: 3499, grams: 520, tags: ["hoodie", "sweatshirt", "colour"],
    summary: "A soft fleece hoodie in a fresh mint.",
    description: "Midweight fleece with drawcords, ribbed cuffs and hem. An easy way to add colour.",
    details: ["70% cotton, 30% polyester, 320 gsm", "Regular fit", "Drawcord hood", "Machine wash 30°C"],
    rating: 4.5, reviewCount: 52, popularity: 72, createdAt: "2026-11-10",
  }),
  item({
    id: "p11", slug: "textured-stripe-shirt-navy", name: "Textured Stripe Shirt, Navy", line: "Kiosk Studio",
    category: "shirts", audience: ["men"], stages: ["new"], colour: "Navy", swatch: "#1E2640",
    photo: "1621096029176-9dbb22a56808", alt: "A man in a navy textured stripe button-up shirt",
    price: 3499, grams: 300, tags: ["shirt", "button-up", "stripe"],
    summary: "A relaxed button-up in a tonal textured stripe.",
    description: "Woven with a raised tonal stripe for depth without pattern. Wear it buttoned or open over a tee.",
    details: ["100% cotton", "Relaxed fit", "Button front", "Machine wash 30°C"],
    rating: 4.6, reviewCount: 39, popularity: 80, createdAt: "2026-11-14",
  }),
  item({
    id: "p12", slug: "pique-polo-sky-blue", name: "Piqué Polo, Sky Blue", line: "Kiosk Basics",
    category: "shirts", audience: ["men"], stages: ["essentials"], colour: "Sky blue", swatch: "#B4C4DE",
    photo: "1775306413232-fecd45367613", alt: "A man in a sky blue piqué polo shirt and black jeans",
    price: 2499, grams: 230, tags: ["polo", "pique", "shirt"],
    summary: "A breathable cotton piqué polo with a clean collar.",
    description: "Classic piqué knit with a two-button placket and a collar that stays flat.",
    details: ["100% cotton piqué", "Regular fit", "Two-button placket", "Machine wash 30°C"],
    rating: 4.4, reviewCount: 71, popularity: 74, createdAt: "2026-07-19",
  }),

  // ---------------- Women ----------------
  item({
    id: "p13", slug: "wrap-blouse-black", name: "Wrap Blouse, Black", line: "Kiosk Studio",
    category: "shirts", audience: ["women"], stages: ["essentials"], colour: "Black", swatch: "#111111",
    photo: "1550759671-d20d06717608", alt: "A woman in a black wrap blouse",
    price: 2999, grams: 220, tags: ["blouse", "wrap", "top"],
    summary: "A fluid wrap blouse with soft shoulders and three-quarter sleeves.",
    description: "Lightweight crepe with a tie wrap front. Easy to dress up or down.",
    details: ["100% viscose crepe", "Relaxed fit", "Tie wrap front", "Hand wash cold"],
    rating: 4.5, reviewCount: 84, popularity: 82, createdAt: "2026-09-04",
  }),
  item({
    id: "p14", slug: "cropped-denim-jacket-light-wash", name: "Cropped Denim Jacket, Light Wash", line: "Kiosk Denim",
    category: "outerwear", audience: ["women"], stages: ["essentials"], colour: "Light wash", swatch: "#8FB0D3",
    photo: "1587155471946-9e8d4d1132fa", alt: "A woman in a light wash cropped denim jacket",
    price: 5499, grams: 650, tags: ["denim jacket", "cropped", "jacket"],
    summary: "A slightly cropped denim jacket that sits at the waist.",
    description: "Soft-washed cotton denim with chest pockets and a fitted waist. Pairs with high-rise jeans and dresses.",
    details: ["99% cotton, 1% elastane", "Cropped fit", "Button front", "Wash cold, inside out"],
    rating: 4.7, reviewCount: 158, popularity: 93, createdAt: "2026-09-12",
    reviews: [r("r5", "Ayesha K.", 5, "2026-10-30", "Perfect length", "Hits right at the waist. Soft from day one.")],
  }),
  item({
    id: "p15", slug: "oversized-denim-jacket-indigo", name: "Oversized Denim Jacket, Indigo", line: "Kiosk Denim",
    category: "outerwear", audience: ["women"], stages: ["new"], colour: "Indigo", swatch: "#2F5A7A",
    photo: "1711594106107-f73a34bfd693", alt: "A woman in an oversized indigo denim jacket and matching jeans",
    price: 5999, grams: 820, tags: ["denim jacket", "oversized", "jacket"],
    summary: "A roomy indigo jacket with dropped shoulders.",
    description: "Cut big through the body and sleeves. Wear it as a jacket or a heavy overshirt.",
    details: ["100% cotton denim", "Oversized fit", "Button front", "Wash cold, inside out"],
    rating: 4.6, reviewCount: 44, popularity: 85, createdAt: "2026-11-16",
  }),
  item({
    id: "p16", slug: "mid-rise-skinny-jeans-light-blue", name: "Mid-Rise Skinny Jeans, Light Blue", line: "Kiosk Denim",
    category: "denim", audience: ["women"], stages: ["essentials"], colour: "Light blue", swatch: "#9BB8D6",
    photo: "1475178626620-a4d074967452", alt: "A woman in light blue mid-rise skinny jeans and a white shirt",
    price: 3999, grams: 520, tags: ["jeans", "skinny", "stretch"],
    summary: "Stretch skinny jeans that hold their shape all day.",
    description: "High-recovery stretch denim that doesn't bag at the knees. Mid rise, five pockets.",
    details: ["92% cotton, 6% polyester, 2% elastane", "Skinny fit, mid rise", "Five pockets", "Wash cold, inside out"],
    rating: 4.4, reviewCount: 211, popularity: 88, createdAt: "2026-06-11",
  }),
  item({
    id: "p17", slug: "chunky-rib-sweater-grey", name: "Chunky Rib Sweater, Grey", line: "Kiosk Studio",
    category: "knitwear", audience: ["women"], stages: ["new"], colour: "Light grey", swatch: "#C9C7C2",
    photo: "1574201635302-388dd92a4c3f", alt: "A person in a chunky light grey rib knit sweater",
    price: 4499, grams: 600, tags: ["sweater", "knit", "jumper"],
    summary: "A heavy rib-knit sweater with long, slouchy sleeves.",
    description: "Thick wool-blend rib knit with dropped shoulders. Cosy and roomy.",
    details: ["50% wool, 50% acrylic", "Oversized fit", "Rib knit", "Hand wash cold"],
    rating: 4.7, reviewCount: 66, popularity: 87, createdAt: "2026-11-01",
  }),
  item({
    id: "p18", slug: "open-knit-cardigan-cream", name: "Open Knit Cardigan, Cream", line: "Kiosk Studio",
    category: "knitwear", audience: ["women"], stages: ["essentials"], colour: "Cream", swatch: "#EDE6D8",
    photo: "1587999882859-34b3f313df77", alt: "A woman in a cream open knit cardigan sitting in tall grass",
    price: 4499, compareAt: 5499, grams: 480, tags: ["cardigan", "knit"],
    summary: "A light, airy open-knit cardigan for layering.",
    description: "Loose open knit that layers over tees and dresses. Light enough for spring evenings.",
    details: ["100% cotton", "Relaxed fit", "Open front", "Hand wash cold"],
    rating: 4.5, reviewCount: 37, popularity: 70, createdAt: "2026-08-03",
  }),
  item({
    id: "p19", slug: "lace-bodice-midi-dress-black", name: "Lace Bodice Midi Dress", line: "Kiosk Studio",
    category: "dresses", audience: ["women"], stages: ["limited"], colour: "Black", swatch: "#121212",
    photo: "1599662875272-64de8289f6d8", alt: "A woman in a black midi dress with a lace bodice and long sleeves",
    price: 5999, grams: 450, tags: ["dress", "midi", "lace", "occasion"],
    summary: "A black midi dress with a lace bodice and a full pleated skirt.",
    description: "Sheer lace sleeves and bodice over a soft lining, with a fluid pleated skirt that moves when you walk.",
    details: ["Polyester lace and chiffon", "Fitted bodice, full skirt", "Back zip", "Hand wash cold"],
    rating: 4.8, reviewCount: 29, popularity: 79, createdAt: "2026-10-18",
  }),
  item({
    id: "p20", slug: "printed-belted-midi-dress", name: "Printed Belted Midi Dress", line: "Kiosk Studio",
    category: "dresses", audience: ["women"], stages: ["new"], colour: "Print", swatch: "#6F7A5C",
    photo: "1616313253719-c46514cddee1", alt: "A woman in a long-sleeved printed midi dress with a belt",
    price: 5499, grams: 400, tags: ["dress", "midi", "print"],
    summary: "A long-sleeved printed midi with a self belt.",
    description: "Small all-over print on a soft drapey fabric. The belt defines the waist; leave it off for a looser shape.",
    details: ["100% viscose", "Regular fit", "Self belt", "Hand wash cold"],
    rating: 4.6, reviewCount: 22, popularity: 76, createdAt: "2026-11-22",
  }),
  item({
    id: "p21", slug: "halter-jumpsuit-teal", name: "Halter Jumpsuit, Teal", line: "Kiosk Studio",
    category: "dresses", audience: ["women"], stages: ["essentials"], colour: "Teal", swatch: "#1F7A80",
    photo: "1495385794356-15371f348c31", alt: "A woman in a teal halter neck jumpsuit",
    price: 4999, grams: 420, tags: ["jumpsuit", "halter", "occasion"],
    summary: "A sleek halter-neck jumpsuit with wide legs.",
    description: "Satin-finish fabric with a halter neck, a fitted waist and wide trouser legs.",
    details: ["Polyester satin", "Fitted waist, wide leg", "Back zip", "Hand wash cold"],
    rating: 4.3, reviewCount: 18, popularity: 64, createdAt: "2026-07-27",
  }),
  item({
    id: "p22", slug: "longline-utility-coat-mustard", name: "Longline Utility Coat, Mustard", line: "Kiosk Studio",
    category: "outerwear", audience: ["women"], stages: ["new"], colour: "Mustard", swatch: "#D8A43A",
    photo: "1596636222220-dfb7071e3676", alt: "A woman in a long mustard utility coat with a dark scarf",
    price: 7999, grams: 950, tags: ["coat", "utility", "trench"],
    summary: "A longline cotton utility coat in a warm mustard.",
    description: "Lightweight cotton twill with patch pockets and a drawcord waist. A bright layer for grey days.",
    details: ["100% cotton twill", "Relaxed fit", "Drawcord waist", "Machine wash 30°C"],
    rating: 4.5, reviewCount: 26, popularity: 75, createdAt: "2026-11-08",
  }),
  item({
    id: "p23", slug: "funnel-neck-sweater-rose", name: "Funnel Neck Sweater, Rose", line: "Kiosk Studio",
    category: "knitwear", audience: ["women"], stages: ["new"], colour: "Rose", swatch: "#C98FA5",
    photo: "1622925492162-98c3760a7080", alt: "A woman in a rose pink chunky funnel neck sweater",
    price: 3999, grams: 540, tags: ["sweater", "knit", "funnel neck"],
    summary: "A chunky funnel-neck sweater in a soft rose.",
    description: "Thick knit with a stand-up funnel neck that keeps the wind out. Relaxed through the body.",
    details: ["60% acrylic, 40% wool", "Relaxed fit", "Funnel neck", "Hand wash cold"],
    rating: 4.6, reviewCount: 41, popularity: 81, createdAt: "2026-11-12",
  }),

  // ---------------- Juniors ----------------
  item({
    id: "p24", slug: "fox-hood-rain-jacket", name: "Fox Hood Rain Jacket", line: "Kiosk Junior",
    category: "outerwear", audience: ["juniors"], stages: ["new"], colour: "Rust", swatch: "#C1552E",
    photo: "1534880786429-7cb3199b7b0f", alt: "A child in a rust rain jacket with a fox face hood",
    price: 2999, grams: 380, tags: ["rain jacket", "kids", "hood"],
    summary: "A shower-proof jacket with a playful fox hood.",
    description: "Water-repellent shell, soft jersey lining and reflective trims for darker mornings.",
    details: ["Polyester shell, cotton lining", "Regular fit", "Reflective trims", "Machine wash 30°C"],
    rating: 4.9, reviewCount: 57, popularity: 83, createdAt: "2026-10-25", sizes: KIDS,
    reviews: [r("r6", "Sana M.", 5, "2026-11-15", "My son won't take it off", "Kept him dry on the school run. The ears are a hit.")],
  }),
  item({
    id: "p25", slug: "junior-check-shirt-red", name: "Check Shirt, Red", line: "Kiosk Junior",
    category: "shirts", audience: ["juniors"], stages: ["essentials"], colour: "Red check", swatch: "#B4373B",
    photo: "1604303768345-038b79a8c47a", alt: "Two young boys, one in a red check shirt, one in a black jacket",
    price: 1799, grams: 160, tags: ["shirt", "check", "kids"],
    summary: "A soft cotton check shirt for smart days.",
    description: "Brushed cotton check with a button-down collar and a chest pocket.",
    details: ["100% cotton", "Regular fit", "Button-down collar", "Machine wash 30°C"],
    rating: 4.6, reviewCount: 23, popularity: 66, createdAt: "2026-09-09", sizes: KIDS,
  }),
  item({
    id: "p26", slug: "polka-dot-smock-top", name: "Polka Dot Smock Top", line: "Kiosk Junior",
    category: "shirts", audience: ["juniors"], stages: ["new"], colour: "Ivory", swatch: "#F1ECE2",
    photo: "1518831959646-742c3a14ebf7", alt: "A young girl in an ivory long-sleeved top with black dots",
    price: 1599, grams: 140, tags: ["top", "kids", "dots"],
    summary: "A loose smock top with oversized dots.",
    description: "Light cotton with a gathered yoke and button back. Easy on, easy off.",
    details: ["100% cotton", "Relaxed fit", "Button back", "Machine wash 30°C"],
    rating: 4.5, reviewCount: 14, popularity: 61, createdAt: "2026-11-19", sizes: KIDS,
  }),
  item({
    id: "p27", slug: "junior-denim-overshirt", name: "Denim Overshirt", line: "Kiosk Junior",
    category: "outerwear", audience: ["juniors"], stages: ["essentials"], colour: "Bleach wash", swatch: "#B7C7D9",
    photo: "1519457431-44ccd64a579b", alt: "A girl in a light denim overshirt jumping against a blue wall",
    price: 2299, grams: 300, tags: ["denim", "overshirt", "kids"],
    summary: "A light denim overshirt for layering.",
    description: "Soft bleach-wash denim with snap buttons that small hands can manage.",
    details: ["100% cotton", "Relaxed fit", "Snap buttons", "Machine wash 30°C"],
    rating: 4.7, reviewCount: 19, popularity: 68, createdAt: "2026-08-21", sizes: KIDS,
  }),
];
