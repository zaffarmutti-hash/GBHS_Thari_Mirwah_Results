import { fetchStudentResult } from '../../../../lib/db';
import { publicOrigin } from '../../../../lib/doc-verify';
import { buildSingleResultCardPdf } from '../../../../lib/pdf-documents';
import { pdfFileResponse } from '../../../../lib/pdf-engine';
import { CLASSES } from '../../../../lib/subjects';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const cls = String(searchParams.get('class') || '').trim();
  const seat = String(searchParams.get('seat') || '').trim();
  if (!CLASSES.includes(cls) || !seat) {
    return Response.json({ error: 'Enter a valid class and seat number.' }, { status: 400 });
  }
  try {
    const data = await fetchStudentResult({ cls, seat });
    if (!data) {
      return Response.json({ error: 'No student found for that class and seat number.' }, { status: 404 });
    }
    const built = await buildSingleResultCardPdf({ origin: publicOrigin(request), data });
    return pdfFileResponse(built.buffer, built.filename);
  } catch (err) {
    if (err?.code === 'NO_DB_URL') {
      return Response.json({ error: 'Results database is not connected yet.' }, { status: 503 });
    }
    console.error('Public result PDF failed:', err.message);
    return Response.json({ error: 'Could not prepare the result card PDF.' }, { status: 500 });
  }
}
