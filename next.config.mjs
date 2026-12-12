/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Mongoose must run on the Node.js server runtime, never bundled for the edge.
  serverExternalPackages: ['mongoose', 'mongodb-memory-server'],
};

export default nextConfig;
