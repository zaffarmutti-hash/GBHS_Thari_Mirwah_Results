import { listInquiries, saveInquiry } from '../../../lib/db';
import { isStaffAuthenticated, unauthorizedStaffResponse } from '../../../lib/staff-auth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (!isStaffAuthenticated(request)) return unauthorizedStaffResponse();
  try {
    const rows = await listInquiries();
    return Response.json({ inquiries: rows }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err?.code === 'NO_DB_URL') {
      return Response.json({ error: 'Database is not connected yet.', inquiries: [] }, { status: 503 });
    }
    return Response.json({ error: 'Could not load inquiries.', inquiries: [] }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const name = String(body?.name || '').trim();
    const phone = String(body?.phone || '').trim();
    const message = String(body?.message || '').trim();
    if (!name || !phone || !message) {
      return Response.json({ error: 'Name, phone and a short message are required.' }, { status: 400 });
    }
    await saveInquiry({
      name,
      phone,
      email: String(body?.email || '').trim(),
      classInterest: String(body?.classInterest || '').trim(),
      message,
    });
    return Response.json({ ok: true });
  } catch (err) {
    if (err?.code === 'NO_DB_URL') {
      return Response.json({ error: 'Office inbox is offline until DATABASE_URL is set.' }, { status: 503 });
    }
    console.error('Inquiry save failed:', err.message);
    return Response.json({ error: 'Could not send the message. Please visit the office.' }, { status: 500 });
  }
}
