import mongoose from "mongoose";
const dbConnect=async()=>{
 if(!process.env.MONGO_URL) throw new Error("MONGO_URL is missing from environment variables.");
 await mongoose.connect(process.env.MONGO_URL);
 console.log("Connected to MongoDB.");
};
export default dbConnect;
