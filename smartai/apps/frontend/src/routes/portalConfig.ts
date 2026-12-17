import {
  ShieldAlert,
  Building2,
  GraduationCap,
  UserCheck,
  LayoutDashboard,
  Users,
  Settings,
  BookOpen,
  Calendar,
  CheckCircle,
  FileText,
  Activity,
  Layers,
  LucideIcon,
  Clock,
  QrCode,
  AlertTriangle,
} from 'lucide-react';

export type PortalType = 'super-admin' | 'institution' | 'teacher' | 'student';

export interface NavItemConfig {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  badge?: string;
  badgeVariant?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
}

export interface PortalConfig {
  type: PortalType;
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: 'primary' | 'success' | 'warning' | 'info' | 'default';
  icon: LucideIcon;
  basePath: string;
  primaryNav: NavItemConfig[];
  secondaryNav?: NavItemConfig[];
  quickAction?: {
    label: string;
    actionId: string;
    targetPath: string;
    icon: LucideIcon;
  };
}

export const PORTAL_CONFIGS: Record<PortalType, PortalConfig> = {
  'super-admin': {
    type: 'super-admin',
    title: 'Platform Operations',
    subtitle: 'SaaS Governance & Multi-Tenant Infrastructure',
    badge: 'Super Admin',
    badgeColor: 'primary',
    icon: ShieldAlert,
    basePath: '/super-admin',
    primaryNav: [
      { id: 'overview', label: 'Platform Overview', path: '/super-admin', icon: LayoutDashboard },
      { id: 'institutions', label: 'Institutions', path: '/super-admin/institutions', icon: Building2, badge: '12 Active' },
      { id: 'tenants', label: 'Tenant Health', path: '/super-admin/tenants', icon: Activity },
      { id: 'audit-logs', label: 'Global Audit Logs', path: '/super-admin/audit-logs', icon: FileText },
      { id: 'system', label: 'System Settings', path: '/super-admin/system', icon: Settings },
    ],
    secondaryNav: [
      { id: 'docs', label: 'API Governance', path: '/super-admin/api-docs', icon: Layers },
    ],
  },

  institution: {
    type: 'institution',
    title: 'Institution Console',
    subtitle: 'Academic Operations & Institutional Intelligence',
    badge: 'Institution Admin',
    badgeColor: 'info',
    icon: Building2,
    basePath: '/institution',
    primaryNav: [
      { id: 'overview', label: 'Academic Dashboard', path: '/institution', icon: LayoutDashboard },
      { id: 'departments', label: 'Departments & Faculties', path: '/institution/departments', icon: Layers },
      { id: 'courses', label: 'Courses & Programs', path: '/institution/courses', icon: BookOpen },
      { id: 'faculty', label: 'Faculty & Teachers', path: '/institution/faculty', icon: Users },
      { id: 'students', label: 'Student Directory', path: '/institution/students', icon: GraduationCap },
      { id: 'attendance', label: 'Attendance Compliance', path: '/institution/attendance', icon: CheckCircle },
      { id: 'reports', label: 'Institutional Reports', path: '/institution/reports', icon: FileText },
    ],
    secondaryNav: [
      { id: 'settings', label: 'Campus Settings', path: '/institution/settings', icon: Settings },
    ],
  },

  teacher: {
    type: 'teacher',
    title: 'Faculty Cockpit',
    subtitle: 'Classroom Productivity & Attendance Sessions',
    badge: 'Teacher Portal',
    badgeColor: 'success',
    icon: GraduationCap,
    basePath: '/teacher',
    quickAction: {
      label: 'Launch Session',
      actionId: 'launch-session',
      targetPath: '/teacher/sessions',
      icon: QrCode,
    },
    primaryNav: [
      { id: 'overview', label: 'Teaching Cockpit', path: '/teacher', icon: LayoutDashboard },
      { id: 'sessions', label: 'Live Attendance', path: '/teacher/sessions', icon: Clock, badge: '1 Live' },
      { id: 'classes', label: 'My Classes & Courses', path: '/teacher/classes', icon: BookOpen },
      { id: 'roster', label: 'Student Rosters', path: '/teacher/roster', icon: Users },
      { id: 'history', label: 'Session History', path: '/teacher/history', icon: Calendar },
    ],
  },

  student: {
    type: 'student',
    title: 'Student Portal',
    subtitle: 'Personal Academic Standing & Check-in',
    badge: 'Student Portal',
    badgeColor: 'warning',
    icon: UserCheck,
    basePath: '/student',
    quickAction: {
      label: 'Check In Now',
      actionId: 'check-in',
      targetPath: '/student',
      icon: QrCode,
    },
    primaryNav: [
      { id: 'overview', label: 'My Attendance', path: '/student', icon: LayoutDashboard },
      { id: 'classes', label: 'Course Progress', path: '/student/courses', icon: BookOpen },
      { id: 'history', label: 'Attendance History', path: '/student/history', icon: Calendar },
      { id: 'disputes', label: 'Correction Requests', path: '/student/corrections', icon: AlertTriangle },
    ],
  },
};
