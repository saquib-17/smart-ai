import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { AppShell } from '@/components/shell/AppShell';
import { PortalGateway } from '@/routes/PortalGateway';
import { SuperAdminView } from '@/routes/SuperAdminView';
import { InstitutionAdminView } from '@/routes/InstitutionAdminView';
import { TeacherView } from '@/routes/TeacherView';
import { StudentView } from '@/routes/StudentView';
import {
  SuperAdminInstitutionsPage,
  SuperAdminTenantsPage,
  SuperAdminAuditLogsPage,
  SuperAdminSystemPage,
  SuperAdminApiDocsPage,
} from '@/pages/super-admin/SuperAdminPages';
import {
  InstitutionDepartmentsPage,
  InstitutionCoursesPage,
  InstitutionFacultyPage,
  InstitutionStudentsPage,
  InstitutionAttendancePage,
  InstitutionReportsPage,
  InstitutionSettingsPage,
} from '@/pages/institution/InstitutionPages';
import {
  TeacherSessionsPage,
  TeacherClassesPage,
  TeacherRosterPage,
  TeacherHistoryPage,
} from '@/pages/teacher/TeacherPages';
import {
  StudentCoursesPage,
  StudentHistoryPage,
  StudentCorrectionsPage,
} from '@/pages/student/StudentPages';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Portal Gateway & Architectural Switchboard */}
          <Route path="/" element={<PortalGateway />} />

          {/* Public Authentication Screens */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* 1. Super Admin Platform Operations (Protected: Super Admin Only) */}
          <Route
            path="/super-admin"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <AppShell portal="super-admin">
                  <Outlet />
                </AppShell>
              </ProtectedRoute>
            }
          >
            <Route index element={<SuperAdminView />} />
            <Route path="institutions" element={<SuperAdminInstitutionsPage />} />
            <Route path="tenants" element={<SuperAdminTenantsPage />} />
            <Route path="audit-logs" element={<SuperAdminAuditLogsPage />} />
            <Route path="system" element={<SuperAdminSystemPage />} />
            <Route path="api-docs" element={<SuperAdminApiDocsPage />} />
            <Route path="*" element={<Navigate to="/super-admin" replace />} />
          </Route>

          {/* 2. Institution Admin Academic Console (Protected: Institution Admin Only) */}
          <Route
            path="/institution"
            element={
              <ProtectedRoute allowedRoles={['INSTITUTION_ADMIN']}>
                <AppShell portal="institution">
                  <Outlet />
                </AppShell>
              </ProtectedRoute>
            }
          >
            <Route index element={<InstitutionAdminView />} />
            <Route path="departments" element={<InstitutionDepartmentsPage />} />
            <Route path="courses" element={<InstitutionCoursesPage />} />
            <Route path="faculty" element={<InstitutionFacultyPage />} />
            <Route path="students" element={<InstitutionStudentsPage />} />
            <Route path="attendance" element={<InstitutionAttendancePage />} />
            <Route path="reports" element={<InstitutionReportsPage />} />
            <Route path="settings" element={<InstitutionSettingsPage />} />
            <Route path="*" element={<Navigate to="/institution" replace />} />
          </Route>

          {/* 3. Teacher Classroom Productivity Cockpit (Protected: Teacher Only) */}
          <Route
            path="/teacher"
            element={
              <ProtectedRoute allowedRoles={['TEACHER']}>
                <AppShell portal="teacher">
                  <Outlet />
                </AppShell>
              </ProtectedRoute>
            }
          >
            <Route index element={<TeacherView />} />
            <Route path="sessions" element={<TeacherSessionsPage />} />
            <Route path="classes" element={<TeacherClassesPage />} />
            <Route path="roster" element={<TeacherRosterPage />} />
            <Route path="history" element={<TeacherHistoryPage />} />
            <Route path="*" element={<Navigate to="/teacher" replace />} />
          </Route>

          {/* 4. Student Personal Academic Experience (Protected: Student Only) */}
          <Route
            path="/student"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <AppShell portal="student">
                  <Outlet />
                </AppShell>
              </ProtectedRoute>
            }
          >
            <Route index element={<StudentView />} />
            <Route path="courses" element={<StudentCoursesPage />} />
            <Route path="history" element={<StudentHistoryPage />} />
            <Route path="corrections" element={<StudentCorrectionsPage />} />
            <Route path="*" element={<Navigate to="/student" replace />} />
          </Route>

          {/* Fallback route */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
