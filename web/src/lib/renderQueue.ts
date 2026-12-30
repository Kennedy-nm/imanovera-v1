// 12a renderQueue.ts
import type {SupabaseClient} from '@supabase/supabase-js';
import {spawn, type ChildProcess} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createAdminClient} from '@/lib/supabase/admin';
import {collectPaths, signPaths, signPlan} from '@/lib/media';
import {refundCredits} from '@/lib/credits';

type QueueState = {
  running: boolean;
  started: boolean;
  children: Map<string, ChildProcess>;
  cancelled: Set<string>;
};
const g = globalThis as unknown as {__renderQueue?: Partial<QueueState>};
const state = (g.__renderQueue ??= {}) as QueueState;
state.running ??= false;
state.started ??= false;
state.children ??= new Map();
state.cancelled ??= new Set();

type Job = {id: string; owner_id: string; plan: Record<string, unknown>; spend_id: string | null};

class UserFacingError extends Error {}

// Stops the render and everything it started (such as Chrome).
function killTree(child: ChildProcess) {
  if (!child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {stdio: 'ignore'});
    } else {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch {
    child.kill();
  }
}

// Returns true if a render for this job was running here and has been stopped.
export function cancelRunningJob(jobId: string): boolean {
  const child = state.children.get(jobId);
  if (!child) return false;
  state.cancelled.add(jobId);
  killTree(child);
  return true;
}

function runRender(
  jobId: string,
  propsFile: string,
  outFile: string,
  onProgress: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(process.cwd(), 'scripts', 'render.mjs'), propsFile, outFile], {
      cwd: process.cwd(),
      detached: process.platform !== 'win32',
    });
    state.children.set(jobId, child);
    let log = '';
    let pending = '';
    child.stdout.on('data', (d) => {
      const text = String(d);
      log += text;
      pending += text;
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        const m = /^PROGRESS (\d+)/.exec(line.trim());
        if (m) onProgress(Number(m[1]));
        else if (line.trim()) console.log(line);
      }
    });
    child.stderr.on('data', (d) => {
      log += d;
      process.stderr.write(d);
    });
    const timer = setTimeout(() => killTree(child), 20 * 60 * 1000);
    child.on('error', (err) => {
      clearTimeout(timer);
      state.children.delete(jobId);
      reject(err);
    });
        let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      state.children.delete(jobId);
      if (err) reject(err);
      else resolve();
    };
    child.on('exit', () => {
      // After a cancel, don't wait for leftover output pipes to close.
      if (state.cancelled.has(jobId)) finish(new Error('Export cancelled'));
    });
    child.on('close', (code) => {
      if (code === 0) finish();
      else finish(new Error(`Render failed (code ${code}): ${log.slice(-1500)}`));
    });
  });
}

async function runJob(admin: SupabaseClient, job: Job) {
  let tmp: string | null = null;
  try {
    const wanted = collectPaths(job.plan);
    const urls = await signPaths(admin, wanted, 7200);
    if (wanted.some((p) => !urls.has(p))) {
      throw new UserFacingError('Some pictures or narration for this video are no longer available.');
    }
    const plan = await signPlan(admin, job.plan, 7200);

    tmp = await mkdtemp(path.join(os.tmpdir(), 'imanovera-'));
    const propsFile = path.join(tmp, 'props.json');
    const outFile = path.join(tmp, 'out.mp4');
    await writeFile(propsFile, JSON.stringify({plan}));

    let lastPct = 0;
    let lastAt = 0;
    const saveProgress = async (pct: number) => {
      await admin.from('render_jobs').update({progress: pct}).eq('id', job.id);
    };
    await runRender(job.id, propsFile, outFile, (pct) => {
      const now = Date.now();
      if (pct > lastPct && now - lastAt > 2000) {
        lastPct = pct;
        lastAt = now;
        void saveProgress(pct);
      }
    });

    const bytes = await readFile(outFile);
    const outputPath = `${job.owner_id}/${job.id}.mp4`;
    const {error: uploadError} = await admin.storage
      .from('renders')
      .upload(outputPath, bytes, {contentType: 'video/mp4', upsert: true});
    if (uploadError) throw uploadError;

    await admin
      .from('render_jobs')
      .update({status: 'done', progress: 100, output_path: outputPath, finished_at: new Date().toISOString()})
      .eq('id', job.id);
  } catch (e) {
    const wasCancelled = state.cancelled.has(job.id);
    if (!wasCancelled) console.error(e);
    await admin
      .from('render_jobs')
      .update({
        status: 'failed',
        error: wasCancelled
          ? 'Export cancelled.'
          : e instanceof UserFacingError
            ? e.message
            : 'Could not export the video. Please try again.',
        finished_at: new Date().toISOString(),
      })
      .eq('id', job.id);
    // A failed or cancelled export does not cost credits.
    await refundCredits(job.spend_id);
  } finally {
    state.cancelled.delete(job.id);
    if (tmp) await rm(tmp, {recursive: true, force: true});
  }
}

// Safe to call at any time: if a worker loop is already running, this does nothing.
export async function processQueue() {
  if (state.running) return;
  state.running = true;
  try {
    const admin = createAdminClient();

    // After a server restart, any job still marked "rendering" was interrupted.
    if (!state.started) {
      state.started = true;
      const {data: interrupted} = await admin
        .from('render_jobs')
        .update({
          status: 'failed',
          error: 'The export was interrupted. Please try again.',
          finished_at: new Date().toISOString(),
        })
        .eq('status', 'rendering')
        .is('lambda_render_id', null) // jobs rendering on Amazon are not interrupted by a restart
        .select('spend_id');
      for (const j of interrupted ?? []) await refundCredits(j.spend_id as string | null);
    }

    while (true) {
      const {data: next} = await admin
        .from('render_jobs')
        .select('id,owner_id,plan,spend_id')
        .eq('status', 'queued')
        .order('created_at', {ascending: true})
        .limit(1)
        .maybeSingle();
      if (!next) break;

      const {data: claimed} = await admin
        .from('render_jobs')
        .update({status: 'rendering', progress: 0, started_at: new Date().toISOString()})
        .eq('id', next.id)
        .eq('status', 'queued')
        .select('id')
        .maybeSingle();
      if (!claimed) continue;

      await runJob(admin, next as Job);
    }
  } catch (e) {
    console.error('Render queue error:', e);
  } finally {
    state.running = false;
  }
}