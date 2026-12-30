// 19a recordings route.ts
// Step 1 of a screen-recording walkthrough: gives the browser a one-time place to upload the video directly (videos are too big for this server).
import {NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {MIME_EXT, UploadInput} from '@/lib/recordings';

const MAX_RECORDINGS = 20;

export async function POST(req: Request) {
  const parsed = UploadInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: 'Please choose an MP4, MOV or WebM video of up to 50 MB.'}, {status: 400});
  }
  const {productId, fileName, size, mime} = parsed.data;
  const ext = MIME_EXT[mime];
  if (!ext) return NextResponse.json({error: 'Please choose an MP4, MOV or WebM video.'}, {status: 400});

  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: product} = await supabase.from('products').select('id').eq('id', productId).maybeSingle();
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  const {count} = await supabase.from('recordings').select('id', {count: 'exact', head: true});
  if ((count ?? 0) >= MAX_RECORDINGS) {
    return NextResponse.json({error: `You can keep up to ${MAX_RECORDINGS} recordings. Delete a walkthrough you no longer need first.`}, {status: 400});
  }

  const id = randomUUID();
  const path = `${user.id}/recordings/${id}.${ext}`;
  const admin = createAdminClient();
  const {data: signed, error: signErr} = await admin.storage.from('recordings').createSignedUploadUrl(path);
  if (signErr || !signed) {
    console.error('recording upload url failed', signErr?.message);
    return NextResponse.json({error: 'Could not start the upload. Please try again.'}, {status: 500});
  }
  const {error} = await supabase
    .from('recordings')
    .insert({id, owner_id: user.id, product_id: productId, path, file_name: fileName.slice(0, 200), size_bytes: size});
  if (error) return NextResponse.json({error: 'Could not start the upload. Please try again.'}, {status: 500});
  return NextResponse.json({id, path, token: signed.token});
}
