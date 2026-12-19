// 9a export id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {cancelRunningJob, processQueue} from '@/lib/renderQueue';
import {refundCredits} from '@/lib/credits';

export async function GET(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  // Wakes the worker up, and clears jobs left over from a server restart.
  void processQueue();

  const {data: job} = await supabase
    .from('render_jobs')
    .select('id,status,progress,error,output_path')
    .eq('id', id)
    .maybeSingle();
  if (!job) return NextResponse.json({error: 'Export not found.'}, {status: 404});

  let videoUrl: string | undefined;
  if (job.status === 'done' && job.output_path) {
    const {data} = await supabase.storage
      .from('renders')
      .createSignedUrl(job.output_path, 3600, {download: 'imanovera-video.mp4'});
    videoUrl = data?.signedUrl;
  }

  return NextResponse.json({status: job.status, progress: job.progress, error: job.error, videoUrl});
}

// Cancels an export that is waiting or running.
export async function DELETE(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  // Only the owner can see the job, so this also proves it is theirs.
  const {data: job} = await supabase.from('render_jobs').select('id,status,spend_id').eq('id', id).maybeSingle();
  if (!job) return NextResponse.json({error: 'Export not found.'}, {status: 404});
  if (job.status !== 'queued' && job.status !== 'rendering') return NextResponse.json({ok: true});

  // If it is rendering here, stop it; the worker then marks it cancelled.
  const killed = cancelRunningJob(id);
  console.log('Cancel requested for export', id, '- render running here:', killed);
  if (!killed) {
    // Waiting in the queue, or left over from a restart: mark it directly.
    const admin = createAdminClient();
    await admin
      .from('render_jobs')
      .update({status: 'failed', error: 'Export cancelled.', finished_at: new Date().toISOString()})
      .eq('id', id)
      .in('status', ['queued', 'rendering']);
    await refundCredits(job.spend_id as string | null);
  }
  return NextResponse.json({ok: true});
}