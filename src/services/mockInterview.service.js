import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-2.5-flash";

const parseJson = (text) => {
  const cleaned = String(text || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  return JSON.parse(cleaned);
};

export const createMockQuestions = async ({ resumeText, jobRole, difficulty, jobDescription }) => {
  const prompt = `Create a realistic mock interview for the target role "${jobRole}" at ${difficulty} difficulty.

Use the candidate resume as context for the technical and personal questions. Do not invent resume facts. Use the job description only when provided.

Return JSON only, in this exact shape:
{"questions":[{"questionId":"q1","category":"technical","questionType":"coding","question":"...","topic":"..."}]}

Return exactly 50 questions in these groups:
- 20 technical questions, at least 10 of which have questionType "coding". A coding question must ask the candidate to implement or reason through code/pseudocode and include a clear task.
- 20 aptitude questions, with questionType "conceptual".
- 10 personal/behavioral questions, with questionType "conceptual". Ground these in the resume where possible, and ask about the candidate's own experience, projects, decisions, or collaboration.

Use only the categories "technical", "aptitude", and "personal"; use only question types "coding" and "conceptual". Give every question a unique questionId, and keep every question and topic non-empty. Do not include answers or hints.

Candidate resume:
${resumeText.slice(0, 12000)}

Job description:
${jobDescription || "Not provided"}`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: { responseMimeType: "application/json" },
  });
  const parsed = parseJson(response.text);
  if (!Array.isArray(parsed.questions)) {
    throw new Error("AI returned an invalid question list.");
  }

  const byCategory = {
    technical: parsed.questions.filter((question) => question.category === "technical").slice(0, 20),
    aptitude: parsed.questions.filter((question) => question.category === "aptitude").slice(0, 20),
    personal: parsed.questions.filter((question) => question.category === "personal").slice(0, 10),
  };
  if (
    byCategory.technical.length !== 20 ||
    byCategory.aptitude.length !== 20 ||
    byCategory.personal.length !== 10
  ) {
    throw new Error("AI did not return 20 technical, 20 aptitude, and 10 personal questions.");
  }

  const questions = [...byCategory.technical, ...byCategory.aptitude, ...byCategory.personal];
  const questionIds = new Set();
  const normalized = questions.map((question) => {
    const questionId = String(question.questionId || "").trim();
    const text = String(question.question || "").trim();
    const topic = String(question.topic || "").trim();
    if (!questionId || !text || !topic || questionIds.has(questionId)) {
      throw new Error("AI returned an incomplete or duplicate question.");
    }
    questionIds.add(questionId);
    return {
      questionId,
      category: question.category,
      questionType: question.category === "technical" && question.questionType === "coding"
        ? "coding"
        : "conceptual",
      question: text,
      topic,
    };
  });

  const codingQuestions = normalized.filter(
    (question) => question.category === "technical" && question.questionType === "coding",
  );
  if (codingQuestions.length < 10) {
    throw new Error("AI returned fewer than 10 technical coding questions.");
  }
  return normalized;
};

export const evaluateMockAnswers = async ({ questions, answers, jobRole, difficulty }) => {
  const prompt = `Evaluate this completed ${difficulty}-difficulty mock interview for "${jobRole}".

Score each answer from 0 to 100. Return JSON only:
{"evaluations":[{"questionId":"q1","score":0,"feedback":"...","idealAnswer":"..."}],"totalScore":0,"strengths":["..."],"weaknesses":["..."],"improvementRoadmap":[{"day":1,"focus":"...","tasks":["..."]}]}

Return exactly one evaluation for every question, using its questionId. Each evaluation must include concise, useful feedback and an ideal answer. The ideal answer is shown only after the interview has been submitted. For coding questions, provide a correct approach and readable example code or pseudocode where appropriate. Do not omit unanswered questions; give those a score of 0 with a model answer. Keep scores as numbers from 0 to 100 and totalScore as the average score from 0 to 100. Return arrays for strengths and weaknesses and a 14-day improvementRoadmap whose items each have a numeric day, a short focus, and a tasks array.

Interview questions and candidate answers:
${JSON.stringify(questions.map((question) => ({
    questionId: question.questionId,
    category: question.category,
    questionType: question.questionType,
    question: question.question,
    answer: answers.find((item) => item.questionId === question.questionId)?.answer || "",
  })))}`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: { responseMimeType: "application/json" },
  });
  const parsed = parseJson(response.text);
  if (!Array.isArray(parsed.evaluations) || parsed.evaluations.length !== questions.length) {
    throw new Error("AI returned an incomplete interview evaluation.");
  }
  return parsed;
};
