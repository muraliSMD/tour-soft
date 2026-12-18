import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Academy from '@/models/Academy';
import { ensureTournamentSlugs } from '@/lib/tournamentSlug';

export async function GET(request, { params }) {
  try {
    await connectDB();
    const { id } = await params;

    // Resolve academy by _id, tenantId, or slug
    let academy;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
        academy = await Academy.findById(id);
    } else if (id.startsWith('ten_')) {
        academy = await Academy.findOne({ tenantId: id });
    } else {
        academy = await Academy.findOne({ slug: id });
    }

    if (!academy) {
        return NextResponse.json({ success: false, error: 'Academy not found' }, { status: 404 });
    }

    const tournaments = await Tournament.find({ tenantId: academy.tenantId })
      .sort({ createdAt: -1 });
    await ensureTournamentSlugs(Tournament, tournaments);

    return NextResponse.json({ success: true, count: tournaments.length, data: tournaments });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Server Error' }, { status: 500 });
  }
}
