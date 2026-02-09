import mongoose from 'mongoose';

const walletSchema = new mongoose.Schema({
  currency: {
    type: String,
    required: true,
    default: 'EUR',
  },
  balance: {
    type: Number,
    required: true,
    default: 0,
  },
  userId: {
    type: String,
    required: true,
    unique: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});


export default mongoose.model('Wallet', walletSchema);
