import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["nodemailer"],
  experimental: {
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
  // This app is signed-in and database-backed on every screen. Cache Components
  // would force a Suspense boundary around each of those reads; the rescue's
  // pages are small enough that rendering them on the request is the clearer model.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const shared = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
    ];
    return [
      {
        source: "/:path*",
        headers: [...shared, { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }],
      },
      {
        // Later match wins. The live walkthrough needs the camera and microphone on this page only.
        source: "/homecheck",
        headers: [
          ...shared,
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
