import { bad, body, fail, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { deletePayment, getBooking, getPayment, logAudit, setRejected, verifyPayment } from '@/lib/repo';
import { destroyImage } from '@/lib/cloudinary';

type Ctx = { params: Promise<{ id: string; pid: string }> };

/** Verify a payment the client sent. */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id, pid } = await params;
    const payment = await getPayment(id, pid);
    if (!payment) return bad('That payment is no longer there.', 404);

    const { action } = await body<{ action?: string }>(req);
    if (action !== 'verify') return bad('Unknown action.');
    if (payment.verified) return ok({ booking: await getBooking(id) });

    await verifyPayment(id, pid, admin.id);
    await setRejected(id, false);
    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'payment.verified',
      entityType: 'booking',
      entityId: id,
      summary: `Verified payment of ₹${payment.amount} on ${id}`,
      beforeData: payment,
    });
    return ok({ booking: await getBooking(id) });
  } catch (e) {
    return fail(e);
  }
}

/**
 * Removes a payment. With ?reject=1 the client page asks them to pay again.
 * The screenshot is deleted from Cloudinary at the same time.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id, pid } = await params;
    const payment = await getPayment(id, pid);
    if (!payment) return bad('That payment is no longer there.', 404);

    if (payment.shotId) await destroyImage(payment.shotId);
    await deletePayment(id, pid);

    const reject = new URL(req.url).searchParams.get('reject') === '1';
    if (reject) await setRejected(id, true);

    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: reject ? 'payment.rejected' : 'payment.removed',
      entityType: 'booking',
      entityId: id,
      summary: `${reject ? 'Rejected' : 'Removed'} payment of ₹${payment.amount} on ${id}`,
      beforeData: payment,
    });

    return ok({ booking: await getBooking(id) });
  } catch (e) {
    return fail(e);
  }
}
