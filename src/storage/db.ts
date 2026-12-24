import Dexie, { type EntityTable } from 'dexie';
import type {
  Asset,
  Board,
  BoardElement,
  BoardSnapshot,
  Folder,
  Template,
  Thumbnail,
  UserPreferences,
  Workspace,
} from '@/types/model';

export interface PreferenceRow {
  key: 'user';
  value: UserPreferences;
}

class CronoBoardDatabase extends Dexie {
  workspaces!: EntityTable<Workspace, 'id'>;
  folders!: EntityTable<Folder, 'id'>;
  boards!: EntityTable<Board, 'id'>;
  elements!: EntityTable<BoardElement, 'id'>;
  assets!: EntityTable<Asset, 'id'>;
  snapshots!: EntityTable<BoardSnapshot, 'id'>;
  thumbnails!: EntityTable<Thumbnail, 'boardId'>;
  templates!: EntityTable<Template, 'id'>;
  preferences!: EntityTable<PreferenceRow, 'key'>;

  constructor() {
    super('cronoboard');
    // Index changes go in a new `version(n)`. Changes to the shape of a board
    // document go in `schema/migrations.ts`, which also covers imported files.
    this.version(1).stores({
      workspaces: 'id',
      folders: 'id, order',
      boards: 'id, folderId, updatedAt, trashedAt',
      elements: 'id, boardId, type',
      assets: 'id, hash',
      snapshots: 'id, boardId, [boardId+createdAt]',
      thumbnails: 'boardId',
      templates: 'id',
      preferences: 'key',
    });
  }
}

export const db = new CronoBoardDatabase();
