import { env } from '../../../config/env';
import { AppError } from '../../../middleware/error-handler';
import { logger } from '../../../lib/logger';

export interface FaceBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FacialLandmark {
  name: string;
  x: number;
  y: number;
}

export interface DetectedFace {
  face_index: number;
  confidence: number;
  box: FaceBoundingBox;
  landmarks: FacialLandmark[];
}

export interface ImageQualityMetrics {
  brightness: number;
  sharpness_variance: number;
  is_acceptable_quality: boolean;
}

export interface FaceDetectResult {
  success: boolean;
  faceCount: number;
  faces: DetectedFace[];
  imageQuality: ImageQualityMetrics;
  processingTimeMs: number;
}

export interface FaceEmbeddingResult {
  success: boolean;
  embedding: number[];
  dimension: number;
  modelName: string;
  modelVersion: string;
  normalized: boolean;
  confidence: number;
  boundingBox: FaceBoundingBox;
  processingTimeMs: number;
}

export interface FaceCompareResult {
  success: boolean;
  isMatch: boolean;
  similarityScore: number;
  distance: number;
  thresholdUsed: number;
  metric: string;
  isProvisionalThreshold: boolean;
  processingTimeMs: number;
}

export interface AIServiceHealth {
  status: string;
  service: string;
  version: string;
  environment: string;
  pythonVersion: string;
  timestamp: string;
}

export interface AIServiceReadiness {
  status: string;
  modelsLoaded: boolean;
  detectorModel: string;
  recognizerModel: string;
  embeddingDimension: number;
  memoryUsageMb: number;
  timestamp: string;
}

export class AIServiceClient {
  private readonly baseUrl: string;
  private readonly secretKey: string;
  private readonly defaultTimeoutMs: number;

  constructor(
    baseUrl: string = env.AI_SERVICE_URL,
    secretKey: string = env.AI_SERVICE_SECRET,
    defaultTimeoutMs: number = 8000
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.secretKey = secretKey;
    this.defaultTimeoutMs = defaultTimeoutMs;
  }

  /**
   * Internal helper to execute HTTP requests to the Python AI service.
   * Handles timeouts, response decoding, and privacy-safe error mapping.
   */
  private async request<T>(
    endpoint: string,
    options: {
      method: 'GET' | 'POST';
      body?: any;
      headers?: Record<string, string>;
      timeoutMs?: number;
    }
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const headers: Record<string, string> = {
      'X-Internal-API-Key': this.secretKey,
      ...options.headers,
    };

    try {
      const response = await fetch(url, {
        method: options.method,
        body: options.body,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        let errorData: any = null;
        try {
          errorData = await response.json();
        } catch {
          // Response body was not JSON
        }

        const errorCode = errorData?.error?.code || 'AI_SERVICE_ERROR';
        const errorMessage = errorData?.error?.message || `AI service returned HTTP ${response.status}`;

        if (response.status === 401) {
          logger.error('Authentication rejected by internal AI service. Check AI_SERVICE_SECRET configuration.');
          throw new AppError('Internal AI service authentication failure', 500, true, 'INTERNAL_SERVICE_AUTH_ERROR');
        }

        if (response.status === 400 || response.status === 422) {
          if (errorCode === 'FACE_NOT_FOUND') {
            throw AppError.badRequest(
              'No human face detected in the submitted image. Please ensure your face is clearly visible and centered.',
              'FACE_NOT_FOUND'
            );
          }
          if (errorCode === 'MULTIPLE_FACES_DETECTED') {
            throw AppError.badRequest(
              'Multiple faces detected. Exactly one face must be visible in the image.',
              'MULTIPLE_FACES_DETECTED'
            );
          }
          if (errorCode === 'IMAGE_QUALITY_INSUFFICIENT') {
            throw AppError.badRequest(
              errorMessage || 'The submitted image failed quality checks (too blurry or poorly lit). Please retake.',
              'IMAGE_QUALITY_INSUFFICIENT'
            );
          }
          if (errorCode === 'INVALID_IMAGE' || errorCode === 'INVALID_IMAGE_DIMENSION') {
            throw AppError.badRequest(errorMessage || 'Invalid image format or resolution.', 'INVALID_IMAGE');
          }
          throw AppError.badRequest(errorMessage, errorCode);
        }

        if (response.status === 413) {
          throw AppError.badRequest('Image payload exceeds maximum allowable size (5 MB)', 'IMAGE_TOO_LARGE');
        }

        if (response.status === 503) {
          throw new AppError(
            'Biometric AI inference models are currently initializing or unavailable',
            503,
            true,
            'AI_SERVICE_UNAVAILABLE'
          );
        }

        throw new AppError(`AI service request failed: ${errorMessage}`, response.status, true, errorCode);
      }

      return (await response.json()) as T;
    } catch (err: any) {
      clearTimeout(timer);

      if (err instanceof AppError) {
        throw err;
      }

      if (err.name === 'AbortError') {
        logger.error(`AI service request to ${endpoint} timed out after ${timeoutMs}ms`);
        throw new AppError(
          'Biometric AI service timed out while processing request. Please retry.',
          504,
          true,
          'AI_SERVICE_TIMEOUT'
        );
      }

      // Connection refused, DNS failure, or network drop
      logger.error(`Failed to connect to AI service at ${url}: ${err.message}`);
      throw new AppError(
        'Biometric AI service is currently unreachable. Please ensure the AI container is running.',
        503,
        true,
        'AI_SERVICE_UNAVAILABLE'
      );
    }
  }

  /**
   * Queries the unauthenticated /health liveness probe.
   */
  async checkHealth(): Promise<AIServiceHealth> {
    return this.request<AIServiceHealth>('/health', {
      method: 'GET',
      timeoutMs: 2000,
    });
  }

  /**
   * Queries the unauthenticated /ready readiness probe.
   */
  async checkReadiness(): Promise<AIServiceReadiness> {
    return this.request<AIServiceReadiness>('/ready', {
      method: 'GET',
      timeoutMs: 2000,
    });
  }

  /**
   * Detects faces and landmarks in the uploaded image buffer.
   */
  async detectFaces(imageBuffer: Buffer, mimeType: string = 'image/jpeg'): Promise<FaceDetectResult> {
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: mimeType });
    formData.append('file', blob, 'face_image.jpg');

