import { generateInterviewReport,generateResumeHtml } from "../services/ai.service.js";
import interviewReportModel from "../models/interviewReport.model.js";
import MockInterview from "../models/mockInterview.model.js";
import userModel from "../models/user.model.js";
import { createMockQuestions, evaluateMockAnswers } from "../services/mockInterview.service.js";
import mongoose from "mongoose";

/**
 * @description Controller to generate interview report based on user's self description, resume pdf and job description
 */

const generateInterviewReportController = async (req, res) => {
  try {
    const { selfDescription = "", jobDescription = "" } = req.body;
    let resume = { text: "" };
    if (req.file) {
      if (req.file.mimetype !== "application/pdf") return res.status(400).json({ message: "Please upload a PDF resume." });
      const { getDocumentProxy, extractText } = await import("unpdf");
      const pdf = await getDocumentProxy(Uint8Array.from(req.file.buffer));
      resume = await extractText(pdf, { mergePages: true });
    }
    if (!String(resume.text || "").trim() && !String(selfDescription).trim()) return res.status(400).json({ message: "Upload a PDF resume or enter a self-description." });
    if (!String(jobDescription).trim()) return res.status(400).json({ message: "Job description is required." });

    const interviewReportByAi = await generateInterviewReport({
      resume: resume.text,
      selfDescription,
      jobDescription,
    });

    const interviewReport = await interviewReportModel.create({
      user: req.user.id,
      resume: resume.text,
      selfDescription,
      jobDescription,

      ...interviewReportByAi,
      //   matchScore: interviewReportByAi.matchScore,
      //   technicalQuestion: interviewReportByAi.technicalQuestion,
      //   behavioralQuestion: interviewReportByAi.behavioralQuestion,
      //   skillGaps: interviewReportByAi.skillGaps,
      //   preparationPlan: interviewReportByAi.preparationPlan,
    });

    return res.status(201).json({
      success: true,
      message: "Interview report generated successfully.",
      interviewReport,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate interview report.",
      error: error.message,
    });
  }
};

/**
 * @description Controller to get interview report by interviewId
 */

const getInterviewReportByIdController = async (req, res) => {
  const { interviewId } = req.params;
  if (!mongoose.isValidObjectId(interviewId)) {
    return res.status(400).json({ success: false, message: "Invalid interview report ID." });
  }

  const interviewReport = await interviewReportModel.findOne({ _id: interviewId, user: req.user.id });
   
  if (!interviewReport) {
    return res.status(404).json({
      success: false,
      message: "Interview report not found.",
    });
  }
  return res.status(200).json({
    success: true,
     message: "Interview reports fetched successfully",
    interviewReport,
  });
};

/**
 * @description Controller to get all interview reports of the logged-in user
 */

const getAllInterviewReportsController = async (req, res) => {
  const interviewReports = await interviewReportModel
    .find({ user: req.user.id })
    .sort({ createdAt: -1 })
    .select(
      "-resume -selfDescription -jobDescription -__v -technicalQuestions -behavioralQuestions -skillGaps -preparationPlans",
    );

    res.status(200).json({  success: true,
message:"Interview reports fetched successfully",interviewReports})
};


/** 
 * @description Controller to generate resume pdf based on user's self description and job description
 */


const generateResumePdfController = async (req, res) => {
  try {
    const { interviewReportId } = req.params;
    if (!mongoose.isValidObjectId(interviewReportId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview report ID.",
      });
    }

    const interviewReport =
      await interviewReportModel.findOne({ _id: interviewReportId, user: req.user.id });

    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "Interview Report not found.",
      });
    }

    const {
      resume,
      selfDescription,
      jobDescription,
    } = interviewReport;

    const html = await generateResumeHtml({
      resume,
      selfDescription,
      jobDescription,
    });

    return res.status(200).json({
      success: true,
      message: "Resume HTML generated successfully.",
      html,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: "Failed to generate resume PDF.",
      error: err.message,
    });
  }
};

const createMockInterviewController = async (req, res) => {
  const { jobRole, difficulty = "medium", jobDescription = "" } = req.body || {};
  const allowedDifficulties = ["easy", "medium", "hard"];

  if (typeof jobRole !== "string" || !jobRole.trim()) {
    return res.status(400).json({ success: false, message: "Job role is required." });
  }
  if (!allowedDifficulties.includes(difficulty)) {
    return res.status(400).json({ success: false, message: "Difficulty must be easy, medium, or hard." });
  }
  if (typeof jobDescription !== "string") {
    return res.status(400).json({ success: false, message: "Job description must be a string." });
  }

  try {
    const user = await userModel.findById(req.user.id).select("+profile.resumeText");
    const resumeText = user?.profile?.resumeText;
    if (!resumeText) {
      return res.status(400).json({
        success: false,
        message: "Add a readable PDF resume to your profile before starting a mock interview.",
      });
    }

    let questions;
    try {
      questions = await createMockQuestions({
        resumeText,
        jobDescription,
        jobRole: jobRole.trim(),
        difficulty,
      });
    } catch (error) {
      console.error("Mock question generation failed:", error?.name, error?.message);
      return res.status(502).json({
        success: false,
        message: "AI could not generate the required 50 questions. Check the Gemini API key and quota in your backend deployment, then retry.",
      });
    }

    const mockInterview = await MockInterview.create({
      user: req.user.id,
      jobRole: jobRole.trim(),
      difficulty,
      jobDescription,
      questions,
    });

    return res.status(201).json({ success: true, mockInterview });
  } catch (error) {
    console.error("Mock interview creation failed:", error);
    return res.status(500).json({ success: false, message: "Failed to generate mock interview." });
  }
};

