import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
  devIndicators: false,
};

const withPWA = withPWAInit({
  dest: "public",
  cacheOnFrontEndNav: true,
  // Keep frontend navigation cache, but disable aggressive shell reuse
  // to avoid loading stale dashboard markup on cold app opens.
  aggressiveFrontEndNavCaching: false,
  reloadOnOnline: true,
  disable: process.env.NODE_ENV === "development",
  workboxOptions: {
    disableDevLogs: true,
  },
});

export default withPWA(nextConfig);
