import { Link } from "react-router-dom";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";

export function NotFoundPage() {
  return (
    <EmptyState
      title="Page not found"
      description="The page you requested does not exist or has been moved."
      action={
        <Link to="/">
          <Button variant="primary">Back to Home</Button>
        </Link>
      }
    />
  );
}
