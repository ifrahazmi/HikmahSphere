import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import MaktabPayment from '../models/MaktabPayment';

const rootDir = path.resolve(__dirname, '../..');
dotenv.config({ path: path.join(rootDir, '.env') });

type MaktabPaymentModelType = typeof MaktabPayment & {
  updateMany: (filter: Record<string, unknown>, update: Record<string, unknown>) => Promise<{ modifiedCount?: number }>;
};

const MaktabPaymentModel = MaktabPayment as MaktabPaymentModelType;

const run = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI_LOCAL || process.env.MONGODB_URI || 'mongodb://localhost:27017/hikmahsphere';
    const hasPathDb = /^mongodb(\+srv)?:\/\/[^/]+\/[^?]+/i.test(mongoUri);
    await mongoose.connect(mongoUri, hasPathDb ? {} : { dbName: 'hikmahsphere' });

    const result = await MaktabPaymentModel.updateMany(
      { $or: [{ fundCategory: { $exists: false } }, { fundCategory: null }] },
      { $set: { fundCategory: 'Other' } }
    );

    const modified = Number(result?.modifiedCount || 0);
    await MaktabPayment.collection.createIndex({ type: 1, fundCategory: 1, paymentDate: -1 });

    console.log(`Backfilled fundCategory for ${modified} Maktab transaction(s) with default Other.`);
    process.exit(0);
  } catch (error) {
    console.error('Failed to migrate maktab fundCategory:', error);
    process.exit(1);
  }
};

void run();
