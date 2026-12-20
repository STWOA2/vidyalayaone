import config from '../config/config';

export interface RouteConfig {
  path: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  isProtected: boolean;
}

export interface ServiceConfig {
  name: string;
  url: string;
  path: string;
  isProtected: boolean;
  routes: RouteConfig[];
  healthPath: string;
  timeout: number;
}

class ServiceRegistry {
  private services: Map<string, ServiceConfig> = new Map();

  constructor() {
    this.registerServices();
  }

  private registerServices(): void {
    this.services.set('auth', {
      name: 'auth-service',
      url: config.services.auth.url,
      path: '/api/v1/auth',
      isProtected: true,
      routes: [
        // Public routes
        { path: '/register', method: 'POST', isProtected: false },
        { path: '/resend-otp', method: 'POST', isProtected: false },
        { path: '/verify-otp/registration', method: 'POST', isProtected: false },
        { path: '/verify-otp/password-reset', method: 'POST', isProtected: false },
        { path: '/login', method: 'POST', isProtected: false },
        { path: '/forgot-password', method: 'POST', isProtected: false },
        { path: '/reset-password', method: 'POST', isProtected: false },
        { path: '/refresh-token', method: 'POST', isProtected: false },
        { path: '/parent/request-otp', method: 'POST', isProtected: false },
        { path: '/parent/verify-otp', method: 'POST', isProtected: false },
        // Protected routes
        { path: '/me', method: 'GET', isProtected: true },
        { path: '/my-school', method: 'GET', isProtected: true },
        { path: '/my-school-detailed', method: 'GET', isProtected: true },
        { path: '/logout', method: 'POST', isProtected: true },
        { path: '/update-admin-with-schoolId', method: 'POST', isProtected: true },
        { path: '/seed-roles', method: 'POST', isProtected: true },
      ],
      healthPath: '/health',
      timeout: config.services.auth.timeout,
    });

    this.services.set('school', {
      name: 'school-service',
      url: config.services.school.url,
      path: '/api/v1/school',
      isProtected: true,
      routes: [
        // Public routes
        { path: '/get-by-subdomain/:subdomain', method: 'GET', isProtected: false },
        // Protected routes
        { path: '/create', method: 'POST', isProtected: true },
        { path: '/get-by-id/:schoolId', method: 'GET', isProtected: true },
        { path: '/get-detailed/:schoolId', method: 'GET', isProtected: true },
        { path: '/:schoolId/plan', method: 'PATCH', isProtected: true },
        { path: '/update/:schoolId', method: 'PUT', isProtected: true },
        { path: '/approve/:schoolId', method: 'GET', isProtected: true },
        { path: '/classes', method: 'POST', isProtected: true },
        { path: '/sections', method: 'POST', isProtected: true },
        { path: '/fee-structures/schools', method: 'GET', isProtected: true },
        { path: '/fee-structures', method: 'GET', isProtected: true },
        { path: '/fee-structures', method: 'POST', isProtected: true },
        { path: '/fee-structures/:feeStructureId', method: 'PUT', isProtected: true },
        { path: '/fee-structures/:feeStructureId', method: 'DELETE', isProtected: true },
        { path: '/classes-sections/:schoolId', method: 'GET', isProtected: true },
        { path: '/internal/classes-sections/:schoolId', method: 'GET', isProtected: true },
        { path: '/internal/class/:classId', method: 'GET', isProtected: true },
        { path: '/subjects/global', method: 'GET', isProtected: true },
        { path: '/subjects/global', method: 'POST', isProtected: true },
        { path: '/subjects/global/:subjectId', method: 'PUT', isProtected: true },
        { path: '/subjects/global/:subjectId', method: 'DELETE', isProtected: true },
        { path: '/subjects', method: 'POST', isProtected: true },
        { path: '/subjects', method: 'GET', isProtected: true },
        { path: '/:schoolId/classes/:classId/sections/:sectionId/details', method: 'GET', isProtected: true },
        { path: '/:schoolId/classes/:classId/sections/:sectionId/students', method: 'GET', isProtected: true },
        { path: '/:schoolId/classes/:classId/sections/:sectionId/timetable', method: 'GET', isProtected: true },
        { path: '/sections/assign-class-teacher', method: 'PUT', isProtected: true },
        { path: '/timetables', method: 'GET', isProtected: true },
        { path: '/timetables/mine', method: 'GET', isProtected: true },
        { path: '/timetables/sections/:sectionId', method: 'GET', isProtected: true },
        { path: '/timetables/sections/:sectionId', method: 'PUT', isProtected: true },
        { path: '/timetables/sections/:sectionId', method: 'DELETE', isProtected: true },
      ],
      healthPath: '/health',
      timeout: config.services.school.timeout,
    });

    this.services.set('profile', {
      name: 'profile-service',
      url: config.services.profile.url,
      path: '/api/v1/profile',
      isProtected: true,
      routes: [
        // Public routes
        { path: '/students/apply', method: 'POST', isProtected: false },
        // Protected routes
        { path: '/students', method: 'POST', isProtected: true },
        { path: '/students/:id', method: 'PATCH', isProtected: true },
        { path: '/students', method: 'DELETE', isProtected: true },
        { path: '/students/:id', method: 'GET', isProtected: true },
        { path: '/schools/students', method: 'GET', isProtected: true },
        { path: '/schools/student-applications', method: 'GET', isProtected: true },
        { path: '/student-applications/:id', method: 'GET', isProtected: true },
        { path: '/student-applications/:id/accept', method: 'POST', isProtected: true },
        { path: '/student-applications/:id/reject', method: 'POST', isProtected: true },
        { path: '/teachers', method: 'POST', isProtected: true },
        { path: '/teachers/:id', method: 'PATCH', isProtected: true },
        { path: '/teachers', method: 'DELETE', isProtected: true },
        { path: '/teachers/:id', method: 'GET', isProtected: true },
        { path: '/schools/teachers', method: 'GET', isProtected: true },
        { path: '/me/teacher-id', method: 'GET', isProtected: true },
        { path: '/students/:id/documents/upload', method: 'POST', isProtected: true },
        { path: '/students/:id/documents', method: 'GET', isProtected: true },
        { path: '/students/:id/documents/:docId', method: 'GET', isProtected: true },
      ],
      healthPath: '/health',
      timeout: config.services.profile.timeout,
    });

    this.services.set('attendance', {
      name: 'attendance-service',
      url: config.services.attendance.url,
      path: '/api/v1/attendance',
      isProtected: true,
      routes: [],
      healthPath: '/health',
      timeout: config.services.attendance.timeout,
    });

    this.services.set('payment', {
      name: 'payment-service',
      url: config.services.payment.url,
      path: '/api/v1/payments',
      isProtected: true,
      routes: [
        // Public routes (webhooks)
        { path: '/webhook/stripe', method: 'POST', isProtected: false },
        // Protected routes
        { path: '/orders', method: 'POST', isProtected: true },
        { path: '/create-order', method: 'POST', isProtected: true },
        { path: '/verify', method: 'POST', isProtected: true },
        { path: '/verify-payment', method: 'POST', isProtected: true },
        { path: '/orders/:orderId/status', method: 'GET', isProtected: true },
        { path: '/schools/:schoolId/payments', method: 'GET', isProtected: true },
        { path: '/schools/:schoolId/payment-status', method: 'GET', isProtected: true },
        { path: '/refunds', method: 'POST', isProtected: true },
        { path: '/stats', method: 'GET', isProtected: true },
        { path: '/receipts/:receiptId/download', method: 'GET', isProtected: true },
      ],
      healthPath: '/health',
      timeout: config.services.payment.timeout,
    });
  }

  getService(name: string): ServiceConfig | undefined {
    return this.services.get(name);
  }

  getAllServices(): ServiceConfig[] {
    return Array.from(this.services.values());
  }

  getServiceByPath(path: string): ServiceConfig | undefined {
    return Array.from(this.services.values()).find(service =>
      path.startsWith(service.path)
    );
  }
}

export default new ServiceRegistry();
export { ServiceRegistry };
