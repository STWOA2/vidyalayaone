import axios from 'axios';
import config from '../config/config';
import { logger } from '@noviq/logger';

interface TeacherDetailsResponse {
  success: boolean;
  data?: {
    teacher: {
      id: string;
      firstNameEn: string;
      lastNameEn: string;
      firstNameAr?: string;
      lastNameAr?: string;
      employeeId: string;
      schoolId: string;
      gender?: string;
      joiningDate?: string;
      subjectIds?: string[];
      metaData?: any;
    };
  };
  error?: {
    message: string;
  };
  timestamp: string;
}

export class ProfileService {
  private readonly baseUrl: string;
  private readonly timeout: number;

  constructor() {
    this.baseUrl = config.services.profile.url;
    this.timeout = config.services.profile.timeout;
  }

  async getTeacherDetails(teacherId: string, contextToken?: string): Promise<TeacherDetailsResponse> {
    try {
      logger.debug('Fetching teacher details from profile service', { teacherId });

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (contextToken) {
        headers['x-context-token'] = contextToken;
      }

      const response = await axios.get(
        `${this.baseUrl}/api/v1/internal/teachers/${teacherId}`,
        { timeout: this.timeout, headers },
      );

      return response.data;
    } catch (error) {
      logger.error('Failed to fetch teacher details from profile service', { teacherId, error });

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: {
            message: error.response?.data?.error?.message || 'Failed to fetch teacher details from profile service',
          },
          timestamp: new Date().toISOString(),
        };
      }

      return {
        success: false,
        error: { message: 'Internal error while fetching teacher details' },
        timestamp: new Date().toISOString(),
      };
    }
  }

  /** Students linked to the user the context token belongs to (a student's own account, or their parent's). */
  async getMyStudents(contextToken?: string): Promise<MyStudent[]> {
    const response = await axios.get(`${this.baseUrl}/api/v1/internal/me/students`, {
      timeout: this.timeout,
      headers: { 'Content-Type': 'application/json', ...(contextToken ? { 'x-context-token': contextToken } : {}) },
    });
    return response.data?.data?.students ?? [];
  }
}

export interface MyStudent {
  id: string;
  name: string;
  enrollments: { classId: string; sectionId: string; academicYear: string; rollNumber: string | null }[];
}

export const profileService = new ProfileService();
