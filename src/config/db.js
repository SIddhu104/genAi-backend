import mongoose from "mongoose"

const dbConnect=async(req,res)=>{
  try {
    
      await mongoose.connect(process.env.MONGO_URL)
      console.log('Connected to Database');
  } catch (error) {
     console.log('Error is :',error);
     
  }
}

export default dbConnect