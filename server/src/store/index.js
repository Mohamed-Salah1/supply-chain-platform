import * as db from '../db.js';
import fileStore from './fileStore.js';
import pgStore from './pgStore.js';
export let store = fileStore;
/** Pick the driver after db.connect(): Postgres when a database is configured, JSON files otherwise. */
export async function initStore(opts = {}) { store = db.enabled() ? pgStore : fileStore; await store.init(opts); return store; }
