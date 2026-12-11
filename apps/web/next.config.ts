import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@ekaria/shared"],
  webpack: (cfg) => {
    // @ekaria/shared memakai import ESM bergaya Node ("./hash.js" menunjuk ke hash.ts).
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return cfg;
  },
};

export default config;
