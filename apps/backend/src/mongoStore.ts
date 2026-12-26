import mongoose from "mongoose";
import type { Doc, Filter, Store } from "./core/store.js";

// Document ids are stored as _id, so the "unique id" rules in the core are enforced by MongoDB.
type Row = { _id: string } & Record<string, unknown>;
const table = (name: string) => mongoose.connection.db!.collection<Row>(name);
const out = <T>({ _id, ...rest }: Row) => ({ ...rest, id: _id }) as T;
const query = ({ id, ...rest }: Filter) => (id === undefined ? rest : { ...rest, _id: id as string });

export const mongoStore: Store = {
  async find<T extends Doc>(collection: string, filter: Filter = {}) {
    return (await table(collection).find(query(filter)).toArray()).map((row) => out<T>(row));
  },
  async get<T extends Doc>(collection: string, id: string) {
    const row = await table(collection).findOne({ _id: id });
    return row ? out<T>(row) : null;
  },
  async insert<T extends Doc>(collection: string, { id, ...rest }: T) {
    try {
      await table(collection).insertOne({ _id: id, ...rest });
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }
  },
  async update(collection, id, patch, expect = {}) {
    const { id: _ignored, ...set } = patch;
    const result = await table(collection).updateOne({ ...query(expect), _id: id }, { $set: set });
    return result.matchedCount === 1;
  },
  async remove(collection, id) {
    await table(collection).deleteOne({ _id: id });
  },
};
