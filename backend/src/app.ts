import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { notFoundHandler } from "./middleware/notFound";
import { requestLogger } from "./middleware/requestLogger";
import apiRouter from "./routes";

const app = express();

const trustProxyHops =
  env.TRUST_PROXY > 0
    ? env.TRUST_PROXY
    : env.NODE_ENV === "production"
      ? 1
      : 0;
if (trustProxyHops > 0) {
  app.set("trust proxy", trustProxyHops);
}

const allowedOriginSet = new Set(
  env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOriginSet.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    exposedHeaders: ["Idempotency-Replayed"],
  })
);
app.use(express.json({ limit: "10kb" }));
app.use(requestLogger);

app.use("/api", apiRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
