import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cherry (https://portal.cherry.fun) runs the game as a mini app inside a frame on its domains.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self' https://chat.cherry.fun https://cherry.fun https://*.cherry.fun",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
