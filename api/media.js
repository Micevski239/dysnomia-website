/**
 * Serves images from the Supabase "product-images" bucket through Vercel's CDN.
 * vercel.json routes /media/<path> here.
 *
 * A plain rewrite is not enough: Supabase adds a set-cookie header, and Vercel
 * never caches such responses, so every view would use up the Supabase quota.
 */
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://smwoaijqdvddujsmkcsv.supabase.co';
const BUCKET_URL = `${SUPABASE_URL}/storage/v1/object/public/product-images/`;
const VALID_PATH = /^(?:[\w-]+\/)*[\w-]+\.(?:webp|jpe?g|png)$/i;
// No SVG: it can carry scripts, which would run on our own domain.
const ALLOWED_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);

const fail = (status, cache = 'no-store') =>
  new Response(null, { status, headers: { 'Cache-Control': cache } });

export async function GET(request) {
  const path = new URL(request.url).searchParams.get('path') || '';
  if (!VALID_PATH.test(path)) return fail(404);

  let upstream;
  try {
    upstream = await fetch(BUCKET_URL + path);
  } catch {
    return fail(502);
  }

  // Supabase answers 400 for a missing file. Remember that briefly; never cache an outage or a 402.
  if (upstream.status === 400 || upstream.status === 404) return fail(404, 'public, max-age=0, s-maxage=300');
  if (!upstream.ok) return fail(upstream.status);

  const type = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(type)) return fail(502);

  return new Response(upstream.body, {
    headers: {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      // File names are unique per upload. Browsers: 30 days, Vercel CDN: one year (cleared by a new deployment).
      'Cache-Control': 'public, max-age=2592000',
      'Vercel-CDN-Cache-Control': 'public, max-age=31536000',
    },
  });
}
