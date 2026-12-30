// 12a export id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {cancelRunningJob, processQueue} from '@/lib/renderQueue';
import {refundCredits} from '@/lib/credits';
import {cancelCloudRender, cloudDownloadUrl, cloudProgress, cloudRenderConfigured} from '@/lib/cloudRender';

// A cloud render that has not finished after this long is treated as failed.
const CLOUD_TIMEOUT_MS = 30 * 60 * 1000;

export async function GET(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  // Wakes the laptop worker up (not used for cloud exports).
  if (!cloudRenderConfigured()) void processQueue();

  const {data: job} = await supabase
    .from('render_jobs')
    .select('id,status,progress,error,output_path,spend_id,started_at,lambda_render_id,lambda_bucket')
    .eq('id', id)
    .maybeSingle();
  if (!job) return NextResponse.json({error: 'Export not found.'}, {status: 404});

  let status = job.status as string;
  let progress = job.progress as number;
  let error = job.error as string | null;
  let outputPath = job.output_path as string | null;

  // Cloud export still running: ask Amazon how far it is.
  if (status === 'rendering' && job.lambda_render_id && job.lambda_bucket) {
    const admin = createAdminClient();
    const fail = async (message: string) => {
      const {data: changed} = await admin
        .from('render_jobs')
        .update({status: 'failed', error: message, finished_at: new Date().toISOString()})
        .eq('id', id)
        .eq('status', 'rendering')
        .select('id');
      if (changed && changed.length > 0) await refundCredits(job.spend_id as string | null);
      status = 'failed';
      error = message;
    };
    try {
      const p = await cloudProgress(job.lambda_render_id as string, job.lambda_bucket as string);
      if (p.state === 'done') {
        const path = `s3:${p.bucket}/${p.key}`;
        await admin
          .from('render_jobs')
          .update({status: 'done', progress: 100, output_path: path, finished_at: new Date().toISOString()})
          .eq('id', id)
          .eq('status', 'rendering');
        status = 'done';
        progress = 100;
        outputPath = path;
      } else if (p.state === 'failed') {
        console.error('Cloud render failed:', p.detail);
        await fail('Could not export the video. Your credits were returned. Please try again.');
      } else {
        progress = Math.max(progress, p.pct);
        if (p.pct !== job.progress) await admin.from('render_jobs').update({progress}).eq('id', id);
        const started = job.started_at ? new Date(job.started_at as string).getTime() : Date.now();
        if (Date.now() - started > CLOUD_TIMEOUT_MS) {
          await cancelCloudRender(job.lambda_render_id as string, job.lambda_bucket as string);
          await fail('The export took too long. Your credits were returned. Please try again.');
        }
      }
    } catch (e) {
      // A short network problem should not fail the export: the next check tries again.
      console.error('Could not read cloud render progress', e);
    }
  }

  let videoUrl: string | undefined;
  if (status === 'done' && outputPath) {
    if (outputPath.startsWith('s3:')) {
      const rest = outputPath.slice(3);
      const slash = rest.indexOf('/');
      const url = await cloudDownloadUrl(rest.slice(0, slash), rest.slice(slash + 1));
      videoUrl = url ?? undefined;
    } else {
      const {data} = await supabase.storage
        .from('renders')
        .createSignedUrl(outputPath, 3600, {download: 'imanovera-video.mp4'});
      videoUrl = data?.signedUrl;
    }
  }

  return NextResponse.json({status, progress, error, videoUrl});
}

// Cancels an export that is waiting or running.
export async function DELETE(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  // Only the owner can see the job, so this also proves it is theirs.
  const {data: job} = await supabase
    .from('render_jobs')
    .select('id,status,spend_id,lambda_render_id,lambda_bucket')
    .eq('id', id)
    .maybeSingle();
  if (!job) return NextResponse.json({error: 'Export not found.'}, {status: 404});
  if (job.status !== 'queued' && job.status !== 'rendering') return NextResponse.json({ok: true});

  const admin = createAdminClient();
  if (job.lambda_render_id && job.lambda_bucket) {
    // Cloud export: tell Amazon to stop, then mark it cancelled and give the credits back.
    await cancelCloudRender(job.lambda_render_id as string, job.lambda_bucket as string);
    const {data: changed} = await admin
      .from('render_jobs')
      .update({status: 'failed', error: 'Export cancelled.', finished_at: new Date().toISOString()})
      .eq('id', id)
      .in('status', ['queued', 'rendering'])
      .select('id');
    if (changed && changed.length > 0) await refundCredits(job.spend_id as string | null);
    return NextResponse.json({ok: true});
  }

  // Laptop export: stop the local render if it is running here; the worker then marks it cancelled.
  const killed = cancelRunningJob(id);
  console.log('Cancel requested for export', id, '- render running here:', killed);
  if (!killed) {
    // Waiting in the queue, or left over from a restart: mark it directly.
    await admin
      .from('render_jobs')
      .update({status: 'failed', error: 'Export cancelled.', finished_at: new Date().toISOString()})
      .eq('id', id)
      .in('status', ['queued', 'rendering']);
    await refundCredits(job.spend_id as string | null);
  }
  return NextResponse.json({ok: true});
}
