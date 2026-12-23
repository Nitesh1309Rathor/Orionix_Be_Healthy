import { Check, PackageCheck, CircleX, RotateCcw } from "lucide-react";
import type { OrderStatus } from "@/lib/types";

const steps: { status: OrderStatus; label: string; description: string }[] = [
  { status: "PENDING", label: "Pending", description: "Your order has been placed and is waiting for confirmation." },
  { status: "CONFIRMED", label: "Confirmed", description: "Your order has been confirmed by the store." },
  { status: "SHIPPED", label: "Shipped", description: "Your order has been marked as shipped." },
  { status: "DELIVERED", label: "Delivered", description: "Your order has been marked as delivered." },
];

// PROCESSING is kept for older orders, but is displayed as Confirmed.
export function displayStatus(status: OrderStatus): OrderStatus {
  return status === "PROCESSING" ? "CONFIRMED" : status;
}

export const statusLabels: Record<OrderStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PROCESSING: "Confirmed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};

export function OrderTimeline({ status }: { status: OrderStatus }) {
  if (status === "CANCELLED" || status === "RETURNED") {
    const Icon = status === "CANCELLED" ? CircleX : RotateCcw;
    return <div className="order-terminal-status"><Icon size={21} aria-hidden="true" /><div><strong>Order {status.toLowerCase()}</strong><p>{status === "CANCELLED" ? "This order has been cancelled." : "This order has been marked as returned."}</p></div></div>;
  }

  const current = steps.findIndex((step) => step.status === displayStatus(status));
  return <>
    <ol className="order-timeline" aria-label="Order progress">
      {steps.map((step, index) => {
        const complete = index < current;
        const active = index === current;
        return <li className={`${complete ? "is-complete" : active ? "is-current" : ""} status-${step.status.toLowerCase()}`} key={step.status} aria-current={active ? "step" : undefined}>
          <span className="order-timeline-icon">{complete ? <Check size={15} aria-hidden="true" /> : active && status === "DELIVERED" ? <PackageCheck size={15} aria-hidden="true" /> : <span />}</span>
          <span className="order-timeline-copy"><strong>{step.label}</strong>{active && <small>Current status</small>}</span>
        </li>;
      })}
    </ol>
    {current >= 0 && <p className="order-current-description" role="status">{steps[current].description}</p>}
  </>;
}
