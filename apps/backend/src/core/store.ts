// Storage contract shared by MongoDB (server), memory (tests) and IndexedDB (browser demo).
export type Doc = { id: string };
export type Filter = Record<string, unknown>;

export interface Store {
  find<T extends Doc>(collection: string, filter?: Filter): Promise<T[]>;
  get<T extends Doc>(collection: string, id: string): Promise<T | null>;
  /** Returns false when the id is taken. Unique rules are expressed as ids. */
  insert<T extends Doc>(collection: string, doc: T): Promise<boolean>;
  /** Applies the patch only if every field in `expect` still matches. */
  update(collection: string, id: string, patch: Filter, expect?: Filter): Promise<boolean>;
  remove(collection: string, id: string): Promise<void>;
}

export type Data = Record<string, Record<string, Doc>>;
const matches = (doc: object, filter: Filter) =>
  Object.entries(filter).every(([key, value]) => (doc as Filter)[key] === value);

export class MemoryStore implements Store {
  constructor(
    public data: Data = {},
    private onChange: () => void = () => {},
  ) {}
  private table(name: string) {
    return (this.data[name] ??= {});
  }
  async find<T extends Doc>(collection: string, filter: Filter = {}) {
    return structuredClone(Object.values(this.table(collection)).filter((d) => matches(d, filter))) as T[];
  }
  async get<T extends Doc>(collection: string, id: string) {
    const doc = this.table(collection)[id];
    return doc ? (structuredClone(doc) as T) : null;
  }
  async insert<T extends Doc>(collection: string, doc: T) {
    if (this.table(collection)[doc.id]) return false;
    this.table(collection)[doc.id] = structuredClone(doc);
    this.onChange();
    return true;
  }
  async update(collection: string, id: string, patch: Filter, expect: Filter = {}) {
    const doc = this.table(collection)[id];
    if (!doc || !matches(doc, expect)) return false;
    Object.assign(doc, structuredClone(patch));
    this.onChange();
    return true;
  }
  async remove(collection: string, id: string) {
    delete this.table(collection)[id];
    this.onChange();
  }
}
