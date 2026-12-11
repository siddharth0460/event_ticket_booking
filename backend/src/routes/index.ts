import { Router } from "express";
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

apiRouter.use("/auth", authRouter);
apiRouter.use("/events", eventRouter);
apiRouter.use("/bookings", bookingRouter);

export default apiRouter;
