import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join, resolve } from 'path';

/** Detect the real image type from magic bytes — never trust the client's mimetype. */
function detectImageType(buf: Buffer): 'jpg' | 'png' | 'gif' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return 'gif';
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'webp';
  return null;
}

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
};

@Injectable()
export class UploadsService {
  constructor(private readonly config: ConfigService) {}

  /** Absolute directory files are written to and served from (/uploads). */
  get uploadDir(): string {
    return resolve(this.config.get<string>('UPLOAD_DIR', 'uploads'));
  }

  async saveImage(restaurantId: number, file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Thiếu file (field "file")');
    const ext = detectImageType(file.buffer);
    if (!ext) {
      throw new BadRequestException(
        'Chỉ chấp nhận ảnh JPG, PNG, GIF hoặc WEBP',
      );
    }

    // Random name + extension from the detected type: no user-controlled path.
    const filename = `${Date.now()}-${randomBytes(8).toString('hex')}.${ext}`;
    const dir = join(this.uploadDir, String(restaurantId));
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, filename), file.buffer);

    const base = this.config
      .get<string>(
        'PUBLIC_BASE_URL',
        `http://localhost:${process.env.PORT ?? 3000}`,
      )
      .replace(/\/+$/, '');
    return {
      url: `${base}/uploads/${restaurantId}/${filename}`,
      mimeType: MIME[ext],
      size: file.size,
    };
  }
}
