import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// Long-lived immutable cache for static image assets (hero backgrounds, brand
// logo, favicon). Per SECURITY_REQUIREMENTS.md §9 public images referenced by
// published content may be cached long-term.
const imageCacheHeaders = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

// Sensitive API routes must never be cached publicly (auth, session, activation,
// admin APIs). Per SECURITY_REQUIREMENTS.md §9.
const noStoreHeaders = [{ key: "Cache-Control", value: "no-store" }];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    agentFeedback: true,
    globalNotFound: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      // Static image assets: cache in browser/CDN for 1 year, immutable.
      // Next.js header `source` values are glob patterns, not regex, so each
      // extension needs its own entry (no alternation groups).
      ...["jpg", "jpeg", "png", "webp", "svg", "ico", "gif", "avif"].map((ext) => ({
        source: `/:path*.${ext}`,
        headers: imageCacheHeaders,
      })),
      {
        // All API routes are dynamic and must not be publicly cached by
        // default. Placed before the image rules so they can override it for
        // specific public asset endpoints.
        source: "/api/:path*",
        headers: noStoreHeaders,
      },
      {
        // Public course thumbnails: cache for the lifetime of the signed URL
        // (<= 300s default TTL) so browsers/CDNs don't re-request on every
        // render while the URL is still valid. Per SECURITY_REQUIREMENTS.md
        // §11, public cache is acceptable for published content.
        source: "/api/courses/:courseId/thumbnail",
        headers: [{ key: "Cache-Control", value: "public, max-age=300" }],
      },
      {
        // Public question images: cache for the lifetime of the signed URL
        // (<= 300s default TTL) for the same reason as course thumbnails.
        source: "/api/questions/:questionId/image",
        headers: [{ key: "Cache-Control", value: "public, max-age=300" }],
      },
      {
        // Lesson thumbnails come through a signed URL endpoint. Cache only for
        // the lifetime of the signed URL (default 300s) so browsers don't
        // re-request on every render while the URL is still valid.
        source: "/api/lessons/:lessonId/thumbnail",
        headers: [{ key: "Cache-Control", value: "public, max-age=300" }],
      },
      {
        // Keep video redirects from leaking the lesson URL as a referrer to
        // Supabase Storage. Later header rules override earlier ones.
        source: "/api/lessons/:lessonId/play",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
