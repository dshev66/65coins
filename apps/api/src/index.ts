import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { migrate } from "./db/sqlite.js";
import { loadEnv } from "./env.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerBackupRoutes } from "./routes/backups.js";

const env = loadEnv();

const app = Fastify({
  logger: {
    level: env.NODE_ENV === "production" ? "info" : "debug",
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "body.password",
        "body.ciphertext",
        "body.refreshToken",
      ],
      censor: "[Redacted]",
    },
  },
  bodyLimit: 25 * 1024 * 1024,
});

await app.register(helmet, {
  global: true,
  contentSecurityPolicy: env.NODE_ENV === "production",
});

await app.register(cors, {
  origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()),
  credentials: true,
});

await app.register(cookie, {
  secret: env.SESSION_SECRET ?? "dev-only-not-for-production-use-32chars",
  parseOptions: {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: "/",
  },
});

await app.register(rateLimit, {
  max: env.AUTH_RATE_LIMIT_MAX,
  timeWindow: env.AUTH_RATE_LIMIT_WINDOW_MS,
});

migrate(env);

app.get("/health", async () => ({
  ok: true,
  app: "65coins-api",
  env: env.NODE_ENV,
  authConfigured: Boolean(
    env.GOOGLE_CLIENT_ID &&
      env.GOOGLE_CLIENT_SECRET &&
      env.SESSION_SECRET &&
      env.TOKEN_ENCRYPTION_KEY,
  ),
}));

await registerAuthRoutes(app, env);
await registerBackupRoutes(app, env);

const address = await app.listen({ port: env.PORT, host: env.HOST });
app.log.info(`65coins API listening at ${address}`);
