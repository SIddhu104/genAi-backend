import mongoose from 'mongoose'
/**
 * - job description :String
 * - resume text :string
 * - self description : String
 * 
 * - match score : Number
 * 
 * - Technical qustions :[{
 *    qustion:'',
 *    intention :'',
 *    answer :'',
 * },{
 *    qustion:'',
 *    intention :'',
 *    answer :'',
 * },.......
 * ]
 * - Behavioural Question:[{
 *    qustion:'',
 *    intention :'',
 *    answer :'',
 * },{
 *    qustion:'',
 *    intention :'',
 *    answer :'',
 * },.....]
 * 
 * - Skill gaps :[{
 *    skills :'',
 *    reason:'',
 *    enum: ['low','mediumn', 'high']
 * },{
 *    skills :'',
 *    reason:'',
 *    enum: ['low','mediumn', 'high']
 * },.....]
 * 
 * - Preparation Plan :[{
 *   day:number,
 *   focus:string,
 *   task:[ array of strings]
 * },{
 *   day:number,
 *   focus:string,
 *   task:[ array of strings]
 * },.....]
 */

const technicalQuestionSchema = new mongoose.Schema({
    question: {
        type: String,
        required: [true, "Technical question is required"]
    },
    intention: {
        type: String,
        required: [true, "Intention is required"]
    },
    answer: {
        type: String,
        required: [true, "Answer is required"]
    }
}, {
    _id: false
})

const behavioralQuestionSchema = new mongoose.Schema({
    question: {
        type: String,
        required: [true, "Technical question is required"]
    },
    intention: {
        type: String,
        required: [true, "Intention is required"]
    },
    answer: {
        type: String,
        required: [true, "Answer is required"]
    }
}, {
    _id: false
})

const skillGapSchema = new mongoose.Schema({
    skill: {
        type: String,
        required: [true, "Skill is required"]
    },
    severity: {
        type: String,
        enum: ["low", "medium", "high"],
        required: [true, "Severity is required"]
    }
}, {
    _id: false
})

const preparationPlanSchema = new mongoose.Schema({
    day: {
        type: Number,
        required: [true, "Day is required"]
    },
    focus: {
        type: String,
        required: [true, "Focus is required"]
    },
    tasks: [{
        type: String,
        required: [true, "Task is required"]
    }]
})


const interviewReportSchema = new mongoose.Schema({
    jobDescription: {
        type: String,
        required: [true, 'Job Description is required'],
    },
    resume: {
        type: String,
        required: false
    },
    selfDescription: {
        type: String,
    },
    matchScore: {
        type: Number,
        min: 0,
        max: 100
    },
    technicalQuestions: [technicalQuestionSchema],
    behavioralQuestions: [behavioralQuestionSchema],
    skillGaps: [skillGapSchema],
    preparationPlans: [preparationPlanSchema],

    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'users'
    }

}, {
    timestamps: true
})

const interviewReportModel = mongoose.model('InterviewReport', interviewReportSchema)

export default interviewReportModel;