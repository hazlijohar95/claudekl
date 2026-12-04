import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { BoardShell } from "../components/board/BoardShell";
import { getViewer } from "../ideas/auth.functions";
import { siteName } from "../site";

/** Everything on the ideas board shares this frame and knows who is looking. */
export const Route = createFileRoute("/_board")({
  beforeLoad: async ({ location }) => {
    const viewer = await getViewer();
    // A new member picks a display name before doing anything else.
    if (viewer && viewer.name === null && location.pathname !== "/welcome") {
      throw redirect({ to: "/welcome", search: { next: location.href } });
    }
    return { viewer };
  },
  head: () => ({ meta: [{ title: `Ideas · ${siteName}` }] }),
  component: BoardLayout,
});

function BoardLayout() {
  const { viewer } = Route.useRouteContext();
  return (
    <BoardShell viewer={viewer}>
      <Outlet />
    </BoardShell>
  );
}
