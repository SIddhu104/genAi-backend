import dotenv from "dotenv";
dotenv.config();

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import puppeteer from "puppeteer";

const ai = new GoogleGenAI({
  apiKey: process.env.Google_Gen_API_Key,
});

export const interviewReportJsonSchema = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description:
        "A short, meaningful title (3-8 words) summarizing the interview report based on the job role. Example: 'Frontend React Developer Interview', 'Java Backend Developer Report', 'MERN Stack Interview Preparation'.",
    },

    matchScore: {
      type: "integer",
      minimum: 0,
      maximum: 100,
      description:
        "Overall match score between the candidate and the job description.",
    },

    technicalQuestion: {
      type: "array",
      description: "Exactly 5 technical interview questions.",
      items: {
        type: "object",
        properties: {
          question: {
            type: "string",
          },
          intention: {
            type: "string",
          },
          answer: {
            type: "string",
          },
        },
        required: ["question", "intention", "answer"],
      },
    },

    behavioralQuestion: {
      type: "array",
      description: "Exactly 3 behavioral interview questions.",
      items: {
        type: "object",
        properties: {
          question: {
            type: "string",
          },
          intention: {
            type: "string",
          },
          answer: {
            type: "string",
          },
        },
        required: ["question", "intention", "answer"],
      },
    },

    skillGaps: {
      type: "array",
      description: "Exactly 5 skill gaps.",
      items: {
        type: "object",
        properties: {
          skill: {
            type: "string",
          },
          severity: {
            type: "string",
            enum: ["low", "medium", "high"],
          },
        },
        required: ["skill", "severity"],
      },
    },

    preparationPlan: {
      type: "array",
      description: "7-day preparation plan.",
      items: {
        type: "object",
        properties: {
          day: {
            type: "integer",
          },
          focus: {
            type: "string",
          },
          tasks: {
            type: "array",
            items: {
              type: "string",
            },
          },
        },
        required: ["day", "focus", "tasks"],
      },
    },
  },

  required: [
    "title",
    "matchScore",
    "technicalQuestion",
    "behavioralQuestion",
    "skillGaps",
    "preparationPlan",
  ],
};

const interviewReportSchema = z.fromJSONSchema(interviewReportJsonSchema);

export const generateInterviewReport = async ({
  resume,
  selfDescription,
  jobDescription,
}) => {
  try {
    const prompt = `
You are an experienced technical interviewer.

Analyze the candidate using the following information.

Resume:
${resume}

Self Description:
${selfDescription}

Job Description:
${jobDescription}

Generate ONLY valid JSON matching the provided schema.

Requirements:
- title: Generate a short, meaningful title (3-8 words) based on the job role and interview report.
- matchScore: Integer between 0 and 100.
- technicalQuestion: Exactly  10 objects.
- behavioralQuestion: Exactly  10 objects.
- skillGaps: Exactly 5 objects.
- preparationPlan: Exactly 15 objects.
- Do NOT include markdown.
- Do NOT include explanation.
- Return ONLY valid JSON.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: interviewReportJsonSchema,
      },
    });

    const json = JSON.parse(response.text);

    // console.log("========== PARSED JSON ==========");
    // console.dir(json, { depth: null });

    const validated = interviewReportSchema.parse(json);

    console.log("========== VALIDATED ==========");
    console.dir(validated, { depth: null });

    return validated;
  } catch (err) {
    console.error("Gemini Error:");
    console.error(err);

    throw err;
  }
};

const resumePdfJsonSchema = {
  type: "object",
  properties: {
    html: {
      type: "string",
      description:
        "A complete ATS-friendly HTML resume that can be directly rendered by Puppeteer into a professional PDF.",
    },
  },
  required: ["html"],
};

const resumePdfSchema = z.fromJSONSchema(resumePdfJsonSchema);


const generatePdfFromHtml = async (html) => {
  const browser = await puppeteer.launch({
    headless: true,
  });

  try {
    const page = await browser.newPage();

    await page.setContent(html, {
      waitUntil: "networkidle0",
    });

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: {
        top: "30px",
        right: "30px",
        bottom: "30px",
        left: "30px",
      },
    });

    return pdfBuffer;

  } finally {
    await browser.close();
  }
};


export const generateResumePdf = async ({
  resume,
  selfDescription,
  jobDescription,
}) => {
  try {
    const prompt = `
  Generate resume for a candidate with the following details:
  Resume: ${resume}
  Self Description: ${selfDescription}
  Job Description: ${jobDescription}

- the response should be a JSON object with a single field "html" which contains the HTML content of the resume which can be converted to PDF using any library like puppeteer.
- The resume should be tailored for the given job description and should highlight the candidate's strengths and relevant experience. The HTML content should be well-formatted and structured, making it easy to read and visually appealing.
- The content of resume should be not sound like it's generated by AI and should be as close as possible to a real human-written resume.
- you can highlight the content using some colors or different font styles but the overall design should be simple and professional.
- The content should be ATS friendly, i.e. it should be easily parsable by ATS systems without losing important information.
- The resume should not be so lengthy, it should ideally be 1-2 pages long when converted to PDF. Focus on quality rather than quantity and make sure to include all the relevant information that can increase the candidate's chances of getting an interview call for the given job description.
- Generate different style each time, so that the user can choose from multiple options. 
`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: resumePdfJsonSchema,
      },
    });

    const json = JSON.parse(response.text);

    const validated = resumePdfSchema.parse(json);

    const pdfBuffer = await generatePdfFromHtml(validated.html);

    return pdfBuffer;


  } catch (err) {
    console.error(err);
    throw err;
  }
};