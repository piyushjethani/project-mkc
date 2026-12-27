function getConfiguredOriginPatterns() {
  const patterns = [
    { protocol: 'https', hostname: 'res.cloudinary.com', pathname: '/**' },
    { protocol: 'https', hostname: 'lh3.googleusercontent.com', pathname: '/**' },
  ];

  const envUrls = [process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_SITE_URL].filter(Boolean);
  for (const raw of envUrls) {
    try {
      const u = new URL(raw);
      patterns.push({
        protocol: u.protocol.replace(':', ''),
        hostname: u.hostname,
        ...(u.port ? { port: u.port } : {}),
        pathname: '/**',
      });
    } catch {}
  }

  if (process.env.NODE_ENV !== 'production') {
    patterns.push(
      { protocol: 'http', hostname: 'localhost', pathname: '/**' },
      { protocol: 'http', hostname: '127.0.0.1', pathname: '/**' }
    );
  }

  return patterns;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  poweredByHeader: false,
  images: {
    remotePatterns: getConfiguredOriginPatterns(),
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
