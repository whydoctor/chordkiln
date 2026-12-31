import { IDBPDatabase, openDB } from 'idb';
import { Doc, parseDoc } from './model';

interface Row { id: string; name: string; updated: number; doc: Doc }
let db: Promise<IDBPDatabase> | null = null;
const open = () => (db ??= openDB('chordkiln', 1, { upgrade(d) { d.createObjectStore('projects', { keyPath: 'id' }); d.createObjectStore('meta'); } }));

export async function saveProject(doc: Doc) {
  const tx = (await open()).transaction(['projects', 'meta'], 'readwrite');
  await Promise.all([tx.objectStore('projects').put({ id: doc.id, name: doc.name, updated: Date.now(), doc }), tx.objectStore('meta').put(doc.id, 'last'), tx.done]);
}
export async function listProjects(): Promise<Row[]> { return ((await (await open()).getAll('projects')) as Row[]).sort((a, b) => b.updated - a.updated); }
export async function removeProject(id: string) { await (await open()).delete('projects', id); }
export async function lastProject(): Promise<Doc | null> {
  const d = await open(), id = await d.get('meta', 'last');
  const row = (id && (await d.get('projects', id))) as Row | undefined;
  return row ? parseDoc(row.doc) : null;
}

// ---- files ----
type Downloads = { save(o: { filename: string; data: Blob }): Promise<unknown> };
const host = (window as any).claude;
/** Inside a Claude artifact, downloads go through the viewer; on a normal site, through a link. */
let viaHost: Downloads | null = null;
export const hosted = typeof host?.use === 'function';
if (hosted) host.use('downloads').then((x: Downloads | null) => { viaHost = x; }).catch(() => {});
/** A minimal uncompressed ZIP holding one file. */
export function zipOne(name: string, data: Uint8Array): Uint8Array {
  let crc = ~0; for (const b of data) { crc ^= b; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); } crc = ~crc >>> 0;
  const n = new TextEncoder().encode(name), le = (v: number, size: number) => Array.from({ length: size }, (_, i) => (v >>> (8 * i)) & 255);
  const common = [...le(20, 2), ...le(0x800, 2), ...le(0, 2), ...le(0, 2), ...le(0x21, 2), ...le(crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(n.length, 2), ...le(0, 2)];
  const local = [0x50, 0x4b, 3, 4, ...common, ...n], dir = [0x50, 0x4b, 1, 2, ...le(20, 2), ...common, ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(0, 4), ...n], at = local.length + data.length;
  const out = new Uint8Array(at + dir.length + 22); out.set(local); out.set(data, local.length); out.set(dir, at); out.set([0x50, 0x4b, 5, 6, ...le(0, 4), ...le(1, 2), ...le(1, 2), ...le(dir.length, 4), ...le(at, 4), ...le(0, 2)], at + dir.length);
  return out;
}
/** Saves a file and returns the message to show. */
export async function saveFile(filename: string, data: Uint8Array | string, type: string): Promise<string> {
  filename = filename.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'ChordKiln';
  if (hosted && typeof data !== 'string') { data = zipOne(filename, data); filename = filename.replace(/\.mid$/, '') + ' MIDI.zip'; type = 'application/zip'; } // Claude's viewer can't save .mid directly
  const blob = new Blob([data as BlobPart], { type });
  if (hosted) { if (!viaHost) throw new Error('File downloads aren’t ready in this view. Try again in a moment.'); try { await viaHost.save({ filename, data: blob }); } catch (e: any) { throw new Error(e?.code === 'declined' ? 'Export canceled.' : e?.message || 'The file wasn’t saved.'); }
    return type === 'application/zip' ? 'Exported as a ZIP. Open it to get the MIDI file.' : 'Exported'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return 'Exported';
}
