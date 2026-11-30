import mongoose from "mongoose";

const connectDB = async () => {
    try {
        mongoose.connection.on('connected', () => {
            console.log('Connected to MongoDB');
        });
        const uri = process.env.MONGODB_URI || process.env.MONGO_URI || '';
        if (!uri) {
            throw new Error('MongoDB connection string is missing. Set MONGODB_URI or MONGO_URI in .env');
        }
        await mongoose.connect(uri);
    } catch (error) {
        console.error('Error connecting to MongoDB:', error);
        process.exit(1);
    }
}

export default connectDB;
