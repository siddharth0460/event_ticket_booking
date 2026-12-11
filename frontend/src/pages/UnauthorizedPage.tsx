import { Link } from "react-router-dom";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";

export function UnauthorizedPage() {
  return (
    <EmptyState
      title="Access Denied"
      description="Administrator privileges are required to view this page."
      action={
        <Link to="/events">
          <Button variant="primary">Browse Events</Button>
        </Link>
      }
    />
  );
}
