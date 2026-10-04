/**
 * GeminiImageService — Handles image generation through Gemini API.
 *
 * Uses the Nano Banana model family via generateContent.
 * Normalizes responses into our domain types.
 */

import type { GeminiClient } from './GeminiClient';
import type { GeminiImageRequest, GeminiImageResult, GeminiProviderConfig } from './GeminiTypes';
import { mapGeminiError } from './GeminiErrorMapper';
import type { OnProgress } from '../types';

export class GeminiImageService {
  constructor(
    private client: GeminiClient,
    private config: GeminiProviderConfig,
  ) {}

  async generateImage(
    request: GeminiImageRequest,
    onProgress: OnProgress,
    signal: AbortSignal,
  ): Promise<GeminiImageResult> {
    if (signal.aborted) {
      throw mapGeminiError(new DOMException('Cancelled', 'AbortError'));
    }

    onProgress(10, 'Preparing image generation request...');

    const genai = this.client.getClient();
    const modelId = request.modelId || this.config.defaultImageModel;

    try {
      onProgress(20, `Generating image with ${modelId}...`);

      // Build contents
      const contents: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }> = [];

      // Add reference images if provided
      if (request.referenceImages?.length) {
        for (const ref of request.referenceImages) {
          contents.push({ inlineData: { data: ref.data, mimeType: ref.mimeType } });
        }
      }

      // Add text prompt
      contents.push({ text: request.prompt });

      // Build generation config
      const config: Record<string, unknown> = {};
      if (request.aspectRatio) {
        config.aspectRatio = request.aspectRatio;
      }
      if (request.numberOfImages) {
        config.numberOfImages = request.numberOfImages;
      }

      onProgress(30, 'Sending request to Gemini...');

      // Check cancellation before the API call
      if (signal.aborted) {
        throw new DOMException('Cancelled', 'AbortError');
      }

      const response = await genai.models.generateContent({
        model: modelId,
        contents: [{ role: 'user', parts: contents }],
        config: {
          responseModalities: ['IMAGE', 'TEXT'],
          ...config,
        },
      });

      onProgress(80, 'Processing response...');

      // Extract images from response
      const images: GeminiImageResult['images'] = [];

      if (response.candidates) {
        for (const candidate of response.candidates) {
          if (candidate.content?.parts) {
            for (const part of candidate.content.parts) {
              if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('image/')) {
                images.push({
                  data: Buffer.from(part.inlineData.data, 'base64'),
                  mimeType: part.inlineData.mimeType,
                });
              }
            }
          }
        }
      }

      if (images.length === 0) {
        throw new Error('No images generated. The model may have returned text-only or blocked content.');
      }

      onProgress(100, 'Image generation complete');

      return {
        images,
        modelId,
        promptUsed: request.prompt,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw mapGeminiError(err);
      }
      throw mapGeminiError(err);
    }
  }
}
