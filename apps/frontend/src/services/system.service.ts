import { apiRequest } from '@/lib/api';

export interface BackendHealthStatus {
  status: string;
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  memoryUsage: {
    rssMb: number;
    heapUsedMb: number;
  };
}

export const systemService = {
  async getBackendHealth(): Promise<BackendHealthStatus> {
    return apiRequest<BackendHealthStatus>('/health', { skipAuth: true });
  },
};
