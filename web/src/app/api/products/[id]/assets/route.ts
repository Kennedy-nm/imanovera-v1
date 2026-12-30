// 14a products assets route.ts
import {NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {uuidLike} from '@/lib/products';

type Ctx = {params: Promise<{id: string}>};

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ASSETS = 12;
const KINDS = ['screenshot', 'logo', 'photo'] as const;

// Looks at the first bytes of the file, so a renamed file cannot sneak in.
function imageType(b: Buffer): {ext: string; type: string} | null {
  if (b.length > 12 && b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return {ext: 'png', type: 'image/png'};
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return {ext: 'jpg', type: 'image/jpeg'};
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    return {ext: 'webp', type: 'image/webp'};
  }
  return null;
}

export async function POST(req: Request, {params}: Ctx) {
  const {id} = await params;
  if (!uuidLike.test(id)) return NextResponse.json({error: 'Product not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: product} = await supabase.from('products').select('id').eq('id', id).maybeSingle();
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const kindRaw = String(form?.get('kind') ?? 'screenshot');
  const kind = (KINDS as readonly string[]).includes(kindRaw) ? kindRaw : 'screenshot';
  if (!(file instanceof File)) return NextResponse.json({error: 'Please choose an image.'}, {status: 400});
  if (file.size > MAX_BYTES) return NextResponse.json({error: 'That image is too big. The limit is 5 MB.'}, {status: 400});

  const bytes = Buffer.from(await file.arrayBuffer());
  const info = imageType(bytes);
  if (!info) return NextResponse.json({error: 'Please use a PNG, JPG or WebP image.'}, {status: 400});

  const {count} = await supabase.from('product_assets').select('id', {count: 'exact', head: true}).eq('product_id', id);
  if ((count ?? 0) >= MAX_ASSETS) {
    return NextResponse.json({error: `Each product can have ${MAX_ASSETS} images. Remove one first.`}, {status: 400});
  }

  const path = `${user.id}/products/${id}/${randomUUID()}.${info.ext}`;
  const admin = createAdminClient();
  const {error: upErr} = await admin.storage.from('assets').upload(path, bytes, {contentType: info.type});
  if (upErr) {
    console.error('product upload failed', upErr.message);
    return NextResponse.json({error: 'The upload failed. Please try again.'}, {status: 500});
  }
  const {data: row, error} = await supabase
    .from('product_assets')
    .insert({product_id: id, owner_id: user.id, kind, path, file_name: file.name.slice(0, 120)})
    .select('id')
    .single();
  if (error || !row) {
    await admin.storage.from('assets').remove([path]);
    return NextResponse.json({error: 'Could not save the image.'}, {status: 500});
  }
  return NextResponse.json({id: row.id});
}

export async function DELETE(req: Request, {params}: Ctx) {
  const {id} = await params;
  const assetId = new URL(req.url).searchParams.get('assetId') ?? '';
  if (!uuidLike.test(id) || !uuidLike.test(assetId)) return NextResponse.json({error: 'Image not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: asset} = await supabase
    .from('product_assets')
    .select('id,path')
    .eq('id', assetId)
    .eq('product_id', id)
    .maybeSingle();
  if (!asset) return NextResponse.json({error: 'Image not found.'}, {status: 404});
  await createAdminClient().storage.from('assets').remove([asset.path as string]);
  await supabase.from('product_assets').delete().eq('id', assetId);
  return NextResponse.json({ok: true});
}
