import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const privateDir = join(process.cwd(), 'private');
const assetTypes = { jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (request.method !== 'GET') return response.status(405).send('Método no permitido');

  const { token, asset } = request.query || {};
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(token)) {
    return response.status(404).send('Enlace no disponible');
  }
  let expected;
  try {
    expected = Buffer.from((await readFile(join(privateDir, 'newscience-share.sha256'), 'utf8')).trim(), 'hex');
  } catch {
    return response.status(503).send('Newscience no está disponible');
  }
  const digest = createHash('sha256').update(token).digest();
  if (expected.length !== digest.length || !timingSafeEqual(expected, digest)) {
    return response.status(404).send('Enlace no disponible');
  }
  if (asset !== undefined && (typeof asset !== 'string' || !/^[a-f0-9]{64}\.(jpg|webp|svg)$/.test(asset))) {
    return response.status(404).send('Imagen no encontrada');
  }

  try {
    if (asset) {
      const bytes = await readFile(join(privateDir, 'newscience-assets', asset));
      response.setHeader('Content-Type', assetTypes[asset.split('.').pop()]);
      response.setHeader('Cache-Control', 'private, max-age=86400, immutable');
      response.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      return response.status(200).send(bytes);
    }
    const html = await readFile(join(privateDir, 'newscience.html'), 'utf8');
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return response.status(200).send(html.replaceAll('__MUSE_NEWSCIENCE_ASSET__/', `/compartir/newscience/${token}/imagen/`));
  } catch {
    return response.status(asset ? 404 : 500).send(asset ? 'Imagen no encontrada' : 'No se pudo cargar Newscience');
  }
}
