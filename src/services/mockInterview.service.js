import { ai } from "./ai.service.js";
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

Tailor all three sections to the candidate's resume and target role. Use the job description only when provided. Do not invent resume facts; refer only to skills, projects, and experience present in the resume.

Return JSON only, in this exact shape:
{"questions":[{"questionId":"q1","category":"technical","questionType":"conceptual","question":"...","topic":"..."}]}

Return exactly 60 questions in these groups:
- 20 technical/theory questions with questionType "conceptual". Cover role-relevant concepts, principles, and trade-offs; do not make these coding tasks.
- 20 behavioral questions with questionType "conceptual". Ground these in the resume, asking about specific projects, decisions, challenges, ownership, or collaboration without assuming facts not stated.
- Determine whether the resume shows an IT/software/computing background. If it does, return 20 coding questions with category and questionType "coding"; make each a clear, resume-relevant coding problem with an implementation task. Otherwise, return 20 practical questions with category and questionType "practical"; make each a realistic hands-on task for the target role with a concrete deliverable.

Use only the categories "technical", "behavioral", "practical", and "coding"; use only question types "coding", "conceptual", and "practical". Technical and behavioral questions must use "conceptual". Every question in the final group must use one matching category and questionType: both "coding" for an IT background, or both "practical" otherwise. Do not mix coding and practical questions in the final group. Give every question a unique questionId, and keep every question and topic non-empty. Do not include answers or hints.

Candidate resume:
${resumeText.slice(0, 12000)}

Job description:
${jobDescription || "Not provided"}`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: { responseMimeType: "application/json", maxOutputTokens: 16000 },
  });
  const parsed = parseJson(response.text);
  if (!Array.isArray(parsed.questions)) {
    throw new Error("AI returned an invalid question list.");
  }

  const byCategory = {
    technical: parsed.questions.filter((question) => question.category === "technical").slice(0, 20),
    behavioral: parsed.questions.filter((question) => question.category === "behavioral").slice(0, 20),
    practical: parsed.questions.filter((question) => question.category === "practical").slice(0, 20),
    coding: parsed.questions.filter((question) => question.category === "coding").slice(0, 20),
  };
  if (
    byCategory.technical.length !== 20 ||
    byCategory.behavioral.length !== 20 ||
    !(
      (byCategory.practical.length === 20 && byCategory.coding.length === 0) ||
      (byCategory.coding.length === 20 && byCategory.practical.length === 0)
    )
  ) {
    throw new Error("AI did not return 20 technical, 20 behavioral, and exactly 20 practical or coding questions.");
  }

  const questions = [...byCategory.technical, ...byCategory.behavioral, ...byCategory.practical, ...byCategory.coding];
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
      questionType: question.category === "coding"
        ? "coding"
        : question.category === "practical"
          ? "practical"
          : "conceptual",
      question: text,
      topic,
    };
  });

  return normalized;
};

export const evaluateMockAnswers = async ({ questions, answers, jobRole, difficulty }) => {
  const prompt = `Evaluate this completed ${difficulty}-difficulty mock interview for "${jobRole}".

Score each answer from 0 to 100. Return JSON only:
{"evaluations":[{"questionId":"q1","score":0,"feedback":"...","idealAnswer":"..."}],"totalScore":0,"strengths":["..."],"weaknesses":["..."],"improvementRoadmap":[{"day":1,"focus":"...","tasks":["..."]}]}

Return exactly one evaluation for every question, using its questionId. Each evaluation must include concise, useful feedback and an ideal answer. The ideal answer is shown only after the interview has been submitted. For coding questions, provide a correct approach and readable example code or pseudocode where appropriate. Do not omit unanswered questions; give those a score of 0 with a model answer. Keep scores as numbers from 0 to 100 and totalScore as the average score from 0 to 100. Return arrays for strengths and weaknesses and a 14-day improvementRoadmap whose items each have a numeric day, a short focus, and a tasks array.
For practical questions, evaluate whether the candidate gives a workable, step-by-step solution with appropriate implementation, testing, and trade-offs; the ideal answer should outline a concrete solution. For coding questions, evaluate correctness, edge cases, efficiency, and clarity, and provide readable example code or pseudocode in the ideal answer.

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
    config: { responseMimeType: "application/json", maxOutputTokens: 24000 },
  });
  const parsed = parseJson(response.text);
  if (!Array.isArray(parsed.evaluations) || parsed.evaluations.length !== questions.length) {
    throw new Error("AI returned an incomplete interview evaluation.");
  }
  return parsed;
};
