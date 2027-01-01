import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { approveAndExecuteRefund } from "@/lib/admin/refund-service";
import { RefundRepoError } from "@/lib/repos/refunds";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; refundId: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id, refundId } = await context.params;
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const result = await approveAndExecuteRefund({
      orderId: id,
      refundId,
      simulateFailure: Boolean(body.simulateFailure),
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof RefundRepoError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.httpStatus }
      );
    }
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not approve refund." } },
      { status: 500 }
    );
  }
}