    const raw = await this.request<any>('/internal/v1/faces/detect', {
      method: 'POST',
      body: formData,
    });

    return {
      success: raw.success,
      faceCount: raw.face_count,
      faces: raw.faces,
      imageQuality: raw.image_quality,
      processingTimeMs: raw.processing_time_ms,
    };
  }

  /**
   * Extracts a 128-dimensional L2-normalized embedding for a single face image.
   * Throws if 0 faces or >1 faces are present.
   */
  async extractEmbedding(imageBuffer: Buffer, mimeType: string = 'image/jpeg'): Promise<FaceEmbeddingResult> {
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: mimeType });
    formData.append('file', blob, 'enroll_face.jpg');

    const raw = await this.request<any>('/internal/v1/faces/embeddings', {
      method: 'POST',
      body: formData,
    });

    // Validate returned embedding integrity
    if (!Array.isArray(raw.embedding) || raw.embedding.length !== 128) {
      throw new AppError(
        `AI service returned invalid embedding vector length (${raw.embedding?.length ?? 0} != 128)`,
        502,
        true,
        'INVALID_AI_EMBEDDING_RESPONSE'
      );
    }

    return {
      success: raw.success,
      embedding: raw.embedding,
      dimension: raw.dimension,
      modelName: raw.model_name,
      modelVersion: raw.model_version,
      normalized: raw.normalized,
      confidence: raw.confidence,
      boundingBox: raw.bounding_box,
      processingTimeMs: raw.processing_time_ms,
    };
  }

  /**
   * Compares two 128-dimensional embeddings using cosine similarity.
   */
  async compareEmbeddings(
    embedding1: number[],
    embedding2: number[],
    customThreshold?: number
  ): Promise<FaceCompareResult> {
    if (embedding1.length !== 128 || embedding2.length !== 128) {
      throw AppError.badRequest('Both embeddings must have exactly 128 dimensions', 'INVALID_EMBEDDING_DIMENSION');
    }

    const payload: { embedding1: number[]; embedding2: number[]; custom_threshold?: number } = {
      embedding1,
      embedding2,
    };

    if (typeof customThreshold === 'number') {
      payload.custom_threshold = customThreshold;
    }

    const raw = await this.request<any>('/internal/v1/faces/compare', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    return {
      success: raw.success,
      isMatch: raw.is_match,
      similarityScore: raw.similarity_score,
      distance: raw.distance,
      thresholdUsed: raw.threshold_used,
      metric: raw.metric,
      isProvisionalThreshold: raw.is_provisional_threshold,
      processingTimeMs: raw.processing_time_ms,
    };
  }
}

export const aiServiceClient = new AIServiceClient();

