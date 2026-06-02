// SmartAI Admin Portal Common JS

// ── Auth Guard ───────────────────────────────────────────────
const adminToken = localStorage.getItem('smartai_admin_token');
const adminRole = localStorage.getItem('smartai_admin_role');

if (!adminToken || adminRole !== 'admin') {
    localStorage.removeItem('smartai_admin_token');
    localStorage.removeItem('smartai_admin_role');
    localStorage.removeItem('smartai_admin_name');
    localStorage.removeItem('smartai_admin_email');
    window.location.replace('../admin-login.html');
}

// ── Logout Handler ───────────────────────────────────────────
function logoutAdmin() {
    localStorage.removeItem('smartai_admin_token');
    localStorage.removeItem('smartai_admin_role');
    localStorage.removeItem('smartai_admin_name');
    localStorage.removeItem('smartai_admin_email');
    window.location.replace('../admin-login.html');
}
window.logoutAdmin = logoutAdmin;

// ── Mobile Menu Handler ──────────────────────────────────────
function toggleMobileMenu() {
    const sidebar = document.getElementById('mainSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.toggle('-translate-x-full');
    if (overlay) overlay.classList.toggle('hidden');
}
window.toggleMobileMenu = toggleMobileMenu;

// ── Dynamic Layout Injection ──────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    // 1. Inject Sidebar
    const sidebarContainer = document.getElementById('sidebar-container');
    if (sidebarContainer) {
        sidebarContainer.innerHTML = `
            <aside id="mainSidebar" class="sidebar flex-col flex absolute inset-y-0 left-0 transform -translate-x-full md:relative md:translate-x-0 transition duration-200 ease-in-out z-50 shrink-0 h-full overflow-y-auto bg-gradient-to-b from-slate-900 to-indigo-950 text-white/70 border-r border-slate-800">
                <div class="px-6 py-6 border-b border-slate-800 mb-4 flex items-center justify-between">
                    <a href="dashboard.html" class="flex items-center gap-3 no-underline text-white group">
                        <div class="w-[34px] h-[34px] bg-gradient-to-br from-indigo-600 to-indigo-400 rounded-lg flex items-center justify-center text-[1rem] shadow-lg text-white font-bold">
                            🧠
                        </div>
                        <span class="text-white text-xl font-extrabold tracking-tight">SmartAI <span class="text-[10px] text-indigo-400 font-bold tracking-widest uppercase block -mt-1">Admin</span></span>
                    </a>
                </div>

                <nav class="flex-1">
                    <a href="dashboard.html" class="sidebar-link" id="nav-dashboard"><i data-lucide="layout-dashboard"></i> Dashboard</a>
                    
                    <p class="px-6 text-slate-500 text-[10px] font-black uppercase tracking-wider mt-4 mb-1">User Management</p>
                    <a href="students.html" class="sidebar-link" id="nav-students"><i data-lucide="users"></i> Students</a>
                    <a href="teachers.html" class="sidebar-link" id="nav-teachers"><i data-lucide="graduation-cap"></i> Teachers</a>
                    
                    <p class="px-6 text-slate-500 text-[10px] font-black uppercase tracking-wider mt-4 mb-1">Core</p>
                    <a href="attendance.html" class="sidebar-link" id="nav-attendance"><i data-lucide="calendar-check-2"></i> Attendance</a>
                    <a href="sessions.html" class="sidebar-link" id="nav-sessions"><i data-lucide="video"></i> Sessions</a>
                    <a href="departments.html" class="sidebar-link" id="nav-departments"><i data-lucide="building-2"></i> Departments</a>
                    <a href="subjects.html" class="sidebar-link" id="nav-subjects"><i data-lucide="book-open"></i> Subjects</a>
                    <a href="face-management.html" class="sidebar-link" id="nav-face-management"><i data-lucide="scan-face"></i> Face Management</a>
                    
                    <p class="px-6 text-slate-500 text-[10px] font-black uppercase tracking-wider mt-4 mb-1">Intelligence & Comm</p>
                    <a href="analytics.html" class="sidebar-link" id="nav-analytics"><i data-lucide="bar-chart-3"></i> Analytics</a>
                    <a href="reports.html" class="sidebar-link" id="nav-reports"><i data-lucide="file-text"></i> Reports</a>
                    <a href="notifications.html" class="sidebar-link" id="nav-notifications"><i data-lucide="bell"></i> Notifications</a>
                    <a href="audit-logs.html" class="sidebar-link" id="nav-audit-logs"><i data-lucide="shield-alert"></i> Audit Logs</a>
                    
                    <p class="px-6 text-slate-500 text-[10px] font-black uppercase tracking-wider mt-4 mb-1">Account & Settings</p>
                    <a href="settings.html" class="sidebar-link" id="nav-settings"><i data-lucide="settings"></i> Settings</a>
                    <a href="profile.html" class="sidebar-link" id="nav-profile"><i data-lucide="user-cog"></i> Profile</a>
                    <button onclick="logoutAdmin()" class="sidebar-link w-[calc(100%-32px)] text-left hover:bg-rose-950/20 hover:text-rose-400 transition" id="nav-logout"><i data-lucide="log-out"></i> Logout</button>
                </nav>
            </aside>
        `;
    }

    // 2. Inject Header
    const headerContainer = document.getElementById('header-container');
    if (headerContainer) {
        headerContainer.innerHTML = `
            <header class="h-16 bg-white border-b border-slate-200 shrink-0 flex items-center justify-between px-6 lg:px-8 z-20 shadow-sm">
                <div class="flex items-center gap-4">
                    <button onclick="toggleMobileMenu()" class="md:hidden text-slate-500 hover:text-slate-700">
                        <i data-lucide="menu"></i>
                    </button>
                    <div class="hidden md:block">
                        <span class="text-sm text-slate-500" id="currentDateDisplay">--</span>
                    </div>
                </div>

                <div class="flex items-center gap-5">
                    <div class="h-6 w-px bg-slate-200"></div>

                    <div class="relative group cursor-pointer flex items-center gap-3">
                        <div class="text-right hidden sm:block">
                            <p class="text-sm font-semibold text-slate-700 leading-tight" id="adminName">Admin User</p>
                            <p class="text-[9px] text-indigo-600 font-bold uppercase tracking-widest">Administrator</p>
                        </div>
                        <div class="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-bold text-sm shadow-sm overflow-hidden" id="adminAvatar">
                            A
                        </div>
                        <i data-lucide="chevron-down" class="w-4 h-4 text-slate-400"></i>

                        <div class="absolute top-full right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-100 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all transform origin-top-right z-50 py-1">
                            <a href="settings.html" class="block px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-indigo-600 flex items-center gap-2">
                                <i data-lucide="settings" class="w-4 h-4"></i> Settings
                            </a>
                            <button onclick="logoutAdmin()" class="w-full text-left px-4 py-2 text-sm text-rose-500 hover:bg-rose-50 font-medium flex items-center gap-2">
                                <i data-lucide="log-out" class="w-4 h-4"></i> Sign out
                            </button>
                        </div>
                    </div>
                </div>
            </header>
        `;
    }

    // 3. Set Current Date Display
    const dateEl = document.getElementById('currentDateDisplay');
    if (dateEl) {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        dateEl.textContent = new Date().toLocaleDateString('en-US', options);
    }

    // 4. Load Admin Info from LocalStorage
    const adminName = localStorage.getItem('smartai_admin_name') || 'Administrator';
    const nameEls = document.querySelectorAll('#adminName');
    nameEls.forEach(el => el.textContent = adminName);

    const avatarEl = document.getElementById('adminAvatar');
    if (avatarEl) {
        avatarEl.textContent = adminName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
    }

    // 5. Set Active Class on Current Sidebar Link
    const currentFile = window.location.pathname.split('/').pop() || 'dashboard.html';
    const activeLinkId = 'nav-' + currentFile.replace('.html', '');
    const activeLink = document.getElementById(activeLinkId);
    if (activeLink) {
        activeLink.classList.add('active');
    }

    // 6. Initialize Lucide Icons
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
});
