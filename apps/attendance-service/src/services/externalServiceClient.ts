import axios, { AxiosInstance } from 'axios';
import config from '../config/config';
import { logger } from '@vidyalayaone/logger';
import type { StudentInfo, ClassInfo, SectionInfo, TeacherInfo } from '../types';

class ExternalServiceClient {
  private profileServiceClient: AxiosInstance;
  private schoolServiceClient: AxiosInstance;

  constructor() {
    this.profileServiceClient = axios.create({
      baseURL: config.services.profile.url,
      timeout: config.services.profile.timeout,
    });

    this.schoolServiceClient = axios.create({
      baseURL: config.services.school.url,
      timeout: config.services.school.timeout,
    });
  }

  private buildHeaders(contextToken?: string): Record<string, string> {
    const headers: Record<string, string> = {};
    if (contextToken) {
      headers['x-context-token'] = contextToken;
    }
    return headers;
  }

  async getStudentById(studentId: string, contextToken?: string): Promise<StudentInfo | null> {
    try {
      const response = await this.profileServiceClient.get(
        `/api/v1/students/${studentId}`,
        { headers: this.buildHeaders(contextToken) },
      );

      if (response.data.success && response.data.data) {
        const student = response.data.data;
        return {
          id: student.id,
          name: `${student.firstNameEn} ${student.lastNameEn}`,
          rollNumber: student.admissionNumber || student.rollNumber || '',
          classId: student.classId,
          sectionId: student.sectionId,
          schoolId: student.schoolId,
        };
      }
      return null;
    } catch (error) {
      logger.error('error fetching student', { err: error, studentId });
      return null;
    }
  }

  async getStudentsByClassAndSection(classId: string, sectionId: string, contextToken?: string): Promise<StudentInfo[]> {
    try {
      const response = await this.profileServiceClient.get(
        `/api/v1/students?classId=${classId}&sectionId=${sectionId}`,
        { headers: this.buildHeaders(contextToken) },
      );

      if (response.data.success && response.data.data) {
        return response.data.data.map((student: any) => ({
          id: student.id,
          name: `${student.firstNameEn} ${student.lastNameEn}`,
          rollNumber: student.admissionNumber || student.rollNumber || '',
          classId: student.classId,
          sectionId: student.sectionId,
          schoolId: student.schoolId,
        }));
      }
      return [];
    } catch (error) {
      logger.error('error fetching students for class/section', { err: error, classId, sectionId });
      return [];
    }
  }

  async getTeacherById(teacherId: string, contextToken?: string): Promise<TeacherInfo | null> {
    try {
      const response = await this.profileServiceClient.get(
        `/api/v1/teachers/${teacherId}`,
        { headers: this.buildHeaders(contextToken) },
      );

      if (response.data.success && response.data.data) {
        const teacher = response.data.data;
        return {
          id: teacher.id,
          name: `${teacher.firstNameEn} ${teacher.lastNameEn}`,
          schoolId: teacher.schoolId,
        };
      }
      return null;
    } catch (error) {
      logger.error('error fetching teacher', { err: error, teacherId });
      return null;
    }
  }

  async getClassById(classId: string, contextToken?: string): Promise<ClassInfo | null> {
    try {
      const response = await this.schoolServiceClient.get(
        `/api/v1/school/internal/class/${classId}`,
        { headers: this.buildHeaders(contextToken) },
      );

      if (response.data.success && response.data.data) {
        const classData = response.data.data;
        return {
          id: classData.id,
          name: classData.name,
          schoolId: classData.schoolId,
          sections: classData.sections || [],
        };
      }
      return null;
    } catch (error) {
      logger.error('error fetching class', { err: error, classId });
      return null;
    }
  }

  async getSectionById(sectionId: string, contextToken?: string): Promise<SectionInfo | null> {
    try {
      const response = await this.schoolServiceClient.get(
        `/api/v1/sections/${sectionId}`,
        { headers: this.buildHeaders(contextToken) },
      );

      if (response.data.success && response.data.data) {
        const section = response.data.data;
        return {
          id: section.id,
          name: section.name,
          classId: section.classId,
          studentCount: section.studentCount || 0,
        };
      }
      return null;
    } catch (error) {
      logger.error('error fetching section', { err: error, sectionId });
      return null;
    }
  }

  async validateClassAndSection(classId: string, sectionId: string, contextToken?: string): Promise<boolean> {
    try {
      const [classInfo, sectionInfo] = await Promise.all([
        this.getClassById(classId, contextToken),
        this.getSectionById(sectionId, contextToken),
      ]);

      return !!(classInfo && sectionInfo && sectionInfo.classId === classId);
    } catch (error) {
      logger.error('error validating class and section', { err: error, classId, sectionId });
      return false;
    }
  }

  async getStudentsByIds(studentIds: string[], contextToken?: string): Promise<Map<string, StudentInfo>> {
    const studentMap = new Map<string, StudentInfo>();

    const chunks: string[][] = [];
    for (let i = 0; i < studentIds.length; i += 10) {
      chunks.push(studentIds.slice(i, i + 10));
    }

    const results = await Promise.allSettled(
      chunks.map(chunk =>
        Promise.all(chunk.map(id => this.getStudentById(id, contextToken)))
      )
    );

    results.forEach((result, chunkIndex) => {
      if (result.status === 'fulfilled') {
        result.value.forEach((student, studentIndex) => {
          if (student) {
            const studentId = chunks[chunkIndex][studentIndex];
            studentMap.set(studentId, student);
          }
        });
      }
    });

    return studentMap;
  }
}

export const externalServiceClient = new ExternalServiceClient();
