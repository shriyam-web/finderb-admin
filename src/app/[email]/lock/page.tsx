import RemoteLockForm, { LockFrame } from "./RemoteLockForm";
import { findLockAccount, lockEmail } from "../../../lib/remoteLockAccount";

export const dynamic = "force-dynamic";

export default async function RemoteLockPage({
  params,
}: {
  params: Promise<{ email: string }>;
}) {
  const { email: rawEmail } = await params;
  const email = lockEmail(rawEmail);
  const account = await findLockAccount(email);

  if (account.status === "ready") {
    return <RemoteLockForm email={email} />;
  }
  if (account.status === "disabled") {
    return (
      <LockFrame
        title="This account is turned off"
        detail={`${email} is not an active admin account, so this link cannot lock a panel.`}
      />
    );
  }
  if (account.status === "unavailable") {
    return (
      <LockFrame
        title="The account could not be checked"
        detail="Try this lock link again in a moment."
      />
    );
  }
  if (account.status === "invalid") {
    return (
      <LockFrame
        title="This lock link is not valid"
        detail="The address in this link is not an admin email."
      />
    );
  }
  return (
    <LockFrame
      title="No account for this link"
      detail={`No admin account uses ${email}. Check the address and open the lock link again.`}
    />
  );
}
