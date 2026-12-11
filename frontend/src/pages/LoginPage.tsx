import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { ErrorAlert } from "../components/common/ErrorAlert";
import { Input } from "../components/common/Input";
import { useAuth } from "../hooks/useAuth";
import { getApiErrorMessage } from "../utils/errorParser";
import { consumeAuthNotice } from "../utils/tokenStorage";
import {
  validateLoginForm,
  type LoginFormValues,
  type ValidationErrors,
} from "../utils/validators";

interface LocationState {
  from?: { pathname: string };
  reason?: string;
}

function getSafeRedirectPath(
  candidate: string | undefined,
  fallback: string
): string {
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }
  return candidate;
}

export function LoginPage() {
  const { isAuthenticated, isAdmin, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;

  const [values, setValues] = useState<LoginFormValues>({
    email: "",
    password: "",
  });
  const [fieldErrors, setFieldErrors] = useState<
    ValidationErrors<LoginFormValues>
  >({});
  const [infoNotice, setInfoNotice] = useState<string | null>(() => {
    const expiredNotice = consumeAuthNotice();
    if (expiredNotice) {
      return expiredNotice;
    }
    if (state?.reason === "auth_required") {
      return "Please sign in to continue.";
    }
    return null;
  });
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    const expiredNotice = consumeAuthNotice();
    if (expiredNotice) {
      setInfoNotice(expiredNotice);
    } else if (state?.reason === "auth_required") {
      setInfoNotice("Please sign in to continue.");
    }
  }, [state]);

  if (isAuthenticated) {
    return <Navigate to={isAdmin ? "/admin" : "/events"} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApiError(null);
    setInfoNotice(null);

    const errors = validateLoginForm(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const authenticatedUser = await login(values);
      const fallbackPath =
        authenticatedUser.role === "ADMIN" ? "/admin" : "/events";
      const targetPath = getSafeRedirectPath(
        state?.from?.pathname,
        fallbackPath
      );
      navigate(targetPath, { replace: true });
    } catch (err) {
      setApiError(
        getApiErrorMessage(err, "Invalid email or password. Please try again.")
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-2xl border border-slate-200 border-t-4 border-t-indigo-600 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
            EventPass
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Sign in to your account
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Book event tickets and manage your reservations.
          </p>
        </div>

        {infoNotice && !apiError && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-sm font-medium text-indigo-900"
          >
            {infoNotice}
          </div>
        )}

        {apiError && (
          <div className="mb-5">
            <ErrorAlert title="Sign in failed" message={apiError} />
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={values.email}
            onChange={(e) => {
              setValues((prev) => ({ ...prev, email: e.target.value }));
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
            error={fieldErrors.email}
          />

          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            showPasswordToggle
            value={values.password}
            onChange={(e) => {
              setValues((prev) => ({ ...prev, password: e.target.value }));
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={fieldErrors.password}
          />

          <Button
            type="submit"
            size="lg"
            isLoading={isSubmitting}
            className="w-full"
          >
            {isSubmitting ? "Signing in..." : "Sign In"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Don&apos;t have an account?{" "}
          <Link
            to="/register"
            className="rounded font-semibold text-indigo-700 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
