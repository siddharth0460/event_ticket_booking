import { screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it, vi } from "vitest";
import { MainLayout } from "../components/layout/MainLayout";
import { AppRoutes } from "../routes/AppRoutes";
import { apiClient } from "../services/apiClient";
import * as authService from "../services/authService";
import type { User } from "../types/api.types";
import { TOKEN_STORAGE_KEY } from "../utils/tokenStorage";
import { renderWithProviders } from "./utils/testUtils";

function createFakeJwt(expOffsetSeconds = 3600): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({
      sub: "user-1",
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  );
  return `${header}.${payload}.signature`;
}

const sampleUser: User = {
  id: "user-1",
  name: "Alice Johnson",
  email: "alice@example.com",
  role: "USER",
  createdAt: "2026-12-11T00:00:00.000Z",
};

const sampleAdmin: User = {
  id: "admin-1",
  name: "System Admin",
  email: "admin@example.com",
  role: "ADMIN",
  createdAt: "2026-12-11T00:00:00.000Z",
};

function renderApp(initialEntries: string[]) {
  return renderWithProviders(
    <MainLayout>
      <AppRoutes />
    </MainLayout>,
    { initialEntries }
  );
}

describe("Authentication Pages, Session Handling & Route Guards", () => {
  it("1. handles successful login, shows loading state, stores session token, and redirects", async () => {
    const validToken = createFakeJwt(3600);
    let resolveLogin!: (value: authService.AuthResponseData) => void;
    const loginPromise = new Promise<authService.AuthResponseData>((resolve) => {
      resolveLogin = resolve;
    });

    const loginSpy = vi
      .spyOn(authService, "loginUser")
      .mockReturnValueOnce(loginPromise);
    vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        data: [],
        meta: { page: 1, limit: 9, total: 0, totalPages: 0 },
      },
    });

    const { user } = renderApp(["/login"]);

    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass123");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(loginSpy).toHaveBeenCalledWith({
      email: "alice@example.com",
      password: "StrongPass123",
    });
    expect(screen.getByRole("button", { name: /signing in/i })).toBeDisabled();

    resolveLogin({ user: sampleUser, token: validToken });

    expect(
      await screen.findByRole("heading", { name: /upcoming events/i })
    ).toBeInTheDocument();
    expect(sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBe(validToken);
    expect(screen.getByText("Alice Johnson")).toBeInTheDocument();
  });

  it("2. displays validation errors and API 401 errors on invalid login", async () => {
    const loginSpy = vi.spyOn(authService, "loginUser");
    const { user } = renderApp(["/login"]);

    // Client-side validation check
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(screen.getByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(loginSpy).not.toHaveBeenCalled();

    // Backend 401 API error check
    const unauthorizedError = new AxiosError(
      "Request failed with status code 401",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 401,
        statusText: "Unauthorized",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Invalid email or password",
          },
        },
      }
    );
    loginSpy.mockRejectedValueOnce(unauthorizedError);

    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "WrongPassword1");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid email or password/i
    );
    expect(sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("3. validates registration form fields before calling API", async () => {
    const registerSpy = vi.spyOn(authService, "registerUser");
    const { user } = renderApp(["/register"]);

    await user.type(screen.getByLabelText(/full name/i), "A");
    await user.type(screen.getByLabelText(/email address/i), "invalid-email");
    await user.type(screen.getByLabelText(/^password$/i), "weak");
    await user.type(screen.getByLabelText(/confirm password/i), "different");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      screen.getByText(/name must be at least 2 characters/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(
      screen.getByText(/password must be at least 8 characters/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it("4. handles successful registration without sending role and redirects to /events", async () => {
    const validToken = createFakeJwt(3600);
    const registerSpy = vi
      .spyOn(authService, "registerUser")
      .mockResolvedValueOnce({ user: sampleUser, token: validToken });
    vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        data: [],
        meta: { page: 1, limit: 9, total: 0, totalPages: 0 },
      },
    });

    const { user } = renderApp(["/register"]);

    await user.type(screen.getByLabelText(/full name/i), "Alice Johnson");
    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass123");
    await user.type(screen.getByLabelText(/confirm password/i), "StrongPass123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(registerSpy).toHaveBeenCalledWith({
      name: "Alice Johnson",
      email: "alice@example.com",
      password: "StrongPass123",
    });
    expect(
      await screen.findByRole("heading", { name: /upcoming events/i })
    ).toBeInTheDocument();
    expect(sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBe(validToken);
  });

  it("4b. displays duplicate email 409 API error during registration", async () => {
    const conflictError = new AxiosError(
      "Conflict",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 409,
        statusText: "Conflict",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          success: false,
          error: {
            code: "CONFLICT",
            message: "Email is already registered",
          },
        },
      }
    );
    vi.spyOn(authService, "registerUser").mockRejectedValueOnce(conflictError);

    const { user } = renderApp(["/register"]);
    await user.type(screen.getByLabelText(/full name/i), "Alice Johnson");
    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass123");
    await user.type(screen.getByLabelText(/confirm password/i), "StrongPass123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /email is already registered/i
    );
  });

  it("5. protects authenticated routes and allows valid hydrated sessions", async () => {
    // Unauthenticated access redirects to /login
    renderApp(["/bookings"]);
    expect(
      screen.getByRole("heading", { name: /sign in to your account/i })
    ).toBeInTheDocument();

    // Hydrated session allows /bookings
    sessionStorage.setItem(TOKEN_STORAGE_KEY, createFakeJwt(3600));
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(sampleUser);
    vi.spyOn(apiClient, "get").mockResolvedValue({
      data: { success: true, data: [] },
    });

    renderApp(["/bookings"]);
    expect(
      await screen.findByRole("heading", { name: /my bookings/i })
    ).toBeInTheDocument();
  });

  it("6. rejects expired JWT tokens and renders /unauthorized route cleanly", async () => {
    // Expired token is purged on mount and redirects to /login
    sessionStorage.setItem(TOKEN_STORAGE_KEY, createFakeJwt(-60));
    const getMeSpy = vi.spyOn(authService, "getCurrentUser");

    renderApp(["/bookings"]);

    expect(getMeSpy).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(
      screen.getByRole("heading", { name: /sign in to your account/i })
    ).toBeInTheDocument();

    // Direct /unauthorized route
    renderApp(["/unauthorized"]);
    expect(
      screen.getByRole("heading", { name: /access denied/i })
    ).toBeInTheDocument();
  });

  it("7. blocks non-admin USER from /admin route while allowing ADMIN access", async () => {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, createFakeJwt(3600));
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(sampleUser);
    vi.spyOn(apiClient, "get").mockResolvedValue({
      data: { success: true, data: [] },
    });

    renderApp(["/admin"]);

    expect(
      await screen.findByRole("heading", { name: /access denied/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /admin event dashboard/i })
    ).not.toBeInTheDocument();

    // Admin access succeeds
    sessionStorage.setItem(TOKEN_STORAGE_KEY, createFakeJwt(3600));
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(sampleAdmin);
    vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        data: [],
        meta: { page: 1, limit: 50, total: 0, totalPages: 0 },
      },
    });

    renderApp(["/admin"]);

    expect(
      await screen.findByRole("heading", { name: /admin event dashboard/i })
    ).toBeInTheDocument();
  });

  it("8. logs out the user, clears stored token, and updates navigation", async () => {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, createFakeJwt(3600));
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(sampleUser);
    vi.spyOn(apiClient, "get").mockResolvedValue({
      data: { success: true, data: [] },
    });

    const { user } = renderApp(["/bookings"]);

    expect(
      await screen.findByRole("heading", { name: /my bookings/i })
    ).toBeInTheDocument();
    expect(screen.getByText("Alice Johnson")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /sign out/i }));

    await waitFor(() => {
      expect(sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });
    expect(
      screen.getByRole("heading", { name: /sign in to your account/i })
    ).toBeInTheDocument();
    expect(screen.queryByText("Alice Johnson")).not.toBeInTheDocument();
  });

  it("9. sanitizes unsafe redirect state on LoginPage and falls back to /events", async () => {
    const validToken = createFakeJwt(3600);
    vi.spyOn(authService, "loginUser").mockResolvedValueOnce({
      user: sampleUser,
      token: validToken,
    });
    vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        data: [],
        meta: { page: 1, limit: 9, total: 0, totalPages: 0 },
      },
    });

    const { user } = renderWithProviders(
      <MainLayout>
        <AppRoutes />
      </MainLayout>,
      {
        initialEntries: [
          {
            pathname: "/login",
            state: { from: { pathname: "//evil.example.com" } },
          },
        ],
      }
    );

    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/password/i), "StrongPass123");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(
      await screen.findByRole("heading", { name: /upcoming events/i })
    ).toBeInTheDocument();
  });

  it("10. redirects unauthenticated /events/:id access to login with friendly notice", () => {
    const getSpy = vi.spyOn(apiClient, "get");

    renderApp(["/events/evt-1"]);

    expect(
      screen.getByRole("heading", { name: /sign in to your account/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      /please sign in to continue/i
    );
    expect(getSpy).not.toHaveBeenCalled();
  });

  it("11. toggles password visibility on login and registration forms", async () => {
    const { user } = renderApp(["/login"]);
    const passwordInput = screen.getByLabelText(/^password$/i);
    expect(passwordInput).toHaveAttribute("type", "password");

    const toggleBtn = screen.getByRole("button", { name: /show secret value/i });
    await user.click(toggleBtn);
    expect(passwordInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: /hide secret value/i }));
    expect(passwordInput).toHaveAttribute("type", "password");
  });
});
