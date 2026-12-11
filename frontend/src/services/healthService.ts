import { apiClient } from "./apiClient";

export interface HealthCheckResult {
  status: string;
  message: string;
}

export async function fetchApiHealth(): Promise<HealthCheckResult> {
  const response = await apiClient.get<HealthCheckResult>("/health");
  return response.data;
}
