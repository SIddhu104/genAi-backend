import { GoogleGenAI } from "@google/genai";
const ai = new GoogleGenAI({apiKey:process.env.Google_Gen_API_Key || process.env.GOOGLE_GEN_API_KEY || process.env.GEMINI_API_KEY});
const parseJSON = (text) => { const cleaned=String(text||"").replace(/^```(?:json)?/i,"").replace(/```$/,"").trim(); return JSON.parse(cleaned); };
export async function createMockQuestions({resumeText,jobDescription,jobRole,difficulty}) {
 const prompt=`You are a rigorous, fair interviewer. Create a tailored interview test based on the candidate resume, role, and job description. Difficulty=${difficulty}. Return JSON only with {"questions":[...]} exactly 40 questions: exactly 20 technical and exactly 20 aptitude. Each item must have questionId (unique e.g. T01/A01), category ("technical" or "aptitude"), question (clear standalone prompt), topic. Make questions distinct, grounded in resume/job role, calibrated to requested difficulty, no trivia unrelated to the role. Aptitude must include logical reasoning, quantitative reasoning, verbal/analytical reasoning; use original questions and include enough details to answer. Do not include answer keys/model answers in this response.
RESUME: ${resumeText||"Not provided"}
JOB ROLE: ${jobRole}
JOB DESCRIPTION: ${jobDescription||"Not provided"}`;
 const r=await ai.models.generateContent({model:process.env.GEMINI_MODEL||"gemini-2.5-flash",contents:prompt,config:{responseMimeType:"application/json"}});
 const parsed=parseJSON(r.text); const qs=Array.isArray(parsed.questions)?parsed.questions:[];
 const technical=qs.filter(q=>q.category==="technical"), aptitude=qs.filter(q=>q.category==="aptitude");
 if(technical.length<20||aptitude.length<20) throw new Error("AI returned fewer than 20 questions in one category. Please regenerate.");
 return [...technical.slice(0,20),...aptitude.slice(0,20)].map(q=>({questionId:String(q.questionId),category:q.category,question:String(q.question),topic:String(q.topic||"General")}));
}
export async function evaluateMockAnswers({jobRole,difficulty,questions,answers}) {
 const prompt=`You are a structured interview evaluator. Evaluate answers fairly against each prompt, considering correctness, clarity, reasoning, relevance, and completeness. Difficulty=${difficulty}; role=${jobRole}. Return JSON only: {"evaluations":[{"questionId":"...","score":0,"feedback":"specific concise feedback","idealAnswer":"accurate outline of a strong answer"}],"totalScore":0,"strengths":["..."],"weaknesses":["..."],"improvementRoadmap":[{"day":1,"focus":"...","tasks":["..."]}]}. Score each from 0 to 100 and totalScore is the arithmetic mean rounded to integer. Roadmap exactly 14 days, practical and prioritized from weaknesses, day tasks 2-4. Do not claim a spoken response was accurately transcribed if it is empty. Data: ${JSON.stringify(questions.map(q=>({...q,answer:answers.find(a=>a.questionId===q.questionId)?.answer||""})))}`;
 const r=await ai.models.generateContent({model:process.env.GEMINI_MODEL||"gemini-2.5-flash",contents:prompt,config:{responseMimeType:"application/json"}});
 const parsed=parseJSON(r.text); if(!Array.isArray(parsed.evaluations)) throw new Error("AI evaluation format was invalid.");
 const evals=parsed.evaluations;
 const average=evals.length?Math.round(evals.reduce((sum,e)=>sum+Math.max(0,Math.min(100,Number(e.score)||0)),0)/evals.length):0;
 return {...parsed,totalScore:Math.max(0,Math.min(100,Number(parsed.totalScore)||average)),evaluations:evals};
}
