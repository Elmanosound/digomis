import { describe, expect, it } from 'vitest';
import { decidePlan, ffmpegArgs, outputSize, type ProbeResult } from './playback-plan.js';
import { shiftVtt } from './subtitles.js';

const base = (over: Partial<ProbeResult> = {}): ProbeResult => ({
  formatName: 'mov,mp4,m4a,3gp,3g2,mj2',
  duration: 3600,
  startTime: 0,
  video: { index: 0, codec: 'h264', pixFmt: 'yuv420p', width: 1920, height: 1080 },
  audio: [{ index: 1, codec: 'aac', lang: 'fre', title: '', default: true, forced: false, channels: 2 }],
  subs: [],
  ...over,
});

const mkv = (audioCodec: string) =>
  base({
    formatName: 'matroska,webm',
    audio: [
      { index: 1, codec: audioCodec, lang: 'fre', title: '', default: true, forced: false, channels: 6 },
      { index: 2, codec: 'aac', lang: 'eng', title: '', default: false, forced: false, channels: 2 },
    ],
    subs: [{ index: 3, codec: 'hdmv_pgs_subtitle', lang: 'fre', title: '', default: false, forced: true }],
  });

describe('decidePlan', () => {
  it('MP4 H.264 + AAC : lecture directe', () => {
    expect(decidePlan(base(), '/f/a.mp4', { caps: {} }).mode).toBe('direct');
  });

  it('MKV lu par le navigateur, son AAC : direct ; sinon remux', () => {
    const p = base({ formatName: 'matroska,webm' });
    expect(decidePlan(p, '/f/a.mkv', { caps: { mkv: true } }).mode).toBe('direct');
    expect(decidePlan(p, '/f/a.mkv', { caps: {} }).mode).toBe('remux');
  });

  it('son DTS : remux avec conversion du son, image gardée', () => {
    const plan = decidePlan(mkv('dts'), '/f/a.mkv', { caps: { mkv: true } });
    expect(plan).toMatchObject({ mode: 'remux', audio: 1, audioCopy: false });
    expect(plan.reasons.join()).toMatch(/DTS/);
  });

  it('AC3 lu nativement (Edge, Safari) : direct', () => {
    expect(decidePlan(mkv('ac3'), '/f/a.mkv', { caps: { mkv: true, ac3: true } }).mode).toBe('direct');
  });

  it('autre piste audio choisie : remux en recopiant le son AAC', () => {
    const plan = decidePlan(mkv('ac3'), '/f/a.mkv', { caps: { mkv: true, ac3: true }, audio: 2 });
    expect(plan).toMatchObject({ mode: 'remux', audio: 2, audioCopy: true });
  });

  it('piste audio inconnue : piste par défaut', () => {
    expect(decidePlan(mkv('aac'), '/f/a.mkv', { caps: { mkv: true }, audio: 99 }).audio).toBe(1);
  });

  it('HEVC, H.264 10 bits, MPEG-4 : conversion complète', () => {
    const hevc = base({ video: { index: 0, codec: 'hevc', pixFmt: 'yuv420p10le', width: 3840, height: 2160 } });
    expect(decidePlan(hevc, '/f/a.mp4', { caps: {} }).mode).toBe('transcode');
    expect(decidePlan(hevc, '/f/a.mp4', { caps: { hevc: true } }).mode).toBe('direct');
    const hi10 = base({ video: { index: 0, codec: 'h264', pixFmt: 'yuv420p10le', width: 1920, height: 1080 } });
    expect(decidePlan(hi10, '/f/a.mp4', { caps: {} }).mode).toBe('transcode');
    const avi = base({ formatName: 'avi', video: { index: 0, codec: 'mpeg4', pixFmt: 'yuv420p', width: 720, height: 400 } });
    expect(decidePlan(avi, '/f/a.avi', { caps: {} }).mode).toBe('transcode');
  });

  it('sous-titre image incrusté : conversion complète', () => {
    const plan = decidePlan(mkv('aac'), '/f/a.mkv', { caps: { mkv: true }, burn: 3 });
    expect(plan).toMatchObject({ mode: 'transcode', burn: 3 });
  });

  it('échec de la lecture directe : conversion forcée', () => {
    expect(decidePlan(base(), '/f/a.mp4', { caps: {}, force: 'transcode' }).mode).toBe('transcode');
  });
});

