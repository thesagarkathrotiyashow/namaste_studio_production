import { bad, fail, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { clearPaymentShot, getBooking, getPayment, logAudit } from '@/lib/repo';
import { destroyImage } from '@/lib/cloudinary';

type Ctx = { params: Promise<{ id: string; pid: string }> };

/**
 * Deletes just the screenshot and keeps the payment.
 * Once the studio has checked the money arrived, the image is not needed,
 * so this is how storage stays small.
 */
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const admin = await requireAdmin();
    const { id, pid } = await params;
    const payment = await getPayment(id, pid);
    if (!payment) return bad('That payment is no longer there.', 404);
    if (!payment.shot && !payment.shotId) return ok({ booking: await getBooking(id) });

    if (payment.shotId) await destroyImage(payment.shotId);
    await clearPaymentShot(id, pid);
    await logAudit({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: 'payment.screenshot_deleted',
      entityType: 'booking',
      entityId: id,
      summary: `Deleted payment screenshot for ₹${payment.amount} on ${id}`,
    });
    return ok({ booking: await getBooking(id) });
  } catch (e) {
    return fail(e);
  }
}