const submitMockInterviewController = async (req, res) => {
  const { mockId } = req.params;
  const { answers } = req.body || {};

  if (!mongoose.isValidObjectId(mockId)) {
    return res.status(400).json({ success: false, message: "Invalid mock interview ID." });
  }
  if (!Array.isArray(answers)) {
    return res.status(400).json({ success: false, message: "Answers must be an array." });
  }

  try {
    const mockInterview = await MockInterview.findOne({ _id: mockId, user: req.user.id });
    if (!mockInterview) {
      return res.status(404).json({ success: false, message: "Mock interview not found." });
    }
    if (mockInterview.status === "completed") {
      return res.status(409).json({ success: false, message: "This mock interview has already been submitted." });
    }

    const questionIds = new Set(mockInterview.questions.map(question => question.questionId));
    const answerByQuestionId = new Map();
    for (const item of answers) {
      if (!item || typeof item.questionId !== "string" || typeof item.answer !== "string") {
        return res.status(400).json({ success: false, message: "Each answer must include a questionId and answer string." });
      }
      if (!questionIds.has(item.questionId) || answerByQuestionId.has(item.questionId)) {
        return res.status(400).json({ success: false, message: "Answers contain an unknown or duplicate question ID." });
      }
      answerByQuestionId.set(item.questionId, item.answer);
    }

    const submittedAnswers = mockInterview.questions.map(question => ({
      questionId: question.questionId,
      answer: answerByQuestionId.get(question.questionId) || "",
    }));
    const evaluation = await evaluateMockAnswers({
      jobRole: mockInterview.jobRole,
      difficulty: mockInterview.difficulty,
      questions: mockInterview.questions,
      answers: submittedAnswers,
    });
    const evaluationByQuestionId = new Map(
      evaluation.evaluations.map(item => [String(item.questionId), item])
    );

    if (mockInterview.questions.some(question => !evaluationByQuestionId.has(question.questionId))) {
      console.error("Mock interview evaluation omitted one or more questions.");
      return res.status(502).json({ success: false, message: "The interview evaluation was incomplete. Please try again." });
    }

    mockInterview.answers = mockInterview.questions.map(question => {
      const item = evaluationByQuestionId.get(question.questionId);
      return {
        questionId: question.questionId,
        category: question.category,
        questionType: question.questionType,
        question: question.question,
        answer: answerByQuestionId.get(question.questionId) || "",
        score: Number.isFinite(Number(item.score))
          ? Math.max(0, Math.min(100, Number(item.score)))
          : 0,
        feedback: String(item.feedback || ""),
        idealAnswer: String(item.idealAnswer || ""),
      };
    });
    mockInterview.totalScore = Math.round(
      mockInterview.answers.reduce((sum, answer) => sum + answer.score, 0) / mockInterview.answers.length,
    );
    mockInterview.strengths = Array.isArray(evaluation.strengths) ? evaluation.strengths.map(String) : [];
    mockInterview.weaknesses = Array.isArray(evaluation.weaknesses) ? evaluation.weaknesses.map(String) : [];
    mockInterview.improvementRoadmap = Array.isArray(evaluation.improvementRoadmap)
      ? evaluation.improvementRoadmap.map((day, index) => ({
          day: Number(day.day) || index + 1,
          focus: String(day.focus || ""),
          tasks: Array.isArray(day.tasks) ? day.tasks.map(String) : [],
        }))
      : [];
    mockInterview.status = "completed";
    await mockInterview.save();

    return res.status(200).json({ success: true, mockInterview });
  } catch (error) {
    console.error("Mock interview submission failed:", error);
    return res.status(500).json({ success: false, message: "Failed to evaluate mock interview." });
  }
};

const getMockInterviewController = async (req, res) => {
  const { mockId } = req.params;
  if (!mongoose.isValidObjectId(mockId)) {
    return res.status(400).json({ success: false, message: "Invalid mock interview ID." });
  }

  const mockInterview = await MockInterview.findOne({ _id: mockId, user: req.user.id });
  if (!mockInterview) {
    return res.status(404).json({ success: false, message: "Mock interview not found." });
  }
  return res.status(200).json({ success: true, mockInterview });
};

const getMockInterviewsController = async (req, res) => {
  const mockInterviews = await MockInterview.find({ user: req.user.id })
    .sort({ createdAt: -1 })
    .select("-resumeText -jobDescription -answers.idealAnswer");

  return res.status(200).json({ success: true, mockInterviews });
};

export default {
  generateInterviewReportController,
  getInterviewReportByIdController,
  getAllInterviewReportsController,
  generateResumePdfController,
  createMockInterviewController,
  submitMockInterviewController,
  getMockInterviewController,
  getMockInterviewsController
};