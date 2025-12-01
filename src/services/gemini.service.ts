import { Injectable } from '@angular/core';
import { GoogleGenAI, GenerateContentParameters } from '@google/genai';

@Injectable({
  providedIn: 'root',
})
export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    // ========================================================================
    // !! هام جداً: مكان وضع مفتاح الـ API !!
    //
    // The API key MUST be provided through the `process.env.API_KEY`
    // environment variable. The Applet environment handles this securely.
    //
    // هذا هو المكان الذي يتم فيه تكوين مفتاح الواجهة البرمجية (API Key).
    // يتم توفير المفتاح بشكل آمن عبر متغير البيئة `process.env.API_KEY`
    // في بيئة التشغيل.
    // ========================================================================
    const apiKey = process.env.API_KEY;

    if (!apiKey) {
      throw new Error('API key not found. Please set the API_KEY environment variable.');
    }

    this.ai = new GoogleGenAI({ apiKey });
  }

  private async executeTextRequest(prompt: string, systemInstruction?: string): Promise<string> {
     try {
      const request: GenerateContentParameters = {
        model: 'gemini-2.5-flash',
        contents: prompt
      };

      if (systemInstruction) {
        request.config = { systemInstruction };
      }

      const response = await this.ai.models.generateContent(request);

      const text = response.text;
      if (text) {
        return text;
      } else {
        throw new Error('Received an empty response from the API.');
      }
    } catch (error) {
      console.error('Error generating content from Gemini API:', error);
      throw new Error('Failed to get a response from the AI model.');
    }
  }

  async generateContent(prompt: string): Promise<string> {
    return this.executeTextRequest(prompt);
  }

  async summarizeText(textToSummarize: string): Promise<string> {
    const prompt = `Please summarize the following text concisely and in clear points if possible:\n\n---\n${textToSummarize}`;
    return this.executeTextRequest(prompt);
  }
  
  async answerFromDocument(documentText: string, question: string): Promise<string> {
    const prompt = `Based *only* on the content of the document provided below, answer the user's question. If the answer cannot be found in the document, state that clearly.\n\nDOCUMENT:\n---\n${documentText}\n---\n\nQUESTION:\n${question}`;
     return this.executeTextRequest(prompt, "You are an AI assistant specialized in analyzing documents.");
  }

  async generateCode(request: string): Promise<string> {
     const systemInstruction = "You are Zahabi AI, an expert programmer and code assistant. Provide clean, efficient, and well-commented code. When asked to review, identify bugs, suggest improvements, and explain your reasoning. Format all code snippets in Markdown code blocks.";
     return this.executeTextRequest(request, systemInstruction);
  }

  async generateImage(prompt: string): Promise<string> {
    try {
        const response = await this.ai.models.generateImages({
            model: 'imagen-4.0-generate-001',
            prompt: prompt,
            config: {
                numberOfImages: 1,
                outputMimeType: 'image/png',
                aspectRatio: '1:1'
            },
        });

        if (response.generatedImages && response.generatedImages.length > 0) {
            const base64ImageBytes: string = response.generatedImages[0].image.imageBytes;
            return `data:image/png;base64,${base64ImageBytes}`;
        } else {
            throw new Error('No image was generated.');
        }
    } catch (error) {
        console.error('Error generating image from Gemini API:', error);
        throw new Error('Failed to generate image from the AI model.');
    }
  }
}