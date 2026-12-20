const api = process.env.API_URL ?? "http://127.0.0.1:4000";

export default {
  // Use the TypeScript compiler API so the build does not parse child-process output.
  experimental: { useTypeScriptCli: false },
  async rewrites() {
    return ["/events", "/auth", "/me"].map(prefix => ({
      source: "/api" + prefix + "/:path*",
      destination: api + prefix + "/:path*",
    }));
  },
};
