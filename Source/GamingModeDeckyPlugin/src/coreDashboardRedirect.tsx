import { SP_REACT as React } from "./decky";

// Eternal Core 3.4.17 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): the Dashboard is gone; its old route stays for
// one release and only redirects to Steam Settings > Core (the redirect takes the route's place in Steam's history, so
// Back never comes back to it). Remove the route in the release after 3.4.17.
export const DASHBOARD_ROUTE = "/playhub-dashboard";
export const DASHBOARD_REDIRECT_UNTIL = "3.4.18";

export function DashboardRedirect({ open }: { open: (options: { replace: boolean }) => void }) {
  React.useEffect(() => { try { open({ replace: true }); } catch { /* Steam stays where it is. */ } }, []);
  return null;
}
