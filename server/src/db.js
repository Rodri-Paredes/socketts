const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/storage_cluster';
    await mongoose.connect(uri);
    console.log(`[DB] ✅ MongoDB conectado: ${uri}`);
  } catch (error) {
    console.error('[DB] ❌ Error conectando a MongoDB:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
