import { Router } from "express";
import * as bookingController from "../controllers/booking.controller";
import { authenticate } from "../middleware/auth.middleware";
import { validateParams, validateQuery } from "../middleware/validate.middleware";
import {
  bookingIdParamSchema,
  getMyBookingsQuerySchema,
} from "../validators/booking.validator";

const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.get(
  "/me",
  validateQuery(getMyBookingsQuerySchema),
  bookingController.getMyBookings
);

bookingRouter.post(
  "/:id/cancel",
  validateParams(bookingIdParamSchema),
  bookingController.cancelBooking
);

export default bookingRouter;
