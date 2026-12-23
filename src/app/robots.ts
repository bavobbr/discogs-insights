import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/og'], // the share images: LinkedIn and others skip what is blocked here
      disallow: ['/api/', '/auth/'],
    },
    sitemap: 'https://vinyl-pulse.app/sitemap.xml',
  };
}
