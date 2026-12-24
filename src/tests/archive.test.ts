import { strToU8, unzipSync, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBoardFile, exportWorkspaceFile, importArchive, readArchive, restoreWorkspace } from '@/features/import-export/archive';
import { imagePdf } from '@/features/import-export/pdf';
import { markup } from '@/features/text/doc';
import { putAsset } from '@/storage/assets';
import { createBoard, loadBoard, saveBoardChanges, trashBoard, updateBoard } from '@/storage/boards';
import { db } from '@/storage/db';
import { createFolder, ensureWorkspace } from '@/storage/folders';
import type { ImageElement } from '@/types/model';
import { make, resetDatabase } from './helpers';

beforeEach(async () => {
  await resetDatabase();
  await ensureWorkspace((s) => s);
});

async function sampleBoard() {
  const folder = await createFolder('Trips');
  const board = await createBoard({ name: 'Città & idee 🚀', folderId: folder.id, color: 'teal' });
  const asset = await putAsset(new Blob([new Uint8Array([1, 2, 3, 255])], { type: 'image/png' }), 'photo.png');
  const note = make('sticky', { boardId: board.id, content: markup('**Ciao** mondo') });
  const image = make('image', { boardId: board.id, assetId: asset.id, alt: 'A photo' });
  const line = make('connector', { boardId: board.id, from: { elementId: note.id, anchor: 'auto', x: 0, y: 0 }, to: { elementId: image.id, anchor: 'auto', x: 0, y: 0 } });
  await saveBoardChanges(board.id, { upserts: [note, image, line], removals: [], board: { elementCount: 3 } });
  return { board, note, image, asset, folder };
}

describe('.cronoboard files', () => {
  it('brings a board back complete, next to the original', async () => {
    const { board } = await sampleBoard();
    const content = await readArchive(await exportBoardFile(board.id));
    expect(content).toMatchObject({ kind: 'board', bytes: 4 });
    const [copy] = await importArchive(content);
    expect(copy!.id).not.toBe(board.id);
    expect(await db.boards.count()).toBe(2);
    const { elements } = (await loadBoard(copy!.id))!;
    expect(copy).toMatchObject({ name: 'Città & idee 🚀', color: 'teal' });
    expect(elements.map((e) => e.type).sort()).toEqual(['connector', 'image', 'sticky']);
    expect(elements.find((e) => e.type === 'sticky')).toMatchObject({ content: markup('**Ciao** mondo') });
  });

  it('works on a device that has never seen the files', async () => {
    const { board } = await sampleBoard();
    const file = await exportBoardFile(board.id);
    await resetDatabase();
    const [copy] = await importArchive(await readArchive(file));
    const image = (await loadBoard(copy!.id))!.elements.find((e): e is ImageElement => e.type === 'image')!;
    const asset = (await db.assets.get(image.assetId))!;
    expect(asset).toMatchObject({ name: 'photo.png', mime: 'image/png' });
    expect([...new Uint8Array(await asset.blob.arrayBuffer())]).toEqual([1, 2, 3, 255]);
  });

  it('restores a whole workspace in place of the current one', async () => {
    const { board } = await sampleBoard();
    await updateBoard(board.id, { favorite: true });
    const old = await createBoard({ name: 'In the trash' });
    await trashBoard(old.id);
    const backup = await exportWorkspaceFile();
    await createBoard({ name: 'Made after the backup' });
    const content = await readArchive(backup);
    expect(content).toMatchObject({ kind: 'workspace', workspaceName: 'My workspace' });
    await restoreWorkspace(content);
    const boards = await db.boards.toArray();
    expect(boards.map((b) => b.name).sort()).toEqual(['Città & idee 🚀', 'In the trash']);
    expect(boards.find((b) => b.name === 'In the trash')?.trashedAt).toBeTypeOf('number');
    const back = boards.find((b) => b.favorite)!;
    expect((await db.folders.get(back.folderId!))?.name).toBe('Trips');
    expect((await db.folders.toArray()).filter((f) => f.name === 'Trips')).toHaveLength(1);
  });

  it('refuses files that are not CronoBoard files', async () => {
    const zip = (files: Record<string, unknown>) => new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(JSON.stringify(v))]))) as Uint8Array<ArrayBuffer>]);
    await expect(readArchive(new Blob(['hello']))).rejects.toThrow('damaged');
    await expect(readArchive(zip({ 'manifest.json': { format: 'something-else' } }))).rejects.toThrow('damaged');
    await expect(readArchive(zip({ 'manifest.json': { format: 'cronoboard', schemaVersion: 1, kind: 'board' } }))).rejects.toThrow('does not contain a board');
    await expect(readArchive(zip({ 'manifest.json': { format: 'cronoboard', schemaVersion: 999, kind: 'board' }, 'board.json': { board: { id: 'b' }, elements: [] } }))).rejects.toThrow('newer version');
    expect(await db.boards.count()).toBe(0);
  });

  it('cleans hostile content and ignores unexpected files', async () => {
    const { board } = await sampleBoard();
    const files = unzipSync(new Uint8Array(await (await exportBoardFile(board.id)).arrayBuffer()));
    const doc = JSON.parse(new TextDecoder().decode(files['board.json'])) as { board: Record<string, unknown>; elements: Record<string, unknown>[] };
    doc.elements.push({ type: 'html', id: 'x', html: '<script>alert(1)</script>' });
    doc.elements[0] = { ...make('sticky'), content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'go', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }] } };
    files['board.json'] = strToU8(JSON.stringify(doc));
    files['../../evil.html'] = strToU8('<script>');
    const content = await readArchive(new Blob([zipSync(files) as Uint8Array<ArrayBuffer>]));
    expect(content.boards[0]!.elements).toHaveLength(3);
    expect(JSON.stringify(content)).not.toContain('javascript:');
  });
});

describe('PDF writer', () => {
  it('writes a file whose cross-reference table points at every object', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const bytes = new Uint8Array(await imagePdf(jpeg, 200, 100, 150, 75, 'Città').arrayBuffer());
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(6);
    offsets.forEach((at, i) => expect(text.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(text).toContain('/MediaBox [0 0 150.00 75.00]');
    expect(text).toContain('/Length 7');
  });
});
