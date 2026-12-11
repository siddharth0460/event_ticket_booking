import { Router } from "express";
import { verifyDatabaseConnection } from "../config/prisma";
import authRouter from "./auth.routes";
import bookingRouter from "./booking.routes";
import eventRouter from "./event.routes";

const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Event Booking API is running",
  });
});

apiRouter.get("/health/ready", async (_req, res) => {
  try {
    await verifyDatabaseConnection();
    res.status(200).json({
      status: "ok",
      database: "connected",
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: "error",
      database: "disconnected",
      message: "Database readiness check failed",
      timestamp: new Date().toISOString(),
    });
  }
});

apiRouter.use("/auth", authRouter);
apiRouter.use("/events", eventRouter);
apiRouter.use("/bookings", bookingRouter);

export default apiRouter;
