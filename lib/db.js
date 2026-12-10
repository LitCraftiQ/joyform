import { MongoClient } from 'mongodb';
import crypto from 'crypto';

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'joyform';

let clientPromise;
let indexesPromise;

async function getClient() {
  if (!uri) {
    throw new Error('MONGODB_URI is not configured.');
  }

  if (!clientPromise) {
    const client = new MongoClient(uri, {
        maxPoolSize: 5,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 15000,
        socketTimeoutMS: 45000,
        retryReads: true,
        retryWrites: true,
      });

    clientPromise = client.connect().catch((error) => {
      clientPromise = null;
      throw error;
    });
  }

  return clientPromise;
}

export async function getDB() {
  const client = await getClient();
  const db = client.db(dbName);

  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection('users').createIndex(
        { email: 1 },
        { unique: true }
      ),

      db.collection('users').createIndex(
        { sub: 1 },
        { unique: true, sparse: true }
      ),

      db.collection('forms').createIndex(
        { workKey: 1 },
        { unique: true }
      ),

      db.collection('forms').createIndex({
        ownerId: 1,
        created: -1,
      }),

      db.collection('submissions').createIndex({
        formId: 1,
        at: 1,
      }),
    ]).catch((error) => {
      indexesPromise = null;
      throw error;
    });
  }

  await indexesPromise;

  return db;
}

export const rand = (length = 12) =>
  crypto.randomBytes(length).toString('hex').slice(0, length);