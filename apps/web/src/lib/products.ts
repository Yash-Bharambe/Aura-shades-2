export interface Variant {
  id: string;
  labelEn: string;
  labelHi: string;
  hex: string;
  image: string;
}

export interface Product {
  id: string;
  slug: string;
  nameEn: string;
  nameHi: string;
  category: string;
  shape: string;
  price: number;
  mrp: number;
  inStock: boolean;
  stockCount: number;
  featured: boolean;
  isNew: boolean;
  codAvailable: boolean;
  upiOffer: boolean;
  image: string;
  gallery: string[];
  frameColorEn: string;
  frameColorHi: string;
  lensColorEn: string;
  lensColorHi: string;
  uvRating: string;
  fitEn: string;
  fitHi: string;
  descEn: string;
  descHi: string;
  variants: Variant[];
  reviews: Array<{ id: string; author: string; rating: number; comment: string; verified?: boolean }>;
}

export const CATEGORIES = [
  { id: 'all', labelEn: 'All', labelHi: 'सभी' },
  { id: 'wayfarer', labelEn: 'Wayfarer', labelHi: 'वेफ़ेरर' },
  { id: 'aviator', labelEn: 'Aviator', labelHi: 'एविएटर' },
  { id: 'round', labelEn: 'Round', labelHi: 'राउंड' },
  { id: 'square', labelEn: 'Square', labelHi: 'स्क्वायर' },
  { id: 'under550', labelEn: 'Under ₹550', labelHi: '₹550 से कम' },
];

