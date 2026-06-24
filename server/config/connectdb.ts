import mongoose from "mongoose";


const connectDB = async () => {
    try {
        await mongoose.connection.on('connected', () => {
            console.log('Connected to MongoDB');
        });
        await mongoose.connect(process.env.MONGO_URI || '');
    }catch(error){
        console.error('Error connecting to MongoDB:', error);
    }
}

export default connectDB;

