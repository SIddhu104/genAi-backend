import dotenv from "dotenv";
dotenv.config();

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export const ai = new GoogleGenAI({
  apiKey: process.env.Google_Gen_API_Key || process.env.GOOGLE_GEN_API_KEY || process.env.GEMINI_API_KEY,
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

    technicalQuestions: {
      type: "array",
      description: "Exactly 20 technical interview questions.",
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

    behavioralQuestions: {
      type: "array",
      description: "Exactly 20 behavioral interview questions.",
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

    preparationPlans: {
      type: "array",
      description: "Exactly 15-day preparation plan.",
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
    "technicalQuestions",
    "behavioralQuestions",
    "skillGaps",
    "preparationPlans",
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
- technicalQuestions: Exactly 20 objects.
- behavioralQuestions: Exactly 20 objects.
- skillGaps: Exactly 5 objects.
- preparationPlans: Exactly 15 objects.
- Do NOT include markdown.
- Do NOT include explanation.
- Return ONLY valid JSON.
`;

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: interviewReportJsonSchema,
      },
    });

    const json = JSON.parse(response.text);

    const validated = interviewReportSchema.parse(json);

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
        "A complete ATS-friendly HTML resume that can be rendered by the application into a professional PDF.",
    },
  },
  required: ["html"],
};

const resumePdfSchema = z.fromJSONSchema(resumePdfJsonSchema);


export const generateResumeHtml = async ({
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

- the response should be a JSON object with a single field "html" which contains complete HTML resume content.
- The resume should be tailored for the given job description and should highlight the candidate's strengths and relevant experience. The HTML content should be well-formatted and structured, making it easy to read and visually appealing.
- The content of resume should be not sound like it's generated by AI and should be as close as possible to a real human-written resume.
- you can highlight the content using some colors or different font styles but the overall design should be simple and professional.
- The content should be ATS friendly, i.e. it should be easily parsable by ATS systems without losing important information.
- The resume should not be so lengthy, it should ideally be 1-2 pages long when converted to PDF. Focus on quality rather than quantity and make sure to include all the relevant information that can increase the candidate's chances of getting an interview call for the given job description.
- Generate different style each time, so that the user can choose from multiple options. 
`;

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: resumePdfJsonSchema,
      },
    });

    const json = JSON.parse(response.text);

    const validated = resumePdfSchema.parse(json);

    return validated.html;

  } catch (err) {
    console.error(err);
    throw err;
  }
};

const resumeDraftJsonSchema = {
  type: "object",
  properties: {
    fullName: { type: "string", maxLength: 160 },
    email: { type: "string", maxLength: 254 },
    phone: { type: "string", maxLength: 60 },
    location: { type: "string", maxLength: 160 },
    linkedin: { type: "string", maxLength: 500 },
    summary: { type: "string", maxLength: 5000 },
    skills: { type: "array", maxItems: 50, items: { type: "string", maxLength: 180 } },
    experience: {
      type: "array",
      maxItems: 40,
      items: {
        type: "object",
        properties: {
          title: { type: "string", maxLength: 160 },
          company: { type: "string", maxLength: 160 },
          location: { type: "string", maxLength: 160 },
          period: { type: "string", maxLength: 120 },
          highlights: { type: "array", maxItems: 20, items: { type: "string", maxLength: 1500 } },
        },
        required: ["title", "company", "location", "period", "highlights"],
      },
    },
    education: {
      type: "array",
      maxItems: 30,
      items: {
        type: "object",
        properties: {
          degree: { type: "string", maxLength: 160 },
          institution: { type: "string", maxLength: 200 },
          location: { type: "string", maxLength: 160 },
          period: { type: "string", maxLength: 120 },
          details: { type: "string", maxLength: 3000 },
        },
        required: ["degree", "institution", "location", "period", "details"],
      },
    },
    projects: {
      type: "array",
      maxItems: 30,
      items: {
        type: "object",
        properties: {
          name: { type: "string", maxLength: 200 },
          technologies: { type: "array", maxItems: 30, items: { type: "string", maxLength: 120 } },
          description: { type: "string", maxLength: 3000 },
        },
        required: ["name", "technologies", "description"],
      },
    },
  },
  required: ["fullName", "email", "phone", "location", "linkedin", "summary", "skills", "experience", "education", "projects"],
};

const resumeDraftGenerationJsonSchema = JSON.parse(JSON.stringify(resumeDraftJsonSchema));
resumeDraftGenerationJsonSchema.properties.summary.maxLength = 2500;
resumeDraftGenerationJsonSchema.properties.skills.maxItems = 35;
resumeDraftGenerationJsonSchema.properties.skills.items.maxLength = 120;
resumeDraftGenerationJsonSchema.properties.experience.maxItems = 8;
resumeDraftGenerationJsonSchema.properties.experience.items.properties.highlights.maxItems = 4;
resumeDraftGenerationJsonSchema.properties.experience.items.properties.highlights.items.maxLength = 500;
resumeDraftGenerationJsonSchema.properties.education.maxItems = 8;
resumeDraftGenerationJsonSchema.properties.education.items.properties.details.maxLength = 1200;
resumeDraftGenerationJsonSchema.properties.projects.maxItems = 8;
resumeDraftGenerationJsonSchema.properties.projects.items.properties.technologies.maxItems = 12;
resumeDraftGenerationJsonSchema.properties.projects.items.properties.technologies.items.maxLength = 100;
resumeDraftGenerationJsonSchema.properties.projects.items.properties.description.maxLength = 1200;

export const resumeDraftSchema = z.fromJSONSchema(resumeDraftJsonSchema);
const resumeDraftGenerationSchema = z.fromJSONSchema(resumeDraftGenerationJsonSchema);

export const generateResumeDraft = async ({ resumeText, jobTitle, jobDescription }) => {
  const prompt = `Create a truthful, ATS-friendly resume draft using only the candidate information below.

The candidate wants to target this role: ${jobTitle || "Use the role most supported by the resume"}
Job description for tailoring (optional):
${jobDescription || "Not provided"}

Source resume:
${resumeText.slice(0, 18000)}

Return only editable resume content as JSON matching the response schema. The selected visual template is applied separately. Do not invent personal details, employers, dates, degrees, achievements, links, or skills. Use empty strings or empty arrays when information is missing. Keep the resume concise: include at most 8 relevant recent roles, 4 highlights per role, 8 education entries, and 8 projects. Keep summary concise and experience highlights specific to source facts. Use reverse chronological order when dates are available.`;

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: resumeDraftGenerationJsonSchema,
      maxOutputTokens: 6000,
    },
  });
  let responseData;
  try {
    responseData = JSON.parse(response.text || "");
  } catch {
    const error = new Error("The AI returned incomplete resume data.");
    error.code = "AI_RESUME_INVALID_RESPONSE";
    throw error;
  }
  const parsedResume = resumeDraftGenerationSchema.safeParse(responseData);
  if (!parsedResume.success) {
    console.error("AI resume draft failed schema validation:", parsedResume.error.issues);
    const error = new Error("The AI returned resume data in an unsupported format.");
    error.code = "AI_RESUME_INVALID_RESPONSE";
    throw error;
  }
  return parsedResume.data;
};