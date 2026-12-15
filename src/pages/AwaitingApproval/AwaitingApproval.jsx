// pages/AwaitingApproval/AwaitingApproval.jsx
// Shown to a signed-in user until a Director/Admin approves them.
// It updates by itself the moment the approval happens (live listener).
import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { requestAccessAgain } from "../../lib/users";
import { roleLabel } from "../../lib/permissions";
import "../LoginPage/LoginPage.css";

export default function AwaitingApproval() {
  const { user, profile, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const retry = async () => {
    setBusy(true); setErr("");
    try { await requestAccessAgain({ uid: user.uid, email: user.email, name: user.displayName }); }
    catch (e) { setErr(`${e.message}${e.code ? ` (${e.code})` : ""}`); }
    finally { setBusy(false); }
  };

  let title = "Awaiting approval";
  let body = "Your account has been created. A Director or Admin needs to approve it before you can use the app. This page will open automatically once you are approved.";
  let tone = "warn";

  if (!profile) {
    title = "Account not found";
    body = "There is no access record for this login. If you just signed up, wait a few seconds. Otherwise your account may have been removed — please contact a Director or Admin.";
    tone = "error";
  } else if (profile.status === "rejected") {
    title = "Request not approved";
    body = "Your access request was not approved. Please contact a Director or Admin.";
    tone = "error";
  }

  return (
    <div className="auth-shell centered">
      <main className="auth-main">
        <div className="auth-form">
          <div className={`status-mark ${tone}`}>
            {tone === "warn"
              ? <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
              : <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></svg>}
          </div>
          <h1>{title}</h1>
          <p className="login-sub">{body}</p>
          <p className="login-note">
            Signed in as <strong>{profile?.name || user?.email}</strong>
            {profile?.requestedRole && <> · requested role: {roleLabel(profile.requestedRole)}</>}
          </p>
          {err && <div className="msg error">{err}</div>}
          <div className="btn-row">
            {!profile && <button className="btn" onClick={retry} disabled={busy}>{busy ? "Please wait…" : "Send my request again"}</button>}
            <button className="btn secondary" onClick={logout}>Sign out</button>
          </div>
        </div>
      </main>
    </div>
  );
}
