import { db } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { migrateLegacyCloudRecognitionImage } from '../src/modules/recognition/recognition.storage.js';

if (!env.cloudinary.cloudName) throw new Error('Cloudinary is not configured');

let nextId = 1;
let migrated = 0;
let failed = 0;
try {
  for (;;) {
    const images = await db.uploadedImage.findMany({
      where: { id: { gte: nextId }, imageUrl: { contains: 'res.cloudinary.com/' } },
      orderBy: { id: 'asc' },
      take: 100,
    });
    if (!images.length) break;
    for (const image of images) {
      try {
        if (await migrateLegacyCloudRecognitionImage(image)) migrated++;
      } catch (error) {
        failed++;
        console.error(`Recognition image ${image.id}: migration failed (${error.http_code || error.code || 'storage error'})`);
      }
    }
    nextId = images.at(-1).id + 1;
  }
  console.log(`Legacy Cloudinary recognition images: ${migrated} migrated, ${failed} failed`);
  if (failed) process.exitCode = 1;
} finally {
  await db.$disconnect();
}
