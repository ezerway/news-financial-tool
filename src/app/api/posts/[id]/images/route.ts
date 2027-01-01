import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import db, { logActivity } from '@/lib/db';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';
import {
  PostImageAspect,
  PostImageStyleTheme,
  generateAndAttachImageForPost,
  getPostImagesDir,
  isValidPostImageStyleTheme,
  parsePostImagePaths,
} from '@/services/post-image-generator';

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_IMAGES_PER_POST = 10;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const requestProfileId = resolveRequestProfileId(req);
    const { id } = await params;
    const row = db
      .prepare('SELECT id, profile_id, image_paths FROM posts WHERE id = ?')
      .get(id) as { id: string; profile_id?: string; image_paths?: string | null } | undefined;

    if (!row) {
      return NextResponse.json({ success: false, error: 'Post not found' }, { status: 404 });
    }

    const activeProfileId = row.profile_id || requestProfileId;
    return await runWithProfile(activeProfileId, async () => {
    const contentType = req.headers.get('content-type') || '';

    // Mode 1: Upload manual images via multipart/form-data
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const rawFiles = [...formData.getAll('files'), ...formData.getAll('file')].filter(
        (v): v is File => v instanceof File && v.size > 0
      );

      if (rawFiles.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Vui lòng chọn ít nhất 1 file hình ảnh (PNG, JPG, WebP).' },
          { status: 400 }
        );
      }

      const currentPaths = parsePostImagePaths(row.image_paths);
      if (currentPaths.length + rawFiles.length > MAX_IMAGES_PER_POST) {
        return NextResponse.json(
          { success: false, error: `Mỗi bài viết tối đa ${MAX_IMAGES_PER_POST} hình ảnh.` },
          { status: 400 }
        );
      }

      const dir = getPostImagesDir();
      const addedPaths: string[] = [];

      for (let i = 0; i < rawFiles.length; i++) {
        const file = rawFiles[i];
        const extFromMime = ALLOWED_MIME_EXT[file.type.toLowerCase()];
        const extFromName = path.extname(file.name || '').toLowerCase();
        const ext =
          extFromMime ||
          (['.png', '.jpg', '.jpeg', '.webp'].includes(extFromName) ? extFromName : '');

        if (!ext) {
          return NextResponse.json(
            { success: false, error: `Định dạng ảnh không hỗ trợ: ${file.name}` },
            { status: 400 }
          );
        }
        if (file.size > MAX_IMAGE_BYTES) {
          return NextResponse.json(
            { success: false, error: `Ảnh "${file.name}" vượt quá giới hạn 10MB.` },
            { status: 400 }
          );
        }

        const safeName = `upload_${id}_${Date.now()}_${i}${ext}`;
        const absPath = path.join(dir, safeName);
        const buf = Buffer.from(await file.arrayBuffer());
        fs.writeFileSync(absPath, buf);
        addedPaths.push(`storage/post-images/${safeName}`);
      }

      const nextPaths = [...currentPaths, ...addedPaths];
      db.prepare('UPDATE posts SET image_paths = ? WHERE id = ?').run(
        JSON.stringify(nextPaths),
        id
      );

      logActivity('INFO', 'POST_IMAGE', `Đã tải lên thủ công ${addedPaths.length} ảnh cho bài viết [${id}].`);
      return NextResponse.json({
        success: true,
        added: addedPaths,
        image_paths: nextPaths,
      });
    }

    // Mode 2: Auto-generate / regenerate branded Infographic or News Card via JSON body
    const body = await req.json().catch(() => ({}));
    const aspect: PostImageAspect | undefined =
      body.aspect === '1:1' || body.aspect === '4:5' ? body.aspect : undefined;
    const styleTheme: PostImageStyleTheme | 'random' | undefined =
      body.styleTheme === 'random' || isValidPostImageStyleTheme(body.styleTheme)
        ? body.styleTheme
        : undefined;

    const generated = await generateAndAttachImageForPost(id, { aspect, styleTheme });
    return NextResponse.json({
      success: true,
      imagePath: generated.imagePath,
      image_paths: generated.imagePaths,
    });
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const row = db
      .prepare('SELECT id, image_paths FROM posts WHERE id = ?')
      .get(id) as { id: string; image_paths?: string | null } | undefined;

    if (!row) {
      return NextResponse.json({ success: false, error: 'Post not found' }, { status: 404 });
    }

    const targetPath =
      req.nextUrl.searchParams.get('path') ||
      (await req.json().catch(() => ({})))?.path ||
      null;

    const currentPaths = parsePostImagePaths(row.image_paths);
    const dir = getPostImagesDir();

    let nextPaths: string[] = [];
    const toDelete: string[] = [];

    if (targetPath && typeof targetPath === 'string') {
      const targetBase = path.basename(targetPath);
      for (const p of currentPaths) {
        if (p === targetPath || path.basename(p) === targetBase) {
          toDelete.push(p);
        } else {
          nextPaths.push(p);
        }
      }
    } else {
      toDelete.push(...currentPaths);
      nextPaths = [];
    }

    for (const delPath of toDelete) {
      try {
        const full = path.join(dir, path.basename(delPath));
        if (fs.existsSync(full)) fs.unlinkSync(full);
      } catch {}
    }

    db.prepare('UPDATE posts SET image_paths = ? WHERE id = ?').run(
      JSON.stringify(nextPaths),
      id
    );

    return NextResponse.json({
      success: true,
      removedCount: toDelete.length,
      image_paths: nextPaths,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
