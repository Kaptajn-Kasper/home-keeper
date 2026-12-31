// Makes an invitation to start a new home, which is also how the first person gets in:
//   docker exec home-keeper-prod-web-1 node server/dist/invite.js
import { join } from 'node:path';
import { readConfig } from './config.ts';
import { openDatabase } from './db/database.ts';
import { Store } from './db/store.ts';
import { hash, newSecret } from './secrets.ts';

const { origin, dataDir } = readConfig(process.env);
const db = openDatabase(dataDir, join(import.meta.dirname, '../migrations'));
const secret = newSecret();
new Store(db).addInvitation(hash(secret), null, null);
db.close();
console.log(`Works once, within 7 days:\n${origin}/invitation#${secret}`);
