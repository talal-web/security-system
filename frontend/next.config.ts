import path from "node:path";
import { fileURLToPath } from "node:url";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Self-hosting only: pin the tracing root to this folder. Without it, a
  // package-lock.json in a parent folder makes Next nest the build at
  // standalone/frontend/server.js, which `npm start` and
  // scripts/prepare-standalone.mjs do not expect. Vercel manages the tracing
  // root itself, and overriding it there breaks finding .next/ after the build.
  ...(process.env.VERCEL
    ? {}
    : { outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)) }),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
};

export default nextConfig;
