import type { Request, Response } from "express";
import * as eventService from "../services/event.service";
import type {
  AddSeatsInput,
  CreateEventInput,
  SearchEventsQuery,
  UpdateEventInput,
} from "../validators/event.validator";

export async function createEvent(req: Request, res: Response): Promise<void> {
  const event = await eventService.createEvent(req.body as CreateEventInput);
  res.status(201).json({
    success: true,
    data: event,
  });
}

export async function getUpcomingEvents(
  _req: Request,
  res: Response
): Promise<void> {
  const query = res.locals.validatedQuery as SearchEventsQuery;
  const result = await eventService.queryUpcomingEvents(query);
  res.status(200).json({
    success: true,
    data: result.events,
    meta: result.meta,
  });
}

export async function getEventById(
  _req: Request,
  res: Response
): Promise<void> {
  const { id } = res.locals.validatedParams as { id: string };
  const event = await eventService.getEventById(id);
  res.status(200).json({
    success: true,
    data: event,
  });
}

export async function updateEvent(req: Request, res: Response): Promise<void> {
  const { id } = res.locals.validatedParams as { id: string };
  const event = await eventService.updateEvent(
    id,
    req.body as UpdateEventInput
  );
  res.status(200).json({
    success: true,
    data: event,
  });
}

export async function deleteEvent(_req: Request, res: Response): Promise<void> {
  const { id } = res.locals.validatedParams as { id: string };
  await eventService.deleteEvent(id);
  res.status(200).json({
    success: true,
    data: {
      id,
      message: "Event deleted successfully",
    },
  });
}

export async function addSeats(req: Request, res: Response): Promise<void> {
  const { id } = res.locals.validatedParams as { id: string };
  const { additionalSeats } = req.body as AddSeatsInput;
  const event = await eventService.addEventSeats(id, additionalSeats);
  res.status(200).json({
    success: true,
    data: event,
  });
}

