import dotenv from "dotenv";
dotenv.config();

import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: process.env.Google_Gen_API_Key,
});

async function test() {
  try {
    console.log("Using API Key suffix:", process.env.Google_Gen_API_Key?.slice(-10));
    console.log("Sending request to gemini-3-flash-preview...");
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: "Hello, this is a test.",
    });
    console.log("Response text successfully received!");
    console.log("Response text:", response.text);
  } catch (err) {
    console.error("Error calling Gemini:");
    console.error(err);
  }
}

test();
