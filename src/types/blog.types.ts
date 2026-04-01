// src/app/types/blog.types.ts
// ⚠️ Request/response shapes for the blog controller — server-side only.

// ── Query params ──────────────────────────────────────────────────────────────

export interface PostQuery {
  category?: string;
  search?:   string;
  limit?:    string;
  page?:     string;
  status?:   string;
  featured?: string;
}

// ── Request bodies ────────────────────────────────────────────────────────────

export interface CreatePostBody {
  title:            string;
  slug:             string;
  excerpt:          string;
  content:          string;
  category:         string;
  featuredImage:    string;
  readTime:         number | string;
  badge?:           string;
  author?:          string;
  metaTitle?:       string;
  metaDescription?: string;
  keywords?:        string;
  status?:          string;
  featured?:        boolean;
  linkedProducts?:  string[];
  comparisonLinks?: { name: string; url: string; price: string; image?: string }[];
}

export interface UpdatePostBody {
  title?:           string;
  slug?:            string;
  excerpt?:         string;
  content?:         string;
  category?:        string;
  featuredImage?:   string;
  readTime?:        number | string;
  badge?:           string;
  author?:          string;
  metaTitle?:       string;
  metaDescription?: string;
  keywords?:        string;
  status?:          string;
  featured?:        boolean;
  publishedAt?:     string;
  linkedProducts?:  string[];
  comparisonLinks?: { name: string; url: string; price: string; image?: string }[];
}