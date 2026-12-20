/**
 * JINI AI Website - Next.js Configuration
 *
 * Manages framework settings, build behavior,
 * and security-related HTTP response headers.
 */

const nextConfig = {
  // Hide Next.js framework identification header.
  poweredByHeader: false,

  // Preserve existing TypeScript build behavior.
  typescript: {
    ignoreBuildErrors: true,
  },

  // Apply security headers across website routes.
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;