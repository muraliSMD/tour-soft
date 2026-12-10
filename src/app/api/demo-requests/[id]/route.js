import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import DemoRequest from '@/models/DemoRequest';
import { protect } from '@/lib/auth';

// PUT /api/demo-requests/[id] - Owner updates status or notes
export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        if (user.role !== 'owner') {
            return NextResponse.json({ message: 'Only platform owners can update demo requests' }, { status: 403 });
        }

        await connectDB();
        const { id } = await params;
        const body = await req.json();

        const demoRequest = await DemoRequest.findById(id);
        if (!demoRequest) {
            return NextResponse.json({ message: 'Demo request not found' }, { status: 404 });
        }

        if (body.status) demoRequest.status = body.status;
        if (body.ownerNotes !== undefined) demoRequest.ownerNotes = body.ownerNotes;

        await demoRequest.save();
        return NextResponse.json({ success: true, data: demoRequest });
    } catch (error) {
        console.error('Error updating demo request:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// DELETE /api/demo-requests/[id] - Owner removes a demo request
export async function DELETE(req, { params }) {
    try {
        const user = await protect(req);
        if (user.role !== 'owner') {
            return NextResponse.json({ message: 'Only platform owners can delete demo requests' }, { status: 403 });
        }

        await connectDB();
        const { id } = await params;
        const deleted = await DemoRequest.findByIdAndDelete(id);
        if (!deleted) {
            return NextResponse.json({ message: 'Demo request not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: 'Demo request deleted' });
    } catch (error) {
        console.error('Error deleting demo request:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
