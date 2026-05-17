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
  "All Trades", "Mason", "Plumber", "Electrician", "Carpenter", "Painter",
  "Roofer", "Tiler", "Welder", "Architect", "Interior Designer"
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

export const indianCities = [
  "Mumbai", "Delhi", "Bangalore", "Hyderabad", "Ahmedabad", "Chennai", 
  "Kolkata", "Surat", "Pune", "Jaipur", "Lucknow", "Kanpur", "Nagpur", 
  "Indore", "Thane", "Bhopal", "Visakhapatnam", "Patna", "Vadodara", 
  "Ghaziabad", "Ludhiana", "Agra", "Nashik", "Faridabad", "Meerut", 
  "Rajkot", "Varanasi", "Srinagar", "Aurangabad", "Dhanbad", "Amritsar", 
  "Navi Mumbai", "Allahabad", "Ranchi", "Howrah", "Coimbatore", "Jabalpur", 
  "Gwalior", "Vijayawada", "Jodhpur", "Madurai", "Raipur", "Kota", 
  "Guwahati", "Chandigarh", "Solapur", "Hubli-Dharwad", "Bareilly", "Moradabad"
];

export const testimonials = [];
