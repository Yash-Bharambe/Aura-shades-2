import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { StoredOrder } from "@/lib/repos/orders";
import {
  REFUND_REASONS,
  inrToPaise,
  paiseToInr,
  type RefundReasonCode,
  type RefundRecord,
  type RefundStatus,
  type RefundSummary,
} from "@/lib/admin/refund-types";

export {
  REFUND_REASONS,
  inrToPaise,
  paiseToInr,
  type RefundReasonCode,
  type RefundRecord,
  type RefundStatus,
  type RefundSummary,
};

export interface RefundAuditLog {
  auditLogId: string;
  orderId: string;
  refundId: string | null;
  actorType: "admin" | "system";
  action: "create" | "approve" | "reject" | "refund" | "fail" | "retry" | "restock";
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  note: string | null;
  createdAt: string;
}

interface IdempotencyEntry {
  scope: string;
  idempotencyKey: string;
  requestHash: string;
  statusCode: number;
  responseBody: Record<string, unknown>;
  createdAt: string;
}

interface RefundStore {
  refunds: RefundRecord[];
  auditLogs: RefundAuditLog[];
  idempotencyKeys: IdempotencyEntry[];
}

export class RefundRepoError extends Error {
  constructor(
    readonly code:
      | "REFUND_CAP_EXCEEDED"
      | "IDEMPOTENCY_CONFLICT"
      | "INVALID_STATE_TRANSITION"
      | "NOT_FOUND"
      | "VALIDATION_FAILED",
    message: string,
    readonly httpStatus: number = 409
  ) {
    super(message);
    this.name = "RefundRepoError";
  }
}

export function hashRequestPayload(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload ?? {}))
    .digest("hex");
}

export function computeRefundSummary(
  order: Pick<StoredOrder, "totalAmount" | "shippingFee">,
  refunds: RefundRecord[],
  mode: "mock" | "live" = getRefundMode()
): RefundSummary {
  const orderTotalPaise = inrToPaise(order.totalAmount);
  const shippingFeePaise = inrToPaise(order.shippingFee);

  let processedPaise = 0;
  let processingPaise = 0;
  let initiatedPaise = 0;
  let failedPaise = 0;
  let pendingRefundCount = 0;

  for (const r of refunds) {
    if (r.status === "processed") processedPaise += r.amountPaise;
    else if (r.status === "processing") {
      processingPaise += r.amountPaise;
      pendingRefundCount++;
    } else if (r.status === "initiated") {
      initiatedPaise += r.amountPaise;
      pendingRefundCount++;
    } else if (r.status === "failed") {
      failedPaise += r.amountPaise;
    }
  }

  return {
    orderTotalPaise,
    shippingFeePaise,
    processedPaise,
    processingPaise,
    initiatedPaise,
    failedPaise,
    remainingUnrefundedPaise: Math.max(0, orderTotalPaise - processedPaise),
    remainingCapPaise: Math.max(
      0,
      orderTotalPaise - processedPaise - processingPaise - initiatedPaise
    ),
    pendingRefundCount,
    mode,
  };
}

export function getRefundMode(): "mock" | "live" {
  return process.env.RAZORPAY_MODE === "live" &&
    Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
    ? "live"
    : "mock";
}

const DEFAULT_FILE = path.join(process.cwd(), "data", "refunds.json");

