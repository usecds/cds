import type { ContentType } from "./core/content-types.js";

export interface ChannelManifest {
  schemaVersion: 1;
  channel: string;
  releaseId: string;
  updatedAt: string; // ISO date-time string
}

export interface Reference {
  collection: string;
  id: string;
}

export type ProvenanceStatus = "original" | "human" | "machine" | "reviewed";

export interface ProvenanceMarker {
  status: ProvenanceStatus;
  from?: string; // translations: locale the text was translated from
  sourceHash?: string; // translations: sha256 of the source text at translation time
  model?: string; // machine: model/version that produced the value
}

// Where values came from: translated fields per locale, and non-localized fields
export interface Provenance {
  translations?: Record<string, Record<string, ProvenanceMarker>>; // locale -> field -> marker
  fields?: Record<string, ProvenanceMarker>; // field -> marker
}

export interface CollectionItem {
  id: string;
  key: string;
  translations: Record<string, Record<string, any>>;
  references?: Reference[];
  media?: string[];
  _provenance?: Provenance;
  [key: string]: any;
}

// Item of the reserved _media collection; id = the media file's virtual path
export interface MediaMetadataItem extends CollectionItem {
  name?: string; // readable output file name; defaults to the original file name
  translations: Record<string, { alt?: string | null; description?: string | null; [field: string]: any }>;
  focalPoint?: { x: number; y: number }; // 0..1, relative to width/height
  focalPoints?: Record<string, { x: number; y: number }>; // named points of interest, e.g. per crop
  width?: number; // intrinsic size in pixels
  height?: number;
  variants?: MediaVariant[]; // sizes rendered at publish for the targets' presets
}

// One rendered size of an image: a media file of the release (path), made for a preset
export interface MediaVariant {
  path: string; // virtual path of the rendered file
  preset: string;
  breakpoint: string;
  dpr: number;
  width: number; // pixels
  height: number;
  format: "avif" | "webp" | "jpeg" | "png";
}

export interface Collection {
  schemaVersion: 1;
  collection: string;
  items: CollectionItem[];
}

export interface CollectionMeta {
  hash: string;
  itemCount: number;
  size: number; // bytes of the stored object
}

export interface MediaMeta {
  hash: string;
  size: number;
  mimeType: string;
}

export interface TranslationCounts {
  expected: number; // fields with a non-empty source text
  translated: number; // includes stale and machine
  missing: number;
  stale: number; // source text changed after translation
  machine: number;
}

export interface TranslationSummary {
  sourceLocale: string;
  locales: Record<string, TranslationCounts>; // excludes the source locale
  overall: TranslationCounts;
}

export interface ReleaseManifest {
  schemaVersion: 1;
  releaseId: string;
  createdAt: string; // ISO date-time string
  sourceReadAt?: string; // when the publisher started reading the source: its content is at least this recent
  collections: Record<string, CollectionMeta>;
  media: Record<string, MediaMeta>;
  translations?: TranslationSummary;
  targets?: string[]; // targets whose requirements this release satisfies
}

// Media asset structure for CMS Source adapter
export interface SourceMedia {
  virtualPath: string; // e.g. "banners/hero.png"
  content: Buffer;
  mimeType: string;
}

// Where an item or media file lives in the source system (paths are relative to the source's baseUrl)
export interface SourceItemRef {
  id: string;
  collection?: string; // the source collection, when items of one CDS collection come from several
  path?: string;
  // Where the item's fields come from, keyed by field path in the CDS item ("translations.en.title")
  fields?: Record<string, SourceFieldRef>;
}

// The source field a published value comes from: what an edit of that value has to change
export interface SourceFieldRef {
  collection: string; // source collection
  id: string; // source record id
  field: string; // source field
  format?: "plain" | "html"; // text format, for editors (default plain)
  editable?: boolean; // false for derived values: shown, but not editable in place (default true)
  via?: string; // a list (one-to-many): the field on the child records that points back to this record
  related?: string; // a list: the CDS collection its items are in (known even while the list is empty)
}

// An edit of one published value, addressed by its source field (the optional write side of an adapter)
// A field value an editor sets: text, or a scalar (e.g. a yes/no field)
export type EditValue = string | number | boolean | null;

export interface SourceEdit {
  ref: SourceFieldRef;
  value: EditValue;
  basedOn: EditValue; // the value the editor saw; the adapter refuses the edit when the source changed since
}

export type EditResult =
  | { status: "saved"; value: EditValue }
  | { status: "conflict"; current: EditValue }
  | { status: "rejected"; message: string; code?: number };

// The editor's own session with the source system. CDS holds no write credentials.
export interface EditorSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // epoch ms
  user?: { id: string; name?: string };
}

/**
 * The optional write side of a source adapter. Edits go to the source system, never into a release:
 * the next publish includes them. Adapters without it simply offer no editing.
 */
