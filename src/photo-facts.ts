// What a JPEG's EXIF says about where and when it was taken: shown to the agent in the upload's label.

export interface PhotoFacts {
  /** Capture time as written by the camera, local to it: `YYYY-MM-DD HH:MM`. */
  taken?: string;
  lat?: number;
  lon?: number;
}

/** The label the agent reads: the file name, then the facts the photo carries. */
export function labelWithFacts(
  label: string,
  facts: PhotoFacts
): string | undefined {
  const parts = [
    ...(facts.taken !== undefined ? [`taken ${facts.taken}`] : []),
    ...(facts.lat !== undefined && facts.lon !== undefined
      ? [`at ${facts.lat}, ${facts.lon}`]
      : [])
  ];
  const shown = parts.length === 0 ? '' : `(${parts.join(' ')})`;
  return [label, shown].filter((s) => s !== '').join(' ') || undefined;
}

const EXIF_IFD = 0x8769,
  GPS_IFD = 0x8825,
  DATE_TIME_ORIGINAL = 0x9003,
  GPS_LATITUDE_REF = 1,
  GPS_LATITUDE = 2,
  GPS_LONGITUDE_REF = 3,
  GPS_LONGITUDE = 4;

export function photoFacts(bytes: Uint8Array): PhotoFacts {
  try {
    return read(bytes);
  } catch {
    return {};
  }
}

function read(bytes: Uint8Array): PhotoFacts {
  const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.byteLength < 4 || b.getUint16(0) !== 0xffd8) return {};
  let o = 2,
    t = -1;
  while (o + 10 < b.byteLength) {
    const m = b.getUint16(o),
      len = b.getUint16(o + 2);
    if (m === 0xffe1 && b.getUint32(o + 4) === 0x45786966) {
      t = o + 10;
      break;
    }
    if (m === 0xffda) break;
    o += 2 + len;
  }
  if (t < 0) return {};
  const le = b.getUint16(t) === 0x4949;
  const u16 = (p: number) => b.getUint16(t + p, le),
    u32 = (p: number) => b.getUint32(t + p, le);
  const ifd = (p: number | undefined) => {
    const r: Record<number, string | number | number[]> = {};
    if (!p || t + p + 2 > b.byteLength) return r;
    for (let i = 0, n = u16(p); i < n; i++) {
      const e = p + 2 + i * 12;
      if (t + e + 12 > b.byteLength) break;
      const tag = u16(e),
        type = u16(e + 2),
        c = u32(e + 4);
      const size =
          (({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 } as Record<number, number>)[type] ??
            1) * c,
        v = size > 4 ? u32(e + 8) : e + 8;
      if (t + v + size > b.byteLength) continue;
      if (type === 2) {
        let s = '';
        for (let k = 0; k < c; k++) {
          const ch = b.getUint8(t + v + k);
          if (ch) s += String.fromCharCode(ch);
        }
        r[tag] = s.trim();
      } else if (type === 5)
        r[tag] = Array.from(
          { length: c },
          (_, k) => u32(v + k * 8) / u32(v + k * 8 + 4)
        );
      else if (type === 4) r[tag] = u32(v);
      else if (type === 3) r[tag] = u16(v);
    }
    return r;
  };
  const z = ifd(u32(4));
  const x = ifd(z[EXIF_IFD] as number | undefined),
    g = ifd(z[GPS_IFD] as number | undefined);
  const deg = (a: unknown, ref: unknown) =>
    Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)
      ? +(
          (ref === 'S' || ref === 'W' ? -1 : 1) *
          (a[0] + a[1] / 60 + a[2] / 3600)
        ).toFixed(4)
      : undefined;
  const when = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d)/.exec(
    String(x[DATE_TIME_ORIGINAL] ?? '')
  );
  const clockSet =
    when !== null && +when[1]! > 0 && +when[2]! > 0 && +when[3]! > 0;
  const lat = deg(g[GPS_LATITUDE], g[GPS_LATITUDE_REF]),
    lon = deg(g[GPS_LONGITUDE], g[GPS_LONGITUDE_REF]);
  const fixed =
    lat !== undefined && lon !== undefined && (lat !== 0 || lon !== 0);
  return {
    ...(clockSet
      ? { taken: `${when[1]}-${when[2]}-${when[3]} ${when[4]}` }
      : {}),
    ...(fixed ? { lat, lon } : {})
  };
}
