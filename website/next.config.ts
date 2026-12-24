import { resolve } from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Losse bestanden zonder server: `website/out` kan op elke webhosting staan, apart van de app.
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  devIndicators: false,
  // De onderdelen komen uit ../src, dus de hoofdmap van de repo is de wortel.
  turbopack: { root: resolve(import.meta.dirname, "..") },
};

export default nextConfig;
