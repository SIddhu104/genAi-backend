import {
  generateInterviewReport,
  generateResumeDraft,
  generateResumeHtml,
  resumeDraftSchema,
} from "../services/ai.service.js";
import interviewReportModel from "../models/interviewReport.model.js";
import MockInterview from "../models/mockInterview.model.js";
import ResumeTemplate from "../models/resumeTemplate.model.js";
import userModel from "../models/user.model.js";
import { createMockQuestions, evaluateMockAnswers } from "../services/mockInterview.service.js";
import { runWithCredits } from "../services/credits.service.js";
import { createResumePdf } from "../services/resumePdf.service.js";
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

    const { result: interviewReport, creditsUsed, balanceAfterSpend } = await runWithCredits({
      userId: req.user.id,
      key: "interview_report",
    }, async () => {
      const interviewReportByAi = await generateInterviewReport({
        resume: resume.text,
        selfDescription,
        jobDescription,
      });
      return interviewReportModel.create({
        user: req.user.id,
        resume: resume.text,
        selfDescription,
        jobDescription,
        ...interviewReportByAi,
      });
    });

    return res.status(201).json({
      success: true,
      message: "Interview report generated successfully.",
      interviewReport,
      creditsUsed,
      creditsRemaining: balanceAfterSpend,
    });
  } catch (error) {
    console.error(error);
    if (error.code === "INSUFFICIENT_CREDITS") {
      return res.status(402).json({ success: false, code: error.code, message: error.message });
    }
    if (error.code === "FEATURE_DISABLED") {
      return res.status(403).json({ success: false, message: error.message });
    }
    return res.status(500).json({
      success: false,
      message: "Failed to generate interview report.",
    });
  }
};

const deleteInterviewReportController = async (req, res) => {
  const { interviewId } = req.params;
  if (!mongoose.isValidObjectId(interviewId)) {
    return res.status(400).json({ success: false, message: "Invalid interview report ID." });
  }

  const interviewReport = await interviewReportModel.findOneAndDelete({
    _id: interviewId,
    user: req.user.id,
  });
  if (!interviewReport) {
    return res.status(404).json({ success: false, message: "Interview report not found." });
  }

  return res.status(200).json({ success: true, message: "Interview report deleted successfully." });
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

    const { result: html, creditsUsed, balanceAfterSpend } = await runWithCredits({
      userId: req.user.id,
      key: "resume_creation",
    }, () => generateResumeHtml({ resume, selfDescription, jobDescription }));

    return res.status(200).json({
      success: true,
      message: "Resume HTML generated successfully.",
      html,
      creditsUsed,
      creditsRemaining: balanceAfterSpend,
    });
  } catch (err) {
    console.error(err);
    if (err.code === "INSUFFICIENT_CREDITS") {
      return res.status(402).json({ success: false, code: err.code, message: err.message });
    }
    if (err.code === "FEATURE_DISABLED") {
      return res.status(403).json({ success: false, message: err.message });
    }
    return res.status(500).json({
      success: false,
      message: "Failed to generate resume PDF.",
    });
  }
};

const generateResumeBuilderController = async (req, res) => {
  try {
    const jobTitle = String(req.body?.jobTitle || "").trim();
    const jobDescription = String(req.body?.jobDescription || "").trim();
    const templateId = String(req.body?.templateId || "");
    if (jobTitle.length > 120 || jobDescription.length > 5000) {
      return res.status(400).json({ success: false, message: "The target role must be under 120 characters and the job description under 5,000 characters." });
    }
    let template;
    if (templateId) {
      if (!mongoose.isValidObjectId(templateId)) {
        return res.status(400).json({ success: false, message: "The selected resume template is invalid." });
      }
      template = await ResumeTemplate.findById(templateId).select("name layout");
      if (!template) {
        return res.status(404).json({ success: false, message: "The selected resume template is no longer available." });
      }
    } else {
      template = await ResumeTemplate.findOne().sort({ createdAt: -1 }).select("name layout");
    }
    template ||= { _id: "", name: "Modern", layout: "modern" };

    let resumeText = "";
    if (req.file) {
      if (req.file.mimetype !== "application/pdf") {
        return res.status(400).json({ success: false, message: "Please upload a PDF resume." });
      }
      try {
        const { getDocumentProxy, extractText } = await import("unpdf");
        const pdf = await getDocumentProxy(Uint8Array.from(req.file.buffer));
        const extracted = await extractText(pdf, { mergePages: true });
        resumeText = String(extracted.text || "").trim();
      } catch {
        return res.status(400).json({ success: false, message: "Could not read the uploaded PDF. Please use a text-based PDF resume." });
      }
    } else {
      const user = await userModel.findById(req.user.id).select("+profile.resumeText");
      resumeText = String(user?.profile?.resumeText || "").trim();
    }
    if (!resumeText) {
      return res.status(400).json({ success: false, message: "Upload a PDF resume or save one in your profile before generating a draft." });
    }

    const { result: resume, creditsUsed, balanceAfterSpend } = await runWithCredits({
      userId: req.user.id,
      key: "resume_creation",
      description: "AI resume builder",
    }, () => generateResumeDraft({
      resumeText,
      jobTitle,
      jobDescription,
    }));

    return res.status(200).json({
      success: true,
      message: "Resume draft generated. Review and edit it before exporting.",
      resume,
      template: { _id: String(template._id || ""), name: template.name, layout: template.layout },
      creditsUsed,
      creditsRemaining: balanceAfterSpend,
    });
  } catch (error) {
    console.error("Resume builder generation failed:", error);
    if (error.code === "INSUFFICIENT_CREDITS") {
      return res.status(402).json({ success: false, code: error.code, message: error.message });
    }
    if (error.code === "FEATURE_DISABLED") {
      return res.status(403).json({ success: false, message: error.message });
    }
    if (error.code === "AI_RESUME_INVALID_RESPONSE") {
      return res.status(502).json({
        success: false,
        code: error.code,
        message: "The AI returned incomplete resume content. Please retry with a text-based PDF resume.",
      });
    }
    const providerStatus = Number(error.status || error.response?.status);
    if (providerStatus === 429) {
      return res.status(503).json({ success: false, message: "The AI service is busy. Please wait a moment and retry." });
    }
    if (providerStatus === 401 || providerStatus === 403) {
      return res.status(503).json({ success: false, message: "The AI service is not configured correctly. Please contact support." });
    }
    return res.status(502).json({ success: false, message: "Could not generate a resume draft. Please try again." });
  }
};

