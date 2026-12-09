import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorNote } from "../../components/board/bits";
import { useAction } from "../../components/board/useAction";
import { deleteAccount, getAccount, saveAccount, signOut } from "../../ideas/auth.functions";
import { DELETED_MEMBER, LIMITS } from "../../ideas/domain";
import { siteName } from "../../site";

export const Route = createFileRoute("/_board/account")({
  loader: async ({ location }) => {
    const account = await getAccount();
    if (!account) throw redirect({ to: "/signin", search: { next: location.href } });
    return account;
  },
  head: () => ({ meta: [{ title: `Account · Ideas · ${siteName}` }, { name: "robots", content: "noindex" }] }),
  component: AccountPage,
});

function AccountPage() {
  const account = Route.useLoaderData();
  const navigate = useNavigate();
  const [name, setName] = useState(account.name);
  const [notify, setNotify] = useState(account.notify);
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const leave = () => navigate({ to: "/ideas" });

  const save = useAction(
    (data: { name: string; notify: boolean }) => saveAccount({ data }),
    () => setSaved(true),
  );
  const out = useAction(() => signOut(), leave);
  const remove = useAction(() => deleteAccount(), leave);

  return (
    <div className="board-narrow">
      <div className="board-head">
        <h1>
          Account<em>.</em>
        </h1>
        <p className="board-lede">
          Signed in{account.email ? ` as ${account.email}` : ""}
          {account.githubLogin ? ` (GitHub @${account.githubLogin})` : ""}. Your email is never shown on the board.
        </p>
      </div>

      <form
        className="board-form"
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          void save.run({ name, notify });
        }}
      >
        <label className="field">
          <span className="field-label">Display name</span>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.name} required autoComplete="nickname" />
        </label>
        <label className="choice">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} disabled={!account.email} />
          <span>
            <strong>Email me updates</strong>
            <small>
              {account.email
                ? "When an idea you joined gets a date, and after it happens."
                : "GitHub didn't share a verified email, so there is nowhere to send updates."}
            </small>
          </span>
        </label>
        <ErrorNote error={save.error} />
        <div className="form-row">
          <button type="submit" className="btn btn-ink" disabled={save.pending}>
            {save.pending ? "Saving…" : "Save"}
          </button>
          <span className="form-saved" role="status">
            {saved && !save.pending ? "Saved." : ""}
          </span>
        </div>
      </form>

      <section className="account-zone">
        <button type="button" className="btn btn-sm" disabled={out.pending} onClick={() => void out.run(undefined)}>
          Sign out
        </button>
        <ErrorNote error={out.error} />
      </section>

      <section className="account-zone">
        <h2>Delete your account</h2>
        <p>
          This permanently deletes your account, your email, and everything you joined, offered or rated. You can't undo this, and you
          can't sign in again with this email or GitHub account for 24 hours. Ideas and comments you wrote stay on the board, shown as from
          a “{DELETED_MEMBER}”.
        </p>
        {confirming ? (
          <div className="form-row">
            <button type="button" className="btn btn-sm btn-danger" disabled={remove.pending} onClick={() => void remove.run(undefined)}>
              {remove.pending ? "Deleting…" : "Delete my account"}
            </button>
            <button type="button" className="btn btn-sm" autoFocus onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-sm" onClick={() => setConfirming(true)}>
            Delete my account…
          </button>
        )}
        <ErrorNote error={remove.error} />
      </section>
    </div>
  );
}
