import { generateInterviewReport,generateResumePdf } from "../services/ai.service.js";
import interviewReportModel from "../models/interviewReport.model.js";

/**
 * @description Controller to generate interview report based on user's self description, resume pdf and job description
 */

const generateInterviewReportController = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "Resume PDF is required.",
      });
    }

    const { getDocumentProxy, extractText } = await import("unpdf");
    const pdf = await getDocumentProxy(Uint8Array.from(req.file.buffer));
    const resume = await extractText(pdf, { mergePages: true });

    const { selfDescription, jobDescription } = req.body;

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

 const interviewReport = await interviewReportModel.findById(interviewId);
   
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
      await interviewReportModel.findById(interviewReportId);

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

    const pdfBuffer = await generateResumePdf({
      resume,
      selfDescription,
      jobDescription,
    });

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="resume_${interviewReportId}.pdf"`,
      "Content-Length": pdfBuffer.length,
    });

    return res.send(pdfBuffer);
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