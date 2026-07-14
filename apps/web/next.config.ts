import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@forge/domain-core", "@forge/shared-types"],
  poweredByHeader: false,
};

export default nextConfig;
