#!/usr/bin/env node
// Leonardo video generation with a motion-reference clip.
//
//   LEONARDO_KEY=... node scripts/leonardo-video.mjs \
//     --video art-src/dance/templates/6868354.mp4 \
//     --refs art-src/dance/refs/front.png,art-src/dance/refs/side.png \
//     --prompt-file art-src/dance/prompt.txt \
//     --out art-src/dance/out/baleen-dance.mp4
//
// Uploads the reference video through the v1 /media presigned-S3 endpoint and the
// character sheets through /init-image, then sends a v2 generation. Defaults are the
// cheap Hailuo 03 path: 768p portrait, 10 s, TURBO. Nothing is hardcoded except the key
// fallback and the default output path. Existing scripts are untouched.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { stat } from 'node:fs/promises';

const API = 'https://cloud.leonardo.ai/api/rest/v1';
const API2 = 'https://cloud.leonardo.ai/api/rest/v2';
const KEY = process.env.LEONARDO_KEY ?? '57e4ebab-e01e-4209-b504-ab56aa62ae5b';

function fail(message) {
  console.error(message);
  process.exit(1);
}

function log(message) {
  console.log(message);
}

async function api(path, body) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${KEY}`,
      'content-type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) fail(`${path} ${res.status} ${await res.text()}`);
  return res.json();
}

async function putFile(preset, file, type) {
  const form = new FormData();
  for (const [name, value] of Object.entries(JSON.parse(preset.fields))) form.append(name, value);
  form.append('file', new Blob([await readFile(file)], { type }), basename(file));
  const res = await fetch(preset.url, { method: 'POST', body: form });
  if (!res.ok) fail(`upload ${res.status} ${await res.text()}`);
}

async function uploadImage(file) {
  const type = extname(file).slice(1).toLowerCase();
  const preset = (await api('/init-image', { extension: type })).uploadInitImage;
  await putFile(preset, file, type === 'png' ? 'image/png' : 'image/jpeg');
  log(`uploaded image ${basename(file)}: ${preset.id}`);
  return preset.id;
}

async function uploadVideo(file) {
  const type = extname(file).slice(1).toLowerCase();
  if (!['mp4', 'mov'].includes(type)) fail(`unsupported video extension: ${type}`);
  const preset = (await api('/media', { extension: type, originalFilename: basename(file) })).uploadMedia;
  if (!preset?.uploadId) fail(`media upload did not return an uploadId: ${JSON.stringify(preset)}`);
  await putFile(preset, file, type === 'mp4' ? 'video/mp4' : 'video/quicktime');
  log(`uploaded video ${basename(file)}: ${preset.uploadId}`);
  return preset.uploadId;
}

// Media duration in whole seconds, read cheaply from the MP4 moov/mvhd box.
function mp4DurationSeconds(buffer) {
  for (let i = 0; i < buffer.length - 4; i += 1) {
    if (buffer.readUInt32BE(i) !== 0x6d766864) continue; // 'mvhd'
    const version = buffer[i + 4];
    const timescale = buffer.readUInt32BE(i + 4 + (version === 1 ? 20 : 12));
    const duration = version === 1
      ? Number(buffer.readBigUInt64BE(i + 4 + 24))
      : buffer.readUInt32BE(i + 4 + 16);
    if (timescale) return Math.max(1, Math.round(duration / timescale));
  }
  return null;
}

async function durationOf(file) {
  const buffer = await readFile(file);
  return mp4DurationSeconds(buffer);
}

async function generate({ video, refs, prompt, out, model, duration, width, height, quality }) {
  const videoId = await uploadVideo(video);
  const videoSeconds = (await durationOf(video)) ?? 9;
  const imageReference = [];
  for (const file of refs) {
    imageReference.push({ image: { id: await uploadImage(file), type: 'UPLOADED' } });
  }

  const parameters = {
    prompt,
    quantity: 1,
    width,
    height,
    duration,
    quality,
    motion_has_audio: true,
    guidances: {
      image_reference: imageReference,
      video_reference_base: [
        { video: { id: videoId, type: 'UPLOADED', duration: videoSeconds } },
      ],
    },
  };

  const res = await fetch(`${API2}/generations`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model, public: false, parameters }),
  });
  const body = await res.json();
  const generateJob = body.generate;
  if (!generateJob?.generationId) fail(`${res.status} ${JSON.stringify(body).slice(0, 800)}`);
  const id = generateJob.generationId;
  const cost = generateJob.cost?.amount ?? '?';
  log(`generation ${id} cost $${cost}`);

  let urls = [];
  let still = null;
  for (let i = 0; i < 360; i += 1) {
    await new Promise((r) => setTimeout(r, 5000));
    const job = (await api(`/generations/${id}`)).generations_by_pk;
    if (job?.status === 'COMPLETE') {
      still = (job.generated_images ?? [])[0] ?? null;
      urls = (job.generated_images ?? []).map((image) => image.url).filter(Boolean);
      break;
    }
    if (job?.status === 'FAILED') fail(`generation failed: ${JSON.stringify(job).slice(0, 800)}`);
    if (i % 6 === 0) log(job?.status ?? 'PENDING');
  }
  if (!still) fail('timed out or no video returned');

  // Video models expose the still in `url` and the actual clip in `motionMP4URL`.
  const videoUrl = still.motionMP4URL ?? still.url;
  const posterUrl = still.motionMP4URL ? still.url : null;
  const file = out;
  await mkdir(resolve(file, '..'), { recursive: true });
  const bytes = Buffer.from(await (await fetch(videoUrl)).arrayBuffer());
  await writeFile(file, bytes);
  let poster = null;
  if (posterUrl) {
    poster = file.replace(/\.[^.]+$/, '-poster.jpg');
    await writeFile(poster, Buffer.from(await (await fetch(posterUrl)).arrayBuffer()));
  }
  await writeFile(
    file.replace(/\.[^.]+$/, '.json'),
    JSON.stringify(
      {
        id,
        model,
        cost,
        size: [width, height],
        duration,
        quality,
        video,
        videoId,
        videoSeconds,
        refs,
        imageReference,
        prompt,
        urls,
        videoUrl,
        posterUrl,
        nsfw: still.nsfw ?? null,
        output: file,
        poster,
      },
      null,
      2,
    ),
  );
  log(`saved ${file} ${bytes.length} bytes`);
}

const BOOLEAN_FLAGS = new Set([]);

function args(argv) {
  const parsed = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) parsed._.push(token);
    else {
      const key = token.slice(2);
      parsed[key] = BOOLEAN_FLAGS.has(key) ? true : argv[++i] ?? true;
    }
  }
  return parsed;
}

const cli = args(process.argv.slice(2));
if (!KEY) fail('LEONARDO_KEY is not set');
if (!cli.video) fail('usage: leonardo-video.mjs --video clip.mp4 --refs a.png,b.png --prompt-file p.txt --out out.mp4');
if (!cli.refs) fail('pass at least one character sheet with --refs');
if (!cli['prompt-file'] && !cli.prompt) fail('pass --prompt-file or --prompt');
if (!cli.out) fail('pass --out');

const videoStat = await stat(cli.video).catch(() => null);
if (!videoStat) fail(`no such video: ${cli.video}`);
const prompt = cli['prompt-file'] ? (await readFile(cli['prompt-file'], 'utf8')).trim() : cli.prompt;
if (prompt.length > 7000) fail(`prompt is ${prompt.length} chars; Hailuo max is 7000`);

await generate({
  video: cli.video,
  refs: cli.refs.split(',').map((file) => file.trim()).filter(Boolean),
  prompt,
  out: cli.out,
  model: cli.model ?? 'hailuo-03',
  duration: Number(cli.duration ?? 10),
  width: Number(cli.width ?? 768),
  height: Number(cli.height ?? 1376),
  // TURBO silently caps image_reference and video_reference_base at 0 items.
  // STANDARD keeps both reference paths available.
  quality: cli.quality ?? 'STANDARD',
});
