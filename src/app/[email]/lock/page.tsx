"use client";

import { use, useState } from "react";
import OtpCodeBoxes from "../../../components/OtpCodeBoxes";

export default function RemoteLockPage({
  params,
}: {
  params: Promise<{ email: string }>;
}) {
  const { email: rawEmail } = use(params);
  const email = decodeURIComponent(rawEmail || "").trim().toLowerCase();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [triesLeft, setTriesLeft] = useState<number | null>(null);
  const [done, setDone] = useState<"locked" | "loggedOut" | "forcedOut" | null>(null);

  const submit = async (value: string) => {
    if (busy || done) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/remote-lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, pin: value }),
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
        locked?: boolean;
        loggedOut?: boolean;
        logout?: boolean;
        triesLeft?: number;
      } | null;
      if (typeof result?.triesLeft === "number") setTriesLeft(result.triesLeft);
      if (result?.loggedOut) {
        setDone("loggedOut");
        return;
      }
      if (result?.logout) {
        setError(result.error || "Too many wrong PINs. Every open session was signed out.");
        setDone("forcedOut");
        return;
      }
      if (result?.locked) {
        setDone("locked");
        return;
      }
      setPin("");
      setError(result?.error || "That PIN is not right.");
    } catch {
      setError("The lock could not be reached. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-panel-lock" role="dialog" aria-modal="true" aria-labelledby="remote-lock-title">
      <div className="admin-panel-lock-stage">
        <div className="admin-panel-lock-brand">
          <img src="/fb-mark.png" alt="" className="admin-panel-lock-logo" />
        </div>
        <div className="admin-panel-lock-card">
          <div className="admin-panel-lock-body">
            <h1 id="remote-lock-title" className="admin-panel-lock-title">Lock this account</h1>
            <p className="admin-panel-lock-detail">
              {done === "locked"
                ? "The PIN matched. Every open panel for this account locks now."
                : done === "loggedOut"
                  ? "The lock could not be saved, so every open session was signed out."
                  : done === "forcedOut"
                    ? error
                    : `Enter the panel PIN for ${email}.`}
            </p>
            {done ? null : (
              <OtpCodeBoxes
                value={pin}
                onChange={setPin}
                onComplete={(value) => void submit(value)}
                length={4}
                disabled={busy || !email.includes("@")}
                autoFocus
                invalid={Boolean(error)}
                autoComplete="off"
                variant="pin"
              />
            )}
            {error && !done ? <p className="admin-panel-lock-error">{error}</p> : null}
            {!done && triesLeft != null ? (
              <p className="admin-panel-lock-tries">
                {triesLeft} {triesLeft === 1 ? "try" : "tries"} left before sign-out.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
