import { parseFinderbTimestamp } from "@/lib/formatDateTime";
import {
  formatDateTime,
  type PaymentRecord,
  type SubscriptionLifecycle,
} from "@/lib/paymentUtils";

export function laterCompletedPayment(
  payment: PaymentRecord,
  all: PaymentRecord[],
): PaymentRecord | undefined {
  const createdMs = parseFinderbTimestamp(payment.createdAt)?.getTime() ?? 0;
  return all.find(
    (other) =>
      other.id !== payment.id &&
      other.businessId === payment.businessId &&
      other.status === "completed" &&
      (parseFinderbTimestamp(other.createdAt)?.getTime() ?? 0) >= createdMs,
  );
}

export function markAttemptedPayments(payments: PaymentRecord[]): PaymentRecord[] {
  return payments.map((payment) =>
    payment.status === "pending" && laterCompletedPayment(payment, payments)
      ? { ...payment, status: "attempted" }
      : payment,
  );
}

export function paymentStatusReason(
  payment: PaymentRecord,
  all: PaymentRecord[],
): string | null {
  if (payment.status === "failed") return "The bank or Razorpay declined this payment";
  if (payment.status === "cancelled") {
    return "Merchant closed checkout, or left it past the window, so this attempt can no longer be paid";
  }
  if (payment.status === "attempted") {
    const paid = laterCompletedPayment(payment, all);
    return paid
      ? `Not completed — merchant paid on ${formatDateTime(paid.createdAt)} in a later attempt`
      : "Not completed — merchant paid in a later attempt";
  }
  if (payment.status === "refunded") return "Payment was refunded";
  if (payment.status !== "pending") return null;

  if (payment.paymentId) return "Money is with Razorpay and confirmation is still pending";
  if (payment.paymentType === "subscription_renewal") return "Renewal debit is still with the bank";
  if (payment.paymentType === "subscription_auth") return "Checkout is still open for the autopay approval";
  return "Checkout is still open — the merchant can still pay this attempt";
}

export function statusBadgeClass(status: string) {
  if (status === "completed")
    return "bg-emerald-500/10 text-emerald-700 border-emerald-200/80";
  if (status === "pending")
    return "bg-amber-500/10 text-amber-800 border-amber-200/80";
  if (status === "failed")
    return "bg-rose-500/10 text-rose-700 border-rose-200/80";
  if (status === "cancelled")
    return "bg-slate-500/10 text-slate-600 border-slate-200/80";
  if (status === "refunded")
    return "bg-violet-500/10 text-violet-700 border-violet-200/80";
  if (status === "attempted")
    return "bg-slate-400/10 text-slate-600 border-slate-200/80";
  return "bg-slate-500/10 text-slate-600 border-slate-200/80";
}

export function lifecycleBadgeClass(lifecycle: SubscriptionLifecycle) {
  if (lifecycle === "active")
    return "bg-emerald-500/10 text-emerald-700 border-emerald-200/80";
  if (lifecycle === "expired")
    return "bg-rose-500/10 text-rose-700 border-rose-200/80";
  if (lifecycle === "refunded")
    return "bg-violet-500/10 text-violet-700 border-violet-200/80";
  if (lifecycle === "unpaid")
    return "bg-slate-500/10 text-slate-600 border-slate-200/80";
  return "bg-amber-500/10 text-amber-800 border-amber-200/80";
}

export function formatDayInput(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date(`${value}T00:00:00+05:30`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}