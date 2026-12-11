import { Role } from "@prisma/client";
import { Router } from "express";
import * as bookingController from "../controllers/booking.controller";
import * as eventController from "../controllers/event.controller";
import { authenticate } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/validate.middleware";
import { bookTicketsSchema } from "../validators/booking.validator";
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from "../validators/event.validator";

const eventRouter = Router();

eventRouter.use(authenticate);

eventRouter.get(
  "/search",
  validateQuery(searchEventsQuerySchema),
  eventController.getUpcomingEvents
);

eventRouter.get(
  "/",
  validateQuery(searchEventsQuerySchema),
  eventController.getUpcomingEvents
);

eventRouter.get(
  "/:id",
  validateParams(eventIdParamSchema),
  eventController.getEventById
);

eventRouter.post(
  "/",
  requireRole(Role.ADMIN),
  validateBody(createEventSchema),
  eventController.createEvent
);

eventRouter.put(
  "/:id",
  requireRole(Role.ADMIN),
  validateParams(eventIdParamSchema),
  validateBody(updateEventSchema),
  eventController.updateEvent
);

eventRouter.delete(
  "/:id",
  requireRole(Role.ADMIN),
  validateParams(eventIdParamSchema),
  eventController.deleteEvent
);

eventRouter.post(
  "/:id/book",
  validateParams(eventIdParamSchema),
  validateBody(bookTicketsSchema),
  bookingController.bookTickets
);

eventRouter.post(
  "/:id/add-seats",
  requireRole(Role.ADMIN),
  validateParams(eventIdParamSchema),
  validateBody(addSeatsSchema),
  eventController.addSeats
);

export default eventRouter;