export const FALLBACK_PRODUCTS: Product[] = [
  {
    id: 'as-way-01',
    slug: 'classic-tortoise-wayfarer',
    nameEn: 'Classic Tortoise Wayfarer',
    nameHi: 'क्लासिक टॉर्टोइज़ वेफ़ेरर',
    category: 'wayfarer',
    shape: 'Wayfarer',
    price: 599,
    mrp: 899,
    inStock: true,
    stockCount: 28,
    featured: true,
    isNew: true,
    codAvailable: true,
    upiOffer: true,
    image: '/images/tortoise-wayfarer.png',
    gallery: ['/images/tortoise-wayfarer.png', '/images/square-sunglasses.jpg'],
    frameColorEn: 'Tortoise Brown',
    frameColorHi: 'टॉर्टोइज़ ब्राउन',
    lensColorEn: 'Warm Brown UV400',
    lensColorHi: 'वॉर्म ब्राउन UV400',
    uvRating: 'UV400',
    fitEn: 'Medium (Unisex)',
    fitHi: 'मीडियम (यूनिसेक्स)',
    descEn: 'Lightweight everyday wayfarer frame with UV400 sun protection. Comfortable for long rides, college, and daily outdoor wear.',
    descHi: 'UV400 धूप सुरक्षा के साथ हल्का रोज़मर्रा का वेफ़ेरर फ़्रेम। सफ़र, कॉलेज और रोज़ पहनने के लिए आरामदायक।',
    variants: [
      { id: 'v1', labelEn: 'Tortoise Brown', labelHi: 'टॉर्टोइज़ ब्राउन', hex: '#5A3A24', image: '/images/tortoise-wayfarer.png' },
      { id: 'v2', labelEn: 'Matte Black', labelHi: 'मैट ब्लैक', hex: '#22201E', image: '/images/square-sunglasses.jpg' },
    ],
    reviews: [],
  },
  {
    id: 'as-avi-02',
    slug: 'matte-black-aviator',
    nameEn: 'Matte Black Aviator',
    nameHi: 'मैट ब्लैक एविएटर',
    category: 'aviator',
    shape: 'Aviator',
    price: 649,
    mrp: 999,
    inStock: true,
    stockCount: 22,
    featured: true,
    isNew: true,
    codAvailable: true,
    upiOffer: true,
    image: '/images/black-aviator.png',
    gallery: ['/images/black-aviator.png', '/images/round-sunglasses.jpg'],
    frameColorEn: 'Matte Black',
    frameColorHi: 'मैट ब्लैक',
    lensColorEn: 'Smoke Grey UV400',
    lensColorHi: 'स्मोक ग्रे UV400',
    uvRating: 'UV400',
    fitEn: 'Medium–Large (Unisex)',
    fitHi: 'मीडियम–लार्ज (यूनिसेक्स)',
    descEn: 'Slim metal double-bridge aviator with soft nose pads and dark smoke UV400 lenses. Designed to stay comfortable all day.',
    descHi: 'सॉफ्ट नोज़ पैड और डार्क स्मोक UV400 लेंस के साथ पतला मेटल एविएटर। दिनभर पहनने में आरामदायक।',
    variants: [
      { id: 'v1', labelEn: 'Matte Black', labelHi: 'मैट ब्लैक', hex: '#1F1B17', image: '/images/black-aviator.png' },
      { id: 'v2', labelEn: 'Antique Gold', labelHi: 'एंटीक गोल्ड', hex: '#B49354', image: '/images/round-sunglasses.jpg' },
    ],
    reviews: [],
  },
  {
    id: 'as-rnd-03',
    slug: 'vintage-round-gold',
    nameEn: 'Vintage Round Gold',
    nameHi: 'विंटेज राउंड गोल्ड',
    category: 'round',
    shape: 'Round',
    price: 549,
    mrp: 799,
    inStock: true,
    stockCount: 16,
    featured: false,
    isNew: true,
    codAvailable: true,
    upiOffer: true,
    image: '/images/round-sunglasses.jpg',
    gallery: ['/images/round-sunglasses.jpg', '/images/black-aviator.png'],
    frameColorEn: 'Gold Metal',
    frameColorHi: 'गोल्ड मेटल',
    lensColorEn: 'Green-Grey Tint',
    lensColorHi: 'ग्रीन-ग्रे टिंट',
    uvRating: 'UV400',
    fitEn: 'Small–Medium (Unisex)',
    fitHi: 'स्मॉल–मीडियम (यूनिसेक्स)',
    descEn: 'Clean retro round metal frame with balanced green-grey tint. Easy to pair with ethnic and casual outfits.',
    descHi: 'संतुलित ग्रीन-ग्रे टिंट के साथ क्लासिक गोल मेटल फ़्रेम। कैज़ुअल और ट्रेडिशनल दोनों कपड़ों के साथ शानदार।',
    variants: [
      { id: 'v1', labelEn: 'Gold / Green', labelHi: 'गोल्ड / ग्रीन', hex: '#B89B5E', image: '/images/round-sunglasses.jpg' },
      { id: 'v2', labelEn: 'Black / Smoke', labelHi: 'ब्लैक / स्मोक', hex: '#262320', image: '/images/black-aviator.png' },
    ],
    reviews: [],
  },
  {
    id: 'as-sqr-04',
    slug: 'urban-matte-square',
    nameEn: 'Urban Matte Square',
    nameHi: 'अर्बन मैट स्क्वायर',
    category: 'square',
    shape: 'Square',
    price: 499,
    mrp: 749,
    inStock: true,
    stockCount: 35,
    featured: true,
    isNew: false,
    codAvailable: true,
    upiOffer: true,
    image: '/images/square-sunglasses.jpg',
    gallery: ['/images/square-sunglasses.jpg', '/images/tortoise-wayfarer.png'],
    frameColorEn: 'Matte Black',
    frameColorHi: 'मैट ब्लैक',
    lensColorEn: 'Dark Smoke UV400',
    lensColorHi: 'डार्क स्मोक UV400',
    uvRating: 'UV400',
    fitEn: 'Medium (Unisex)',
    fitHi: 'मीडियम (यूनिसेक्स)',
    descEn: 'Sharp matte square frame built for everyday sunlight protection at an honest price.',
    descHi: 'किफ़ायती दाम में रोज़ाना की धूप से सुरक्षा के लिए मज़बूत और स्टाइलिश मैट स्क्वायर फ़्रेम।',
    variants: [
      { id: 'v1', labelEn: 'Matte Black', labelHi: 'मैट ब्लैक', hex: '#1E1B19', image: '/images/square-sunglasses.jpg' },
      { id: 'v2', labelEn: 'Tortoise', labelHi: 'टॉर्टोइज़', hex: '#63412A', image: '/images/tortoise-wayfarer.png' },
    ],
    reviews: [],
  },
  {
    id: 'as-way-05',
    slug: 'daily-amber-wayfarer',
    nameEn: 'Daily Amber Wayfarer',
    nameHi: 'डेली एम्बर वेफ़ेरर',
    category: 'wayfarer',
    shape: 'Wayfarer',
    price: 449,
    mrp: 699,
    inStock: true,
    stockCount: 40,
    featured: false,
    isNew: false,
    codAvailable: true,
    upiOffer: true,
    image: '/images/tortoise-wayfarer.png',
    gallery: ['/images/tortoise-wayfarer.png'],
    frameColorEn: 'Warm Amber',
    frameColorHi: 'वॉर्म एम्बर',
    lensColorEn: 'Soft Brown UV400',
    lensColorHi: 'सॉफ्ट ब्राउन UV400',
    uvRating: 'UV400',
    fitEn: 'Medium (Unisex)',
    fitHi: 'मीडियम (यूनिसेक्स)',
    descEn: 'Budget-friendly amber wayfarer crafted for clear outdoor contrast without harsh glare.',
    descHi: 'बिना चुभन के साफ़ बाहरी दृश्य के लिए किफ़ायती एम्बर वेफ़ेरर चश्मा।',
    variants: [
      { id: 'v1', labelEn: 'Warm Amber', labelHi: 'वॉर्म एम्बर', hex: '#7A4B27', image: '/images/tortoise-wayfarer.png' },
    ],
    reviews: [],
  },
  {
    id: 'as-avi-06',
    slug: 'highway-pilot-aviator',
    nameEn: 'Highway Pilot Aviator',
    nameHi: 'हाईवे पायलट एविएटर',
    category: 'aviator',
    shape: 'Aviator',
    price: 749,
    mrp: 1199,
    inStock: true,
    stockCount: 11,
    featured: false,
    isNew: true,
    codAvailable: true,
    upiOffer: true,
    image: '/images/black-aviator.png',
    gallery: ['/images/black-aviator.png'],
    frameColorEn: 'Gunmetal Black',
    frameColorHi: 'गनमेटल ब्लैक',
    lensColorEn: 'Polarized Grey',
    lensColorHi: 'पोलराइज़्ड ग्रे',
    uvRating: 'UV400',
    fitEn: 'Large (Unisex)',
    fitHi: 'लार्ज (यूनिसेक्स)',
    descEn: 'Wide-coverage pilot aviator ideal for highway driving and bright afternoon sun.',
    descHi: 'हाईवे ड्राइविंग और तेज़ दोपहर की धूप के लिए चौड़े कवरेज वाला पायलट एविएटर।',
    variants: [
      { id: 'v1', labelEn: 'Gunmetal', labelHi: 'गनमेटल', hex: '#2E2E30', image: '/images/black-aviator.png' },
    ],
    reviews: [],
  },
];