const downloadResumeBuilderPdfController = async (req, res) => {
  const templateId = String(req.body?.templateId || "");
  const parsedResume = resumeDraftSchema.safeParse(req.body?.resume);
  if (!parsedResume.success) {
    return res.status(400).json({ success: false, message: "The edited resume contains invalid or oversized fields." });
  }
  let template;
  if (templateId) {
    if (!mongoose.isValidObjectId(templateId)) {
      return res.status(400).json({ success: false, message: "The selected resume template is invalid." });
    }
    template = await ResumeTemplate.findById(templateId).select("layout");
    if (!template) {
      return res.status(404).json({ success: false, message: "The selected resume template is no longer available." });
    }
  } else {
    template = await ResumeTemplate.findOne().sort({ createdAt: -1 }).select("layout");
  }
  const layout = template?.layout || "modern";

  try {
    const pdf = await createResumePdf(parsedResume.data, layout);
    const fileName = (parsedResume.data.fullName || "resume")
      .trim()
      .replace(/[^\w.-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "resume";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}.pdf"`);
    return res.status(200).send(pdf);
  } catch (error) {
    console.error("Resume PDF export failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not create the resume PDF. Please try again." });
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

    const { result: mockInterview, creditsUsed, balanceAfterSpend } = await runWithCredits({
      userId: req.user.id,
      key: "mock_interview",
    }, async () => {
      let questions;
      try {
        questions = await createMockQuestions({
          resumeText,
          jobDescription,
          jobRole: jobRole.trim(),
          difficulty,
        });
      } catch (error) {
        error.code = "AI_GENERATION_FAILED";
        throw error;
      }
      return MockInterview.create({
        user: req.user.id,
        jobRole: jobRole.trim(),
        difficulty,
        jobDescription,
        questions,
      });
    });

    return res.status(201).json({ success: true, mockInterview, creditsUsed, creditsRemaining: balanceAfterSpend });
  } catch (error) {
    console.error("Mock interview creation failed:", error);
    if (error.code === "INSUFFICIENT_CREDITS") {
      return res.status(402).json({ success: false, code: error.code, message: error.message });
    }
    if (error.code === "FEATURE_DISABLED") {
      return res.status(403).json({ success: false, message: error.message });
    }
    if (error.code === "AI_GENERATION_FAILED") {
      return res.status(502).json({ success: false, message: "AI could not generate the required 60 questions. Please retry." });
    }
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
      const error = new Error("The interview evaluation was incomplete.");
      error.code = "AI_EVALUATION_INCOMPLETE";
      throw error;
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

    return res.status(200).json({
      success: true,
      mockInterview,
    });
  } catch (error) {
    console.error("Mock interview submission failed:", error);
    if (error.code === "AI_EVALUATION_INCOMPLETE") {
      return res.status(502).json({ success: false, message: "The interview evaluation was incomplete. Please retry." });
    }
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

const deleteMockInterviewController = async (req, res) => {
  const { mockId } = req.params;
  if (!mongoose.isValidObjectId(mockId)) {
    return res.status(400).json({ success: false, message: "Invalid mock interview ID." });
  }

  const mockInterview = await MockInterview.findOneAndDelete({
    _id: mockId,
    user: req.user.id,
  });
  if (!mockInterview) {
    return res.status(404).json({ success: false, message: "Mock interview not found." });
  }

  return res.status(200).json({ success: true, message: "Mock interview deleted successfully." });
};

export default {
  generateInterviewReportController,
  getInterviewReportByIdController,
  getAllInterviewReportsController,
  deleteInterviewReportController,
  generateResumePdfController,
  generateResumeBuilderController,
  downloadResumeBuilderPdfController,
  createMockInterviewController,
  submitMockInterviewController,
  getMockInterviewController,
  getMockInterviewsController,
  deleteMockInterviewController
};