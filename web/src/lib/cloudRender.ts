// 12a cloudRender.ts
// Video rendering on Amazon (Remotion Lambda). Server-only: it uses the Amazon keys.
import {
  cancelRenderOnLambda,
  getFunctions,
  getRenderProgress,
  presignUrl,
  renderMediaOnLambda,
} from '@remotion/lambda/client';
import {createAdminClient} from '@/lib/supabase/admin';

// Region where the render function was deployed (us-east-1 unless you changed it).
const REGION = (process.env.REMOTION_AWS_REGION || 'us-east-1') as 'us-east-1';

// True when the Amazon settings are present. When false, export falls back to the laptop renderer (local use only).
export function cloudRenderConfigured(): boolean {
  return Boolean(
    process.env.REMOTION_SERVE_URL &&
      process.env.REMOTION_AWS_ACCESS_KEY_ID &&
      process.env.REMOTION_AWS_SECRET_ACCESS_KEY,
  );
}

let cachedFunctionName: string | null = null;
async function functionName(): Promise<string> {
  if (process.env.REMOTION_FUNCTION_NAME) return process.env.REMOTION_FUNCTION_NAME;
  if (cachedFunctionName) return cachedFunctionName;
  const found = await getFunctions({region: REGION, compatibleOnly: true});
  const name = found[0]?.functionName;
  if (!name) throw new Error('No compatible Remotion Lambda function is deployed. Run the "functions deploy" step.');
  cachedFunctionName = name;
  return name;
}

// People who have never paid get a small "Made with Imanovera" mark on exported videos.
export async function shouldWatermark(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const {count, error} = await admin
    .from('credit_grants')
    .select('id', {count: 'exact', head: true})
    .eq('owner_id', userId)
    .in('kind', ['plan', 'pack']);
  if (error) {
    console.error('watermark check failed', error.message);
    return true;
  }
  return (count ?? 0) === 0;
}

export async function startCloudRender(plan: Record<string, unknown>, watermark: boolean) {
  const {renderId, bucketName} = await renderMediaOnLambda({
    region: REGION,
    functionName: await functionName(),
    serveUrl: process.env.REMOTION_SERVE_URL as string,
    composition: 'FromPlan',
    inputProps: {plan, watermark},
    codec: 'h264',
    privacy: 'private',
    enableCancellation: true,
    downloadBehavior: {type: 'download', fileName: 'imanovera-video.mp4'},
  });
  return {renderId, bucketName};
}

type ProgressShape = {
  done?: boolean;
  fatalErrorEncountered?: boolean;
  overallProgress?: number;
  errors?: {message?: string}[];
  outKey?: string | null;
  outBucket?: string | null;
};

export type CloudProgress =
  | {state: 'running'; pct: number}
  | {state: 'done'; pct: number; bucket: string; key: string}
  | {state: 'failed'; pct: number; detail: string};

export async function cloudProgress(renderId: string, bucketName: string): Promise<CloudProgress> {
  const p = (await getRenderProgress({
    renderId,
    bucketName,
    functionName: await functionName(),
    region: REGION,
  })) as unknown as ProgressShape;

  const pct = Math.max(0, Math.min(99, Math.floor((p.overallProgress ?? 0) * 100)));
  if (p.fatalErrorEncountered) {
    return {state: 'failed', pct, detail: p.errors?.[0]?.message ?? 'unknown error'};
  }
  if (p.done) {
    const key = p.outKey;
    if (!key) return {state: 'failed', pct, detail: 'The finished video has no file name.'};
    return {state: 'done', pct: 100, bucket: p.outBucket ?? bucketName, key};
  }
  return {state: 'running', pct};
}

export async function cloudDownloadUrl(bucketName: string, key: string): Promise<string | null> {
  try {
    return await presignUrl({region: REGION, bucketName, objectKey: key, expiresInSeconds: 3600});
  } catch (e) {
    console.error('presign failed', e);
    return null;
  }
}

export async function cancelCloudRender(renderId: string, bucketName: string) {
  try {
    await cancelRenderOnLambda({region: REGION, bucketName, renderId});
  } catch (e) {
    // The render may already be over. The job is marked cancelled either way.
    console.error('cancel render failed', e);
  }
}
