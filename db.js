import mongoose from 'mongoose';

const connectDB = async () => {
  try {
    await mongoose.connect('mongodb+srv://blog:blog@blog-app.6nh90.mongodb.net/PlaidFintech');
    console.log("MongoDB Connected");
  } catch (error) {
    console.error('Database connection error:', error);
    process.exit(1);
  }
};

export default connectDB;
