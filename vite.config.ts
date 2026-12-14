import { defineConfig, loadEnv } from "vite";

// Relative base: deployed at the root of f1-circuits.trovster.com, and safe anywhere else.
// .env.local (see .env.example) only affects the dev server, which Flock runs.
export default defineConfig(({ command, mode }) => {
  const local = command === "serve" ? loadEnv(mode, process.cwd(), ["DEV_", "HMR_"]) : {};
  const hmr = {
    ...(local.HMR_HOST ? { host: local.HMR_HOST } : {}),
    ...(local.HMR_PROTOCOL ? { protocol: local.HMR_PROTOCOL } : {}),
    ...(local.HMR_CLIENT_PORT ? { clientPort: Number(local.HMR_CLIENT_PORT) } : {}),
  };
  return {
    base: "./",
    server: {
      host: local.DEV_HOST || "127.0.0.1",
      port: Number(local.DEV_PORT) || 5198,
      strictPort: true,
      allowedHosts: (local.DEV_ALLOWED_HOSTS || "").split(",").map((host) => host.trim()).filter(Boolean),
      hmr: Object.keys(hmr).length ? hmr : true,
    },
    preview: { host: "127.0.0.1", port: 5199 },
  };
});
