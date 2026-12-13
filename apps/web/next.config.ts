import type { NextConfig } from "next";

// Security headers. The CSP only locks framing, plugins, <base> and form targets, so scripts,
// images and RPC calls keep working exactly as before. Framing is allowed only from this site
// and the author's portfolio, which shows a live preview of Ekaria.
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self' https://portofolizoe.vercel.app; object-src 'none'; base-uri 'self'; form-action 'self'" },
];

const config: NextConfig = {
  transpilePackages: ["@ekaria/shared"],
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  webpack: (cfg) => {
    // @ekaria/shared uses Node-style ESM imports ("./hash.js" points to hash.ts).
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return cfg;
  },
};

export default config;
