import type { OrderStatus } from "@repo/shared";
import { Badge, type Tone } from "./ui/badge";

export const statusName: Record<OrderStatus, string> = { PENDING: "Received", CONFIRMED: "Confirmed", SHIPPED: "On its way", DELIVERED: "Delivered", CANCELLED: "Cancelled" };
const tones: Record<OrderStatus, Tone> = { PENDING: "yellow", CONFIRMED: "blue", SHIPPED: "blue", DELIVERED: "green", CANCELLED: "red" };
export const StatusBadge = ({ status }: { status: OrderStatus }) => <Badge tone={tones[status]}>{statusName[status]}</Badge>;
