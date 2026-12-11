import { Route, Routes } from "react-router-dom";
import { EmptyState } from "../components/common/EmptyState";
import { HomePage } from "../pages/HomePage";
import { LoginPage } from "../pages/LoginPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { RegisterPage } from "../pages/RegisterPage";
import { UnauthorizedPage } from "../pages/UnauthorizedPage";
import { ProtectedRoute } from "./ProtectedRoute";
import { RoleBasedRoute } from "./RoleBasedRoute";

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
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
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
            <PlaceholderRoute
              title="Admin Event Dashboard"
              description="Admin event management tools will be mounted here."
            />
          </RoleBasedRoute>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