export function createRefundRepo(file = DEFAULT_FILE) {
  let queue: Promise<void> = Promise.resolve();

  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const result = queue.then(fn, fn);
    queue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  async function readStore(): Promise<RefundStore> {
    try {
      const raw = await fs.readFile(file, "utf8");
      const parsed = JSON.parse(raw) as Partial<RefundStore>;
      return {
        refunds: Array.isArray(parsed.refunds) ? parsed.refunds : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        idempotencyKeys: Array.isArray(parsed.idempotencyKeys)
          ? parsed.idempotencyKeys
          : [],
      };
    } catch {
      return { refunds: [], auditLogs: [], idempotencyKeys: [] };
    }
  }

  async function writeStore(store: RefundStore): Promise<void> {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
    await fs.rename(tmp, file);
  }

  return {
    async listForOrder(orderId: string): Promise<RefundRecord[]> {
      const store = await readStore();
      return store.refunds
        .filter((r) => r.orderId === orderId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async listAll(): Promise<RefundRecord[]> {
      const store = await readStore();
      return store.refunds;
    },

    async findById(refundId: string): Promise<RefundRecord | null> {
      const store = await readStore();
      return store.refunds.find((r) => r.refundId === refundId) ?? null;
    },

    async listAuditLogsForOrder(orderId: string): Promise<RefundAuditLog[]> {
      const store = await readStore();
      return store.auditLogs
        .filter((l) => l.orderId === orderId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async checkIdempotency(
      scope: string,
      idempotencyKey: string,
      requestHash: string
    ): Promise<{ statusCode: number; responseBody: Record<string, unknown> } | null> {
      if (!idempotencyKey) return null;
      const store = await readStore();
      const found = store.idempotencyKeys.find(
        (e) => e.scope === scope && e.idempotencyKey === idempotencyKey
      );
      if (!found) return null;
      if (found.requestHash !== requestHash) {
        throw new RefundRepoError(
          "IDEMPOTENCY_CONFLICT",
          "Idempotency key was already used with a different request payload.",
          409
        );
      }
      return { statusCode: found.statusCode, responseBody: found.responseBody };
    },

    async saveIdempotency(
      scope: string,
      idempotencyKey: string,
      requestHash: string,
      statusCode: number,
      responseBody: Record<string, unknown>
    ): Promise<void> {
      if (!idempotencyKey) return;
      await serial(async () => {
        const store = await readStore();
        const exists = store.idempotencyKeys.some(
          (e) => e.scope === scope && e.idempotencyKey === idempotencyKey
        );
        if (!exists) {
          store.idempotencyKeys.push({
            scope,
            idempotencyKey,
            requestHash,
            statusCode,
            responseBody,
            createdAt: new Date().toISOString(),
          });
          await writeStore(store);
        }
      });
    },

    async createRefund(input: {
      order: Pick<StoredOrder, "orderId" | "orderNumber" | "totalAmount" | "paymentMethod" | "shippingFee">;
      amountPaise: number;
      reasonCode: RefundReasonCode;
      note?: string | null;
      idempotencyKey: string;
      restockItems?: boolean;
      retriedFromRefundId?: string | null;
      actorType?: "admin" | "system";
    }): Promise<RefundRecord> {
      return serial(async () => {
        const store = await readStore();
        const orderRefunds = store.refunds.filter(
          (r) => r.orderId === input.order.orderId
        );

        // Enforce cap across initiated + processing + processed
        const summary = computeRefundSummary(input.order, orderRefunds);
        if (input.amountPaise <= 0) {
          throw new RefundRepoError(
            "VALIDATION_FAILED",
            "Refund amount must be greater than ₹0.00.",
            400
          );
        }
        if (input.amountPaise > summary.remainingCapPaise) {
          throw new RefundRepoError(
            "REFUND_CAP_EXCEEDED",
            `Refund amount ₹${paiseToInr(input.amountPaise)} exceeds remaining refundable cap ₹${paiseToInr(summary.remainingCapPaise)}.`,
            409
          );
        }

        const now = new Date().toISOString();
        const record: RefundRecord = {
          refundId: `ref-${randomUUID()}`,
          orderId: input.order.orderId,
          orderNumber: input.order.orderNumber,
          gateway: input.order.paymentMethod === "cod" ? "cod" : "razorpay",
          gatewayRefundId: null,
          amountPaise: input.amountPaise,
          amount: paiseToInr(input.amountPaise),
          status: "initiated",
          reasonCode: input.reasonCode,
          note: input.note?.trim() || null,
          idempotencyKey: input.idempotencyKey,
          restockItems: Boolean(input.restockItems),
          approvedAt: null,
          processedAt: null,
          retriedFromRefundId: input.retriedFromRefundId ?? null,
          createdAt: now,
          updatedAt: now,
        };

        store.refunds.unshift(record);
        store.auditLogs.unshift({
          auditLogId: randomUUID(),
          orderId: input.order.orderId,
          refundId: record.refundId,
          actorType: input.actorType ?? "admin",
          action: input.retriedFromRefundId ? "retry" : "create",
          beforeState: null,
          afterState: {
            status: record.status,
            amount: record.amount,
            reasonCode: record.reasonCode,
          },
          note: record.note,
          createdAt: now,
        });

        await writeStore(store);
        return record;
      });
    },

    async transitionRefund(
      refundId: string,
      patch: Partial<
        Pick<
          RefundRecord,
          | "status"
          | "gatewayRefundId"
          | "approvedAt"
          | "processedAt"
          | "failureReason"
          | "rejectionReason"
          | "payoutMethod"
          | "utrReference"
          | "payoutDetailsMasked"
        >
      >,
      audit: {
        action: RefundAuditLog["action"];
        note?: string | null;
        actorType?: "admin" | "system";
      },
      allowedFrom?: RefundStatus[]
    ): Promise<RefundRecord> {
      return serial(async () => {
        const store = await readStore();
        const idx = store.refunds.findIndex((r) => r.refundId === refundId);
        if (idx === -1) {
          throw new RefundRepoError("NOT_FOUND", "Refund not found.", 404);
        }
        const current = store.refunds[idx];
        if (allowedFrom && !allowedFrom.includes(current.status)) {
          throw new RefundRepoError(
            "INVALID_STATE_TRANSITION",
            `Cannot transition refund from ${current.status} to ${patch.status ?? current.status}.`,
            409
          );
        }

        const now = new Date().toISOString();
        const updated: RefundRecord = {
          ...current,
          ...patch,
          updatedAt: now,
        };
        store.refunds[idx] = updated;
        store.auditLogs.unshift({
          auditLogId: randomUUID(),
          orderId: updated.orderId,
          refundId: updated.refundId,
          actorType: audit.actorType ?? "admin",
          action: audit.action,
          beforeState: {
            status: current.status,
            gatewayRefundId: current.gatewayRefundId,
          },
          afterState: {
            status: updated.status,
            gatewayRefundId: updated.gatewayRefundId,
            amount: updated.amount,
          },
          note: audit.note ?? null,
          createdAt: now,
        });

        await writeStore(store);
        return updated;
      });
    },
  };
}

export const refundRepo = createRefundRepo();
