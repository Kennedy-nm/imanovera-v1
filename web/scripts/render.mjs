// 8a render.mjs
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';

const [propsFile, outFile] = process.argv.slice(2);
if (!propsFile || !outFile) {
  console.error('Usage: node scripts/render.mjs <props.json> <out.mp4>');
  process.exit(1);
}

const inputProps = JSON.parse(readFileSync(propsFile, 'utf8'));

console.log('Step 1: bundling the video engine');
const serveUrl = await bundle({
  entryPoint: path.join(process.cwd(), 'src', 'remotion', 'index.ts'),
  publicDir: path.join(process.cwd(), 'public'),
});

console.log('Step 2: selecting the composition');
const composition = await selectComposition({serveUrl, id: 'FromPlan', inputProps});

console.log(`Step 3: rendering ${composition.durationInFrames} frames`);
let last = -1;
await renderMedia({
  composition,
  serveUrl,
  codec: 'h264',
  outputLocation: outFile,
  inputProps,
  concurrency: 2,
  onProgress: ({progress}) => {
    const pct = Math.min(99, Math.floor(progress * 100));
    if (pct !== last) {
      last = pct;
      console.log(`PROGRESS ${pct}`);
    }
  },
});

console.log('Render finished');
process.exit(0);
