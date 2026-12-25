export type Role = "reader" | "author" | "publisher_owner" | "publisher_employee" | "owner";
export type User = { id: string; name: string; email: string; role: Role };
export type Publisher = {
  _id: string;
  name: string;
  status?: string;
  description?: string;
  contactEmail?: string;
  website?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  boothHall?: string;
  boothNumber?: string;
  documents?: string[];
  rejectionReason?: string;
};
export type Book = {
  _id: string;
  title: string;
  authorName: string;
  authorId?: string;
  language: string;
  translatorName?: string;
  isTranslated?: boolean;
  pageCount?: number;
  category: string;
  price: number;
  stock: number;
  coverUrl?: string;
  publisherId?: Publisher;
};
export type Post = {
  _id: string;
  kind: string;
  title?: string;
  body: string;
  quoteSource?: string;
  createdAt: string;
  authorId?: { _id: string; name: string };
  publisherId?: { _id: string; name: string };
  bookId?: { title: string; authorName: string };
  likeCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
};
export type Comment = {
  _id: string;
  body: string;
  parentId?: string | null;
  authorId?: { _id: string; name: string };
};
export type ShelfStatus = "wishlist" | "reading" | "completed" | "owned";
export type ShelfEntry = { _id: string; status: ShelfStatus; bookId?: Book };
export type CartItem = { _id: string; quantity: number; bookId?: Book };
export type Order = {
  _id: string;
  total: number;
  fulfillment: "pickup" | "cod";
  status: string;
  createdAt: string;
  items: { bookId: string; title: string; quantity: number }[];
  buyerId?: { name: string; email: string } | string;
  publisherId?: { name: string } | string;
};

export const roleName: Record<Role, string> = {
  reader: "قارئ",
  author: "كاتب",
  publisher_owner: "مالك دار نشر",
  publisher_employee: "موظف دار نشر",
  owner: "مالك المنصة",
};
export const isReader = (user: User) => user.role === "reader" || user.role === "author";
