import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // One address, because every address has its own cookies and so its own Discogs login
  redirects: async () => [
    {
      source: '/:path*',
      has: [{ type: 'host', value: 'discogs-insights.vercel.app' }],
      destination: 'https://vinyl-pulse.app/:path*',
      permanent: false,
    },
  ],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'i.discogs.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'api.discogs.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'st.discogs.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
