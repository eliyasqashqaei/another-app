/**
 * Minimal MP4 (ISO BMFF) audio demuxer.
 *
 * Instagram reels and TikTok videos are MP4 files that carry an AAC audio track.
 * AudD's standard endpoint accepts audio files (M4A, AAC, MP3, WAV, ...), not
 * video MP4, so we read the first seconds of the audio track out of the MP4 and
 * write them as a plain ADTS ".aac" file. No decoding is needed: AAC frames are
 * copied as they are and get a 7-byte ADTS header each.
 */

export interface AacResult {
  data: Uint8Array;
  sampleRate: number;
  channels: number;
  /** Seconds of audio in `data`. */
  seconds: number;
}

interface Box {
  type: string;
  /** First byte of the box content (after the header). */
  start: number;
  /** One past the last byte of the box. */
  end: number;
}

interface TrackTables {
  timescale: number;
  sampleRate: number;
  channels: number;
  /** 1 = AAC-LC, 5 = HE-AAC, ... */
  objectType: number;
  sampleIndex: number;
  stts: { count: number; delta: number }[];
  stsc: { firstChunk: number; samplesPerChunk: number }[];
  chunkOffsets: number[];
  sizes: number[];
  fixedSize: number;
}

function fourcc(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function childBoxes(view: DataView, start: number, end: number): Box[] {
  const boxes: Box[] = [];
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset);
    const type = fourcc(view, offset + 4);
    let header = 8;
    if (size === 1) {
      if (offset + 16 > end) break;
      size = Number(view.getBigUint64(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < header || offset + size > end) break;
    boxes.push({ type, start: offset + header, end: offset + size });
    offset += size;
  }
  return boxes;
}

function firstBox(view: DataView, parent: Box, type: string): Box | null {
  for (const box of childBoxes(view, parent.start, parent.end)) {
    if (box.type === type) return box;
  }
  return null;
}

function pathBox(view: DataView, parent: Box, path: string[]): Box | null {
  let current: Box | null = parent;
  for (const type of path) {
    if (!current) return null;
    current = firstBox(view, current, type);
  }
  return current;
}

interface DecoderInfo {
  objectType: number;
  sampleIndex: number;
  channels: number;
}

/** Walks the elementary stream descriptors inside `esds` for AudioSpecificConfig. */
function readDescriptors(view: DataView, start: number, end: number, out: DecoderInfo): void {
  let offset = start;
  while (offset + 2 <= end) {
    const tag = view.getUint8(offset);
    offset += 1;
    let length = 0;
    for (let i = 0; i < 4 && offset < end; i += 1) {
      const byte = view.getUint8(offset);
      offset += 1;
      length = (length << 7) | (byte & 0x7f);
      if ((byte & 0x80) === 0) break;
    }
    const body = offset;
    const bodyEnd = Math.min(offset + length, end);

    if (tag === 3) {
      // ES_Descriptor: ES_ID (2 bytes) + flags (1 byte) + optional fields.
      let cursor = body + 2;
      if (cursor < bodyEnd) {
        const flags = view.getUint8(cursor);
        cursor += 1;
        if (flags & 0x80) cursor += 2;
        if (flags & 0x40 && cursor < bodyEnd) {
          const urlLength = view.getUint8(cursor);
          cursor += 1 + urlLength;
        }
        if (flags & 0x20) cursor += 2;
        readDescriptors(view, cursor, bodyEnd, out);
      }
    } else if (tag === 4) {
      // DecoderConfigDescriptor: objectTypeIndication (1) + streamType (1) + bufferSize (3) + bitrates (8).
      readDescriptors(view, body + 13, bodyEnd, out);
    } else if (tag === 5 && body + 2 <= bodyEnd) {
      // AudioSpecificConfig: objectType (5 bits), samplingFrequencyIndex (4 bits), channelConfiguration (4 bits).
      const b0 = view.getUint8(body);
      const b1 = view.getUint8(body + 1);
      out.objectType = b0 >> 3;
      out.sampleIndex = ((b0 & 0x07) << 1) | (b1 >> 7);
      out.channels = (b1 >> 3) & 0x0f;
    }
    offset = bodyEnd;
  }
}

const SAMPLE_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

function sampleIndexFor(rate: number): number {
  const index = SAMPLE_RATES.indexOf(rate);
  return index === -1 ? 4 : index;
}

function parseAudioSampleEntry(view: DataView, entry: Box): (DecoderInfo & { sampleRate: number; channels: number }) | null {
  if (entry.end - entry.start < 36) return null;
  const version = view.getUint16(entry.start + 8);
  const channels = view.getUint16(entry.start + 16) || 2;
  const sampleRate = view.getUint32(entry.start + 24) >>> 16;
  const childrenStart = entry.start + 28 + (version === 1 ? 16 : version === 2 ? 36 : 0);

  const info: DecoderInfo = { objectType: 2, sampleIndex: sampleIndexFor(sampleRate), channels };
  for (const child of childBoxes(view, childrenStart, entry.end)) {
    if (child.type === 'esds' && child.end - child.start > 4) {
      readDescriptors(view, child.start + 4, child.end, info);
    }
  }
  return { ...info, sampleRate, channels: info.channels || channels };
}

function parseTrack(view: DataView, trak: Box): TrackTables | null {
  const mdia = firstBox(view, trak, 'mdia');
  if (!mdia) return null;
  const hdlr = firstBox(view, mdia, 'hdlr');
  if (!hdlr || hdlr.end - hdlr.start < 12 || fourcc(view, hdlr.start + 8) !== 'soun') return null;

  const mdhd = firstBox(view, mdia, 'mdhd');
  if (!mdhd) return null;
  const mdhdVersion = view.getUint8(mdhd.start);
  const timescale = mdhdVersion === 1 ? view.getUint32(mdhd.start + 20) : view.getUint32(mdhd.start + 12);
  if (!timescale) return null;

  const stbl = pathBox(view, mdia, ['minf', 'stbl']);
  if (!stbl) return null;

  const stsd = firstBox(view, stbl, 'stsd');
  if (!stsd || stsd.end - stsd.start < 16) return null;
  const entryCount = view.getUint32(stsd.start + 4);
  if (entryCount < 1) return null;
  const entries = childBoxes(view, stsd.start + 8, stsd.end).filter((box) => box.type === 'mp4a');
  if (entries.length === 0) return null;
  const codec = parseAudioSampleEntry(view, entries[0]);
  if (!codec) return null;

  const sttsBox = firstBox(view, stbl, 'stts');
  const stscBox = firstBox(view, stbl, 'stsc');
  const stszBox = firstBox(view, stbl, 'stsz');
  const stcoBox = firstBox(view, stbl, 'stco') ?? firstBox(view, stbl, 'co64');
  if (!sttsBox || !stscBox || !stszBox || !stcoBox) return null;

  const stts: TrackTables['stts'] = [];
  const sttsCount = view.getUint32(sttsBox.start + 4);
  for (let i = 0; i < sttsCount && sttsBox.start + 8 + i * 8 + 8 <= sttsBox.end; i += 1) {
    const at = sttsBox.start + 8 + i * 8;
    stts.push({ count: view.getUint32(at), delta: view.getUint32(at + 4) });
  }

  const stsc: TrackTables['stsc'] = [];
  const stscCount = view.getUint32(stscBox.start + 4);
  for (let i = 0; i < stscCount && stscBox.start + 8 + i * 12 + 12 <= stscBox.end; i += 1) {
    const at = stscBox.start + 8 + i * 12;
    stsc.push({ firstChunk: view.getUint32(at), samplesPerChunk: view.getUint32(at + 4) });
  }

  const fixedSize = view.getUint32(stszBox.start + 4);
  const sampleCount = view.getUint32(stszBox.start + 8);
  const sizes: number[] = [];
  if (fixedSize === 0) {
    for (let i = 0; i < sampleCount && stszBox.start + 12 + i * 4 + 4 <= stszBox.end; i += 1) {
      sizes.push(view.getUint32(stszBox.start + 12 + i * 4));
    }
  }

  const chunkOffsets: number[] = [];
  const isCo64 = stcoBox.type === 'co64';
  const chunkCount = view.getUint32(stcoBox.start + 4);
  for (let i = 0; i < chunkCount; i += 1) {
    const at = stcoBox.start + 8 + i * (isCo64 ? 8 : 4);
    if (at + (isCo64 ? 8 : 4) > stcoBox.end) break;
    chunkOffsets.push(isCo64 ? Number(view.getBigUint64(at)) : view.getUint32(at));
  }
  if (chunkOffsets.length === 0 || stsc.length === 0 || stts.length === 0) return null;
  if (fixedSize === 0 && sizes.length === 0) return null;

  return {
    timescale,
    sampleRate: codec.sampleRate,
    channels: codec.channels,
    objectType: codec.objectType,
    sampleIndex: codec.sampleIndex,
    stts,
    stsc,
    chunkOffsets,
    sizes,
    fixedSize,
  };
}

/**
 * Copies the first `maxSeconds` of the AAC audio track of an MP4 file into an
 * ADTS stream. Returns null when the data has no usable AAC audio track.
 */
export function extractAac(input: Uint8Array | ArrayBuffer, maxSeconds = 12.5): AacResult | null {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 64) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let tables: TrackTables | null = null;
  for (const box of childBoxes(view, 0, bytes.byteLength)) {
    if (box.type !== 'moov') continue;
    for (const trak of childBoxes(view, box.start, box.end)) {
      if (trak.type !== 'trak') continue;
      tables = parseTrack(view, trak);
      if (tables) break;
    }
    if (tables) break;
  }
  if (!tables) return null;

  const { timescale, stts, stsc, chunkOffsets, sizes, fixedSize } = tables;
  const maxSamples = Math.min(
    fixedSize === 0 ? sizes.length : Number.MAX_SAFE_INTEGER,
    stts.reduce((sum, entry) => sum + entry.count, 0),
  );

  const profile = tables.objectType >= 1 && tables.objectType <= 4 ? tables.objectType - 1 : 1;
  const channels = Math.max(1, Math.min(7, tables.channels));

  const frames: Uint8Array[] = [];
  let total = 0;
  let seconds = 0;
  let sampleIndex = 0;
  let sttsEntry = 0;
  let sttsLeft = stts[0].count;
  let scEntry = 0;

  outer: for (let chunk = 1; chunk <= chunkOffsets.length; chunk += 1) {
    while (scEntry + 1 < stsc.length && stsc[scEntry + 1].firstChunk <= chunk) scEntry += 1;
    let offset = chunkOffsets[chunk - 1];
    const perChunk = stsc[scEntry].samplesPerChunk;

    for (let i = 0; i < perChunk && sampleIndex < maxSamples; i += 1) {
      const size = fixedSize === 0 ? sizes[sampleIndex] : fixedSize;
      if (offset + size > bytes.byteLength) break outer;
      if (size > 0) {
        const frame = new Uint8Array(7 + size);
        const frameLength = 7 + size;
        frame[0] = 0xff;
        frame[1] = 0xf1;
        frame[2] = (profile << 6) | ((tables.sampleIndex & 0x0f) << 2) | ((channels >> 2) & 0x01);
        frame[3] = ((channels & 0x03) << 6) | ((frameLength >> 11) & 0x03);
        frame[4] = (frameLength >> 3) & 0xff;
        frame[5] = ((frameLength & 0x07) << 5) | 0x1f;
        frame[6] = 0xfc;
        frame.set(bytes.subarray(offset, offset + size), 7);
        frames.push(frame);
        total += frameLength;
        seconds += stts[sttsEntry].delta / timescale;
        if (seconds >= maxSeconds) break outer;
      }
      offset += size;
      sampleIndex += 1;
      sttsLeft -= 1;
      while (sttsLeft <= 0 && sttsEntry + 1 < stts.length) {
        sttsEntry += 1;
        sttsLeft = stts[sttsEntry].count;
      }
    }
  }

  if (frames.length === 0 || total === 0) return null;
  const data = new Uint8Array(total);
  let cursor = 0;
  for (const frame of frames) {
    data.set(frame, cursor);
    cursor += frame.length;
  }
  return { data, sampleRate: tables.sampleRate, channels, seconds };
}
