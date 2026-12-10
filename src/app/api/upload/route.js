import { NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { protect, requireAdmin } from '@/lib/auth';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif'
};

export async function POST(request) {
  try {
    // Require authenticated admin/owner to prevent anonymous disk abuse
    const user = await protect(request);
    requireAdmin(user);

    const data = await request.formData();
    const file = data.get('file');

    if (!file || typeof file === 'string') {
      return NextResponse.json({ success: false, error: 'No file uploaded' }, { status: 400 });
    }

    // Strict MIME type allowlist (blocks HTML/SVG XSS & executable uploads)
    const safeExt = ALLOWED_MIME_TO_EXT[file.type];
    if (!safeExt) {
      return NextResponse.json(
        { success: false, error: 'Unsupported file type. Only JPEG, PNG, WebP, and AVIF images are allowed.' },
        { status: 400 }
      );
    }

    // Strict file size limit
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { success: false, error: 'File too large. Maximum size is 5MB.' },
        { status: 413 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadDir, { recursive: true });

    // Purely random server-generated filename (completely prevents path traversal)
    const filename = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${safeExt}`;
    const filepath = path.join(uploadDir, filename);

    await writeFile(filepath, buffer);

    return NextResponse.json({ success: true, url: `/uploads/${filename}` });
  } catch (error) {
    console.error('Upload error:', error);
    const status = error.message?.includes('Not authorized as an admin')
      ? 403
      : error.message?.includes('Not authorized')
        ? 401
        : 500;
    return NextResponse.json({ success: false, error: status === 500 ? 'Upload failed' : error.message }, { status });
  }
}
