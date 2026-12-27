import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { cloudinary } from '../../config/cloudinary.js';
import { db } from '../../config/database.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { UPLOAD_DIR } from '../../utils/storage.js';

const privateDir = path.resolve(process.env.RECOGNITION_UPLOAD_DIR || 'recognition-uploads');
const localName = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:_thumb)?\.(?:jpe?g|png|webp)$/i;
const cloudPath = /^\/[\w-]+\/image\/upload\/(?:v\d+\/)?(artmind\/uploads\/[\w-]+)\.(jpe?g|png|webp)$/;

const fromPublicUploads = path.relative(UPLOAD_DIR, privateDir);
if (!fromPublicUploads || (!path.isAbsolute(fromPublicUploads) && fromPublicUploads.split(path.sep)[0] !== '..')) {
  throw new Error('Recognition uploads must be stored outside the public uploads directory');
}

function legacyAsset(url) {
  if (!url) return null;
  const { hostname, pathname } = new URL(url, 'http://local.invalid');
  const name = path.posix.basename(pathname);
  if (pathname === `/uploads/${name}` && localName.test(name)) {
    return { provider: 'legacy-local', name, format: path.extname(name).slice(1) };
  }
  const match = hostname === 'res.cloudinary.com' && cloudPath.exec(pathname);
  if (match && pathname.split('/')[1] === env.cloudinary.cloudName) {
    return { provider: 'legacy-cloud', id: match[1], format: match[2] };
  }
  return null;
}

function assetsFor(item) {
  const metadata = item.dominantColors;
  if (metadata?.asset) return [metadata.asset];
  return [...new Set([item.imageUrl, metadata?.thumbnailUrl])].map(legacyAsset).filter(Boolean);
}

export async function migrateLegacyCloudRecognitionImage(item) {
  const [asset] = assetsFor(item);
  if (asset?.provider !== 'legacy-cloud') return asset;

  try {
    await cloudinary.uploader.rename(asset.id, asset.id, {
      type: 'upload', to_type: 'authenticated', invalidate: true, resource_type: 'image',
    });
  } catch (error) {
    if (error.http_code !== 404) throw error;
    // A previous migration may have moved the asset before updating MySQL.
    await cloudinary.api.resource(asset.id, { type: 'authenticated', resource_type: 'image' });
  }
  const privateAsset = { ...asset, provider: 'cloud' };
  const original = item.dominantColors;
  const metadata = Array.isArray(original) ? { colors: original } : original || {};
  const { thumbnailUrl: _thumbnailUrl, ...rest } = metadata;
  await db.uploadedImage.updateMany({
    where: { id: item.id, imageUrl: item.imageUrl },
    data: { imageUrl: '', dominantColors: { ...rest, asset: privateAsset } },
  });
  return privateAsset;
}

export async function storeRecognitionImage(image) {
  const id = randomUUID();
  if (env.cloudinary.cloudName) {
    const asset = { provider: 'cloud', id: `artmind/recognition/${id}`, format: 'webp' };
    try {
      await cloudinary.uploader.upload(`data:image/webp;base64,${image.toString('base64')}`, {
        resource_type: 'image',
        type: 'authenticated',
        public_id: asset.id,
        overwrite: false,
        timeout: 12_000,
      });
    } catch (error) {
      await deleteAsset(asset).catch(cleanup => {
        console.warn('Could not clean up failed recognition upload:', cleanup.message);
      });
      throw error;
    }
    return asset;
  }
  await mkdir(privateDir, { recursive: true });
  const name = `${id}.webp`;
  const filename = path.join(privateDir, name);
  try {
    await writeFile(filename, image, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') await rm(filename, { force: true }).catch(cleanup => {
      console.warn('Could not clean up failed recognition upload:', cleanup.message);
    });
    throw error;
  }
  return { provider: 'local', name, format: 'webp' };
}

async function deleteAsset(asset) {
  if (asset.provider === 'cloud' || asset.provider === 'legacy-cloud') {
    const remove = async (type) => {
      const { result } = await cloudinary.uploader.destroy(asset.id, {
        type,
        resource_type: 'image',
        invalidate: true,
      });
      if (!['ok', 'not found'].includes(result)) throw new Error('Could not delete recognition image');
    };
    if (asset.provider === 'legacy-cloud') await remove('upload');
    await remove('authenticated');
    return;
  }
  if (localName.test(asset.name)) {
    const directory = asset.provider === 'local' ? privateDir : UPLOAD_DIR;
    await rm(path.join(directory, asset.name), { force: true });
  }
}

export async function removeRecognitionImages(item) {
  await Promise.all(assetsFor(item).map(deleteAsset));
}

export async function readRecognitionImage(item) {
  const sources = assetsFor(item);
  let [asset] = sources;
  if (!asset) throw ApiError.notFound('Recognition image not found');
  if (asset.provider === 'legacy-cloud') {
    try {
      asset = await migrateLegacyCloudRecognitionImage(item);
    } catch (error) {
      if (error.http_code === 404) throw ApiError.notFound('Recognition image not found');
      throw error;
    }
  }
  if (asset.provider === 'cloud') {
    const download = cloudinary.utils.private_download_url(asset.id, asset.format, {
      resource_type: 'image',
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 60,
    });
    const response = await fetch(download, { signal: AbortSignal.timeout(12_000) });
    if (response.status === 404) throw ApiError.notFound('Recognition image not found');
    if (!response.ok) throw new ApiError(502, 'Recognition image storage is unavailable');
    return { buffer: Buffer.from(await response.arrayBuffer()), format: asset.format };
  }
  for (const source of sources) {
    if (!localName.test(source.name)) continue;
    const directory = source.provider === 'local' ? privateDir : UPLOAD_DIR;
    try {
      return { buffer: await readFile(path.join(directory, source.name)), format: source.format };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  throw ApiError.notFound('Recognition image not found');
}

export async function protectLegacyRecognitionImage(req, res, next) {
  try {
    const name = path.posix.basename(decodeURIComponent(req.path).replaceAll('\\', '/'));
    if (!localName.test(name)) return next();
    const original = name.replace('_thumb.', '.');
    const item = await db.uploadedImage.findFirst({
      where: { imageUrl: { contains: `/uploads/${original}` } },
      select: { id: true },
    });
    if (item) return res.sendStatus(404);
    return next();
  } catch (error) {
    return next(error);
  }
}
