import 'dotenv/config';
import { MongoClient } from 'mongodb';
import fs from 'fs';
import path from 'path';

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'joyform';

if (!uri) {
  throw new Error('Set MONGODB_URI before migration.');
}

const file = new URL('../data/db.json', import.meta.url);

if (!fs.existsSync(file)) {
  throw new Error('data/db.json was not found.');
}

const data = JSON.parse(
  fs.readFileSync(file, 'utf8')
);

const client = new MongoClient(uri);

try {
  await client.connect();

  const db = client.db(dbName);

  for (const [id, user] of Object.entries(data.users || {})) {
    await db.collection('users').replaceOne(
      { _id: id },
      { ...user, _id: id, id },
      { upsert: true }
    );
  }

  for (const [id, form] of Object.entries(data.forms || {})) {
    await db.collection('forms').replaceOne(
      { _id: id },
      { ...form, _id: id, id },
      { upsert: true }
    );
  }

  for (const [id, submission] of Object.entries(data.subs || {})) {
    await db.collection('submissions').replaceOne(
      { _id: id },
      { ...submission, _id: id, id },
      { upsert: true }
    );
  }

  console.log('JoyForm migration completed.');
} finally {
  await client.close();
}