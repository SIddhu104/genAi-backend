import { generateInterviewReport,generateResumeHtml } from "../services/ai.service.js";
import interviewReportModel from "../models/interviewReport.model.js";
import MockInterview from "../models/mockInterview.model.js";
import { createMockQuestions, evaluateMockAnswers } from "../services/mockInterview.service.js";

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
  // const interviewReport = await interviewReportModel.findOne({
  //   id: interviewId,
  //   user: req.user.id,
  // });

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
      "-resume -selfDescription -jobDescription -__v -technicalQuestions -behavioralQuestions -skillGaps -preparationPlan",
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


export default {
  generateInterviewReportController,
  getInterviewReportByIdController,
  getAllInterviewReportsController,
  generateResumePdfController
};