describe('ffmpegArgs', () => {
  const opts = { file: '/f/a.mkv', start: 0, hw: 'none' as const, vaapiDevice: '/dev/dri/renderD128', preset: 'veryfast', maxHeight: 1080 };

  it('remux : image recopiée, son en AAC, MP4 fragmenté', () => {
    const p = mkv('dts');
    const plan = decidePlan(p, opts.file, { caps: {} });
    const a = ffmpegArgs({ ...opts, probe: p, plan, start: 125.5 });
    expect(a.slice(a.indexOf('-ss'), a.indexOf('-ss') + 2)).toEqual(['-ss', '125.500']);
    expect(a.indexOf('-ss')).toBeLessThan(a.indexOf('-i'));
    expect(a.join(' ')).toContain('-map 0:0 -c:v copy');
    expect(a.join(' ')).toContain('-map 0:1 -c:a aac -ac 2');
    expect(a.join(' ')).toContain('frag_keyframe+empty_moov');
    expect(a.at(-1)).toBe('pipe:1');
  });

  it('transcode 4K → 1080p, incrustation des sous-titres', () => {
    const p = mkv('aac');
    p.video = { index: 0, codec: 'hevc', pixFmt: 'yuv420p10le', width: 3840, height: 2160 };
    const plan = decidePlan(p, opts.file, { caps: {}, burn: 3 });
    const a = ffmpegArgs({ ...opts, probe: p, plan }).join(' ');
    expect(a).toContain('[0:0][0:3]overlay,scale=1920:1080,format=yuv420p[v]');
    expect(a).toContain('-c:v libx264');
    expect(a).toContain('-c:a copy');
  });

  it('VAAPI sauf en cas d’incrustation', () => {
    const p = base({ video: { index: 0, codec: 'hevc', pixFmt: 'yuv420p10le', width: 3840, height: 2160 } });
    const plan = decidePlan(p, opts.file, { caps: {} });
    const a = ffmpegArgs({ ...opts, probe: p, plan, hw: 'vaapi' }).join(' ');
    expect(a).toContain('-hwaccel vaapi');
    expect(a).toContain('scale_vaapi=w=1920:h=1080:format=nv12');
    expect(a).toContain('h264_vaapi');
  });
});

describe('outputSize', () => {
  it('garde les proportions et une largeur paire', () => {
    expect(outputSize(3840, 2160, 1080)).toEqual({ w: 1920, h: 1080 });
    expect(outputSize(1280, 720, 1080)).toEqual({ w: 1280, h: 720 });
    expect(outputSize(1920, 800, 720)).toEqual({ w: 1728, h: 720 });
    expect(outputSize(720, 405, 1080)).toEqual({ w: 718, h: 404 });
  });
});

describe('shiftVtt', () => {
  const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nBonjour\n\n00:01:20.000 --> 00:01:25.500 line:90%\nPlus tard\n';
  it('décale et retire les répliques passées', () => {
    const out = shiftVtt(vtt, 60);
    expect(out).not.toContain('Bonjour');
    expect(out).toContain('00:00:20.000 --> 00:00:25.500 line:90%\nPlus tard');
    expect(out.startsWith('WEBVTT')).toBe(true);
  });
  it('réplique à cheval : commence à 0', () => {
    expect(shiftVtt(vtt, 2)).toContain('00:00:00.000 --> 00:00:02.000\nBonjour');
  });
  it('horodatages courts (mm:ss.mmm)', () => {
    expect(shiftVtt('WEBVTT\n\n01:10.000 --> 01:12.000\nX\n', 10)).toContain('00:01:00.000 --> 00:01:02.000');
  });
  it('sans décalage : inchangé', () => {
    expect(shiftVtt(vtt, 0)).toBe(vtt);
  });
});
