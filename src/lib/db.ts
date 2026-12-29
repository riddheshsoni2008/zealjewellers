import mongoose from "mongoose";

const LOCAL_FALLBACK_URI = "mongodb://127.0.0.1:27017/jewelry_shop";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

let cached: MongooseCache = (global as any)._mongoose;

if (!cached) {
  cached = (global as any)._mongoose = { conn: null, promise: null };
}

export async function connectDB() {
  if (cached.conn && cached.conn.connection.readyState === 1) {
    return cached.conn;
  }

  // Clear stale cached connection if readyState is no longer connected
  if (cached.conn && cached.conn.connection.readyState !== 1) {
    cached.conn = null;
    cached.promise = null;
  }

  const isProduction =
    process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  const mongoUri = process.env.MONGODB_URI?.trim();

  if (!mongoUri && isProduction) {
    throw new Error(
      "MONGODB_URI is not configured in server environment variables."
    );
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      socketTimeoutMS: 45000,
    };

    cached.promise = mongoose
      .connect(mongoUri || LOCAL_FALLBACK_URI, opts)
      .then((m) => m);
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }

  return cached.conn;
}
