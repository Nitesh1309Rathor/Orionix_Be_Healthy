import type { NextConfig } from "next";

// Set this to the deployed API's HTTPS origin when building for production.
const apiOrigin = (process.env.API_ORIGIN ?? "http://127.0.0.1:4000").replace(/\/$/, "");
const apiUrl = new URL(apiOrigin);
if (!['http:', 'https:'].includes(apiUrl.protocol) || apiUrl.pathname !== '/' || apiUrl.search || apiUrl.hash || apiUrl.username || apiUrl.password) {
  throw new Error("API_ORIGIN must be an HTTP(S) origin without a path or credentials");
}

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
