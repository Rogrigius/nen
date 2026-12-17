/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingRoot: import.meta.dirname,
  async rewrites() {
    return [
      { source: "/", destination: "/index.html" },
      { source: "/diary", destination: "/diary.html" }
    ];
  }
};

export default nextConfig;
