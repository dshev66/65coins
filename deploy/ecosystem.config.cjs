/** PM2 ecosystem for 65coins API. Adjust NODE22_BIN if Node 22 lives elsewhere. */
const NODE22_BIN = process.env.NODE22_BIN || "/usr/local/lib/node-v22/bin/node";
const RELEASE_ROOT =
  process.env.RELEASE_ROOT || "/var/arny/releases/65coins";

module.exports = {
  apps: [
    {
      name: "65coins-api",
      cwd: `${RELEASE_ROOT}/apps/api`,
      script: "dist/index.js",
      interpreter: NODE22_BIN,
      instances: 1,
      exec_mode: "fork",
      env: {
        NODE_ENV: "production",
      },
      max_memory_restart: "200M",
      time: true,
    },
  ],
};
