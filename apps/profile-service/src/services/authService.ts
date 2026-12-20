import axios from 'axios';
import config from '../config/config';
import { logger } from '@noviq/logger';


interface CreateUserRequest {
  username: string;
  email: string;
  phone: string;
  password: string;
  firstNameEn: string;
  lastNameEn: string;
  schoolId: string;
  roleName?: string;
  contextToken?: string;
}

interface CreateUserResponse {
  success: boolean;
  data?: {
    user: {
      id: string;
      username: string;
      email: string;
      firstNameEn: string;
      lastNameEn: string;
      schoolId: string;
      isActive: boolean;
    };
  };
  error?: {
    message: string;
  };
  timestamp: string;
}

export class AuthService {
  private readonly baseUrl: string;
  private readonly timeout: number;

  constructor() {
    this.baseUrl = config.services.auth.url;
    this.timeout = config.services.auth.timeout;
  }

  async createUserForStudent(userData: CreateUserRequest): Promise<CreateUserResponse> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/api/v1/internal/create-user-for-student`,
        {
          ...userData,
          roleName: userData.roleName || 'STUDENT',
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json',
            'x-internal-request': 'true',
            ...(userData.contextToken && { 'x-context-token': userData.contextToken }),
          },
        }
      );

      return response.data;
    } catch (error) {
      logger.error('Failed to create student user in auth service', { error });

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: {
            message: error.response?.data?.error?.message || 'Failed to create user in auth service',
          },
          timestamp: new Date().toISOString(),
        };
      }

      return {
        success: false,
        error: {
          message: 'Internal error while creating user',
        },
        timestamp: new Date().toISOString(),
      };
    }
  }

  async createUserForTeacher(userData: CreateUserRequest): Promise<CreateUserResponse> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/api/v1/internal/create-user-for-teacher`,
        {
          ...userData,
          roleName: userData.roleName || 'TEACHER',
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json',
            'x-internal-request': 'true',
            ...(userData.contextToken && { 'x-context-token': userData.contextToken }),
          },
        }
      );

      return response.data;
    } catch (error) {
      logger.error('Failed to create teacher user in auth service', { error });

      if (axios.isAxiosError(error)) {
        return {
          success: false,
          error: {
            message: error.response?.data?.error?.message || 'Failed to create user in auth service',
          },
          timestamp: new Date().toISOString(),
        };
      }

      return {
        success: false,
        error: {
          message: 'Internal error while creating user',
        },
        timestamp: new Date().toISOString(),
      };
    }
  }

  async deleteUser(userId: string, contextToken?: string): Promise<{ success: boolean }> {
    try {
      await axios.delete(
        `${this.baseUrl}/api/v1/internal/users/${userId}`,
        {
          timeout: this.timeout,
          headers: {
            'x-internal-request': 'true',
            ...(contextToken && { 'x-context-token': contextToken }),
          },
        }
      );

      return { success: true };
    } catch (error) {
      logger.error('Failed to delete user from auth service', { error });
      return { success: false };
    }
  }
}

export const authService = new AuthService();
