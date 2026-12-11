import type { ApiSuccessResponse, User } from "../types/api.types";
import { apiClient } from "./apiClient";

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResponseData {
  user: User;
  token: string;
}

export async function registerUser(
  payload: RegisterPayload
): Promise<AuthResponseData> {
  const response = await apiClient.post<ApiSuccessResponse<AuthResponseData>>(
    "/auth/register",
    {
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
    }
  );
  return response.data.data;
}

export async function loginUser(
  payload: LoginPayload
): Promise<AuthResponseData> {
  const response = await apiClient.post<ApiSuccessResponse<AuthResponseData>>(
    "/auth/login",
    {
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
    }
  );
  return response.data.data;
}

export async function getCurrentUser(): Promise<User> {
  const response = await apiClient.get<ApiSuccessResponse<User>>("/auth/me");
  return response.data.data;
}
