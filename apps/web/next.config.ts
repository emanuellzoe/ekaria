import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@ekaria/shared"],
  webpack: (cfg) => {
    // @ekaria/shared uses Node-style ESM imports ("./hash.js" points to hash.ts).
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return cfg;
  },
};

export default config;
