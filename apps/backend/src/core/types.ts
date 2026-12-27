export type Role = "reader" | "publisher_owner" | "publisher_staff" | "admin";
export const PERMISSIONS = ["availability", "orders", "books", "import", "offers", "posts", "stats"] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const CATEGORIES = [
  ["philosophy", "فلسفة", "Philosophy"],
  ["history", "تاريخ", "History"],
  ["novel", "رواية", "Novels"],
  ["children", "أطفال", "Children"],
  ["science", "علوم", "Science"],
  ["poetry", "شعر", "Poetry"],
  ["arts", "فنون", "Arts"],
  ["politics", "سياسة", "Politics"],
  ["economy", "اقتصاد", "Economy"],
  ["heritage", "تراث ودين", "Heritage & religion"],
  ["psychology", "علم نفس وتنمية ذاتية", "Psychology & self-help"],
  ["biography", "سيرة وذكريات", "Biography"],
] as const;
export type CategoryId = (typeof CATEGORIES)[number][0];
export const LANGUAGES = [
  ["ar", "عربي", "Arabic"],
  ["en", "إنجليزي", "English"],
  ["fr", "فرنسي", "French"],
  ["other", "لغة أخرى", "Other"],
] as const;

export type User = {
  avatar?: string;
  jobTitle?: string;
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: Role;
  verified: boolean;
  isAuthor: boolean;
  penName: string;
  bio: string;
  interests: string[];
  consents: { recommend: boolean; stats: boolean };
  settings: { publicShelves: boolean; proximity: boolean; eventAlerts: boolean; twoStep?: boolean };
  publisherId: string;
  permissions: Permission[];
  boothId: string;
  createdAt: number;
};

export type Booth = { id: string; name: string; hall: string; code: string };
export type Publisher = {
  logo?: string;
  id: string;
  ownerId: string;
  name: string;
  nameEn: string;
  country: string;
  city: string;
  about: string;
  specialties: string[];
  phone: string;
  email: string;
  booths: Booth[];
  docs: { kind: "license" | "id"; fileId: string; name: string }[];
  status: "draft" | "pending" | "approved" | "rejected";
  reason: string;
  createdAt: number;
};
export type HallBooth = { code: string; row: number; col: number };
export type Hall = { id: string; version: number; booths: HallBooth[]; draft: HallBooth[] };

export type Book = {
  stock?: number;
  id: string;
  publisherId: string;
  title: string;
  author: string;
  language: string;
  translated: boolean;
  translator: string;
  pages: number;
  category: string;
  about: string;
  price: number;
  available: boolean;
  draft: boolean;
  pdfFileId: string;
  pdfStatus: "none" | "pending" | "approved" | "rejected";
  createdAt: number;
};

export type OrderStatus = "new" | "ready" | "unavailable" | "delivered" | "received" | "cancelled";
export type Order = {
  id: string;
  number: string;
  userId: string;
  customer: string;
  publisherId: string;
  items: { bookId: string; title: string; author: string; qty: number; price: number }[];
  status: OrderStatus;
  createdAt: number;
};

export type ShelfEntry = {
  id: string;
  userId: string;
  bookId: string;
  shelf: "want" | "reading" | "done";
  page: number;
  rating: number;
  purchased: boolean;
};

export type Post = {
  id: string;
  userId: string;
  publisherId: string;
  text: string;
  quote: string;
  bookId: string;
  createdAt: number;
  hidden: boolean;
};
export type Comment = {
  id: string;
  postId: string;
  userId: string;
  parentId: string;
  text: string;
  createdAt: number;
  hidden: boolean;
};

export type Notification = {
  id: string;
  userId: string;
  category: "wishlist" | "events" | "community" | "orders";
  ar: string;
  en: string;
  link: string;
  read: boolean;
  createdAt: number;
};

export type StoredFile = {
  id: string;
  ownerId: string;
  kind: "doc" | "pdf" | "ticket";
  name: string;
  type: string;
  data: string;
};
