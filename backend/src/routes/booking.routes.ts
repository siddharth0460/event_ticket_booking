import { Router } from "express";
import * as bookingController from "../controllers/booking.controller";
import { authenticate } from "../middleware/auth.middleware";
import { validateParams } from "../middleware/validate.middleware";
import { bookingIdParamSchema } from "../validators/booking.validator";

const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.get("/me", bookingController.getMyBookings);

bookingRouter.post(
  "/:id/cancel",
  validateParams(bookingIdParamSchema),
  bookingController.cancelBooking
);

export default bookingRouter;