export interface SourceWriter {
  login(credentials: { email: string; password: string }): Promise<EditorSession>;
  refresh?(session: EditorSession): Promise<EditorSession>;
  logout?(session: EditorSession): Promise<void>;
  read(ref: SourceFieldRef, session: EditorSession): Promise<EditValue>;
  write(edit: SourceEdit, session: EditorSession): Promise<EditResult>;
  /** Creates a record in a source collection (source field names, relations as the source takes them); returns its id */
  create?(collection: string, data: Record<string, unknown>, session: EditorSession): Promise<string>;
  /** Uploads a file to the source system; returns its id there, the value of a file field */
  upload?(file: SourceUpload, session: EditorSession): Promise<string>;
  /** Deletes a record of a source collection (for items whose content type has no status to unpublish with) */
  delete?(collection: string, id: string, session: EditorSession): Promise<void>;
}

/** @deprecated The adapter's write side is a SourceWriter; the alias goes in the next breaking release */
export type SourceEditor = SourceWriter;

// A file to add to the source system (an image for a file field); rendering happens at release
export interface SourceUpload {
  content: Buffer;
  filename: string;
  mimeType: string;
  title?: string; // the source's title (Directus: published as the alt text)
  description?: string;
}

/**
 * Changes to the site structure in CDS terms (pages, routes, blocks, menus), for previews. Optional,
 * like all editing. The source system's shape of these is site-specific, so this is implemented next
 * to the site's mapping (the mapping's inverse), on top of the adapter's editor. Ids are CDS ids.
 */
export interface StructureEditor {
  /** Block types that can be added, e.g. ["hero", "text"] */
  blockTypes(): string[];
  createPage(input: { title: string; slug: string; status?: string }, session: EditorSession): Promise<{ page: string }>;
  /**
   * Adds a block after another (null: at the top, undefined: at the end): to the page, or with
   * `parent` and `slot` to that slot of a block on the page (`after` is then a block in the slot)
   */
  addBlock(
    input: { page: string; type: string; after?: string | null; texts?: Record<string, string>; parent?: string; slot?: string },
    session: EditorSession
  ): Promise<{ block: string }>;
  /**
   * Puts the page's published blocks in this order, or with `parent` and `slot` that slot's blocks;
   * content the release doesn't show keeps its place
   */
  reorderBlocks(input: { page: string; blocks: string[]; parent?: string; slot?: string }, session: EditorSession): Promise<void>;
  /** A menu entry linking a page (canonical: the page's route) or a URL, under a menu or another entry */
  addMenuEntry(
    input: { parent: string; label: string; page?: string; url?: string; canonical?: boolean },
    session: EditorSession
  ): Promise<{ entry: string }>;
}

export interface SourceMediaRef extends SourceItemRef {
  adapter: string;
}

// Source map: build artifact linking published content back to the source system. Never published.
export interface SourceMap {
  sources: Record<string, { baseUrl?: string }>; // keyed by adapter name
  collections: Record<string, {
    source?: { adapter: string; collection: string };
    items: Record<string, SourceItemRef>; // keyed by CDS item id
  }>;
  media: Record<string, SourceMediaRef>; // keyed by virtual path
  contentTypes?: ContentType[]; // the content types the release was mapped with: what editors can create
}

// CMS source adapter interface
export interface ContentSource {
  getCollections(): Promise<Record<string, CollectionItem[]>>;
  getMedia(): Promise<SourceMedia[]>;
  getSourceMap?(): Promise<SourceMap>;
  getSourceLocale?(): Promise<string | undefined>; // the CMS's original-content language, if known
}

// Target storage adapter interface
export interface ObjectStore {
  writeObject(hash: string, content: string): Promise<void>;
  writeMedia(hash: string, ext: string, content: Buffer): Promise<void>;
  writeRelease(releaseId: string, manifest: ReleaseManifest): Promise<void>;
  writeChannelManifest(channel: string, manifest: ChannelManifest): Promise<void>;

  listChannels(): Promise<string[]>;
  readChannelManifest(channel: string): Promise<ChannelManifest | null>;
  
  readRelease(releaseId: string): Promise<ReleaseManifest | null>;
  listReleases(): Promise<string[]>;
  deleteRelease(releaseId: string): Promise<void>;
  
  readObject(hash: string): Promise<string | null>;
  listObjects(): Promise<string[]>;
  deleteObject(hash: string): Promise<void>;
  objectSize(hash: string): Promise<number | null>; // bytes, null if missing
  
  listMedia(): Promise<string[]>; // Returns filenames like "<hash>.<ext>"
  deleteMedia(filename: string): Promise<void>;
  mediaSize(filename: string): Promise<number | null>; // bytes, null if missing
}
