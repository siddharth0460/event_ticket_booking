import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { EmptyState } from "../components/common/EmptyState";
import { LoadingSpinner } from "../components/common/LoadingSpinner";
import { useAuth } from "../hooks/useAuth";
import { AdminDashboardPage } from "../pages/AdminDashboardPage";
import { HomePage } from "../pages/HomePage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { UnauthorizedPage } from "../pages/UnauthorizedPage";
import { RoleBasedRoute } from "./RoleBasedRoute";

function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: ReactNode;
  requireAdmin?: boolean;
}) {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingSpinner fullPage label="Restoring session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

function PlaceholderRoute({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return <EmptyState title={title} description={description} />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route
        path="/events"
        element={
          <PlaceholderRoute
            title="Upcoming Events"
            description="Event browsing and search views will be connected here."
          />
        }
      />
      <Route
        path="/login"
        element={
          <PlaceholderRoute
            title="Sign In"
            description="User authentication form will be implemented here."
          />
        }
      />
      <Route
        path="/register"
        element={
          <PlaceholderRoute
            title="Create Account"
            description="User registration form will be implemented here."
          />
        }
      />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route
        path="/bookings"
        element={
          <ProtectedRoute>
            <PlaceholderRoute
              title="My Bookings"
              description="Authenticated booking history and cancellation views will be mounted here."
            />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <RoleBasedRoute allowedRoles={["ADMIN"]}>
            <AdminDashboardPage />
          </RoleBasedRoute>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
