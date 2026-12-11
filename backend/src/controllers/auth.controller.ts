import type { Request, Response } from "express";
import * as authService from "../services/auth.service";
import { UnauthorizedError } from "../utils/AppError";
import type { LoginInput, RegisterInput } from "../validators/auth.validator";

export async function register(req: Request, res: Response): Promise<void> {
  const result = await authService.registerUser(req.body as RegisterInput);
  res.status(201).json({
    success: true,
    data: result,
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await authService.loginUser(req.body as LoginInput);
  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const user = await authService.getCurrentUser(req.user.id);
  res.status(200).json({
    success: true,
    data: user,
  });
}

