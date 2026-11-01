export interface Contractor {
  id: string;
  name: string;
  trade: string;
  location: string;
  rating: number;
  reviewCount: number;
  phone: string;
  email: string;
  image: string;
  verified: boolean;
  experience: string;
  description: string;
}

export interface Supplier {
  id: string;
  name: string;
  category: string;
  materials: string[];
  location: string;
  phone: string;
  email: string;
  rating: number;
  image: string;
}

export interface Article {
  id: string;
  title: string;
  category: string;
  excerpt: string;
  readTime: string;
  image: string;
  date: string;
  content: string;
}

export const trades = [
  "Builder", "Mason", "Electrician", "Carpenter", "Plumber", "Tiler", "Painter", "Interior Designer", "Planner", "Other Construction Trades"
];

export const materialCategories = [
  "All Categories", "Cement & Concrete", "Steel & Iron", "Wood & Timber",
  "Tiles & Flooring", "Plumbing", "Electrical", "Paints & Finishes", "Roofing"
];

export const contractors: Contractor[] = [];

export const suppliers: Supplier[] = [];

export const articles: Article[] = [];

export const articleCategories = [
  "All Categories", "Planning & Permits", "Foundation", "Structure",
  "Roofing", "Plumbing", "Electrical", "Interior Finishing"
];

// Active supported service cities
export const indianCities: string[] = [
  "Bengaluru",
  "Delhi",
  "Hyderabad",
];

export const testimonials = [];

export const POPULAR_LANGUAGES = [
  "Telugu", "English", "Hindi", "Tamil", "Kannada", "Malayalam", "Odia", "Bengali", "Marathi"
];
