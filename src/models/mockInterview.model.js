import mongoose from "mongoose";
const answerSchema = new mongoose.Schema({
 questionId:String,
 category:String,
 questionType:{type:String,enum:["coding","conceptual","practical"],default:"conceptual"},
 question:String,
 answer:String,
 score:{type:Number,min:0,max:100},
 feedback:String,
 idealAnswer:String,
},{_id:false});
const mockInterviewSchema = new mongoose.Schema({
 user:{type:mongoose.Schema.Types.ObjectId,ref:"users",required:true,index:true},
 jobRole:{type:String,required:true}, difficulty:{type:String,enum:["easy","medium","hard"],required:true},
 resumeText:String, jobDescription:String,
 questions:[{
  questionId:String,
  category:{type:String,enum:["technical","behavioral","practical","coding"]},
  question:String,
  topic:String,
  questionType:{type:String,enum:["coding","conceptual","practical"],default:"conceptual"},
 }],
 answers:[answerSchema], totalScore:{type:Number,min:0,max:100}, strengths:[String], weaknesses:[String],
 improvementRoadmap:[{day:Number,focus:String,tasks:[String]}], status:{type:String,enum:["in-progress","completed"],default:"in-progress"}
},{timestamps:true});
export default mongoose.model("MockInterview",mockInterviewSchema);
