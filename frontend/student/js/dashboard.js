let attendanceChartInstance = null;
let subjectChartInstance = null;
let distributionChartInstance = null;
let weeklyChartInstance = null;
let allAttendanceRecords = []; // Store records globally for filtering
let activeSessions = []; // Store active sessions for geo-verification

// Initialize user data
const API = 'http://localhost:5000/api';
const token = localStorage.getItem('smartai_token');
const userRole = localStorage.getItem('smartai_role');

if (!token || userRole !== 'student') {
    window.location.href = '../login.html';
}

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Set initial simple nav info
    const nameStr = localStorage.getItem('smartai_name') || 'Student';
    const initials = nameStr.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

    const elNavName = document.getElementById('navName');
    const elNavInit = document.getElementById('navInitials');
    const elProfInit = document.getElementById('profileFormInitials');

    if (elNavName) elNavName.textContent = nameStr;
    if (elNavInit) elNavInit.textContent = initials;
    if (elProfInit) elProfInit.textContent = initials;

    // Switch to intended page or default
    const initialPage = window.location.hash.replace('#', '') || 'overview';
    switchPage(initialPage);

    // Fetch full profile info
    await loadUserProfile();
    await loadDashboardData();
    await loadAttendanceRecords();
    await loadActiveSessions();

    // Event listeners for attendance filters
    document.getElementById('searchInput').addEventListener('input', renderAttendanceTable);
    document.getElementById('subjectFilter').addEventListener('change', renderAttendanceTable);

    // GPS auto check
    checkGPS();

    // Init Face API
    initFaceAPI();
});

// ── FACE-API.JS INITIALIZATION ──
async function initFaceAPI() {
    const API_ROOT = 'http://localhost:5000'; // Match your backend port
    const possiblePaths = [
        `${API_ROOT}/models`,   // Primary: Fetch from backend server (solves file:// issues)
        '../models',            // Relative to student/ (standard)
        '/frontend/models',     // Absolute from project root
        './models'              // Backup
    ];

    let workingPath = null;
    console.log('AI Engine: Probing for models at', window.location.href);

    for (const path of possiblePaths) {
        try {
            const testUrl = `${path}/ssd_mobilenetv1_model-weights_manifest.json`;
            const absoluteUrl = new URL(testUrl, window.location.href).href;
            console.log(`AI Engine: Checking [${path}] -> ${absoluteUrl}`);

            const check = await fetch(testUrl);
            console.log(`AI Engine: Response for ${path}: ${check.status} ${check.statusText}`);

            if (check.ok) {
                workingPath = path;
                console.log(`AI Engine: SUCCESS! Using path [${path}]`);
                break;
            }
        } catch (e) {
            console.warn(`AI Engine: Fetch failed for ${path}:`, e.message);
        }
    }

    if (!workingPath) {
        console.error('AI Engine Error: Models not found in any probed location. Please ensure the "frontend/models" folder is being served by your web server.');
        return;
    }

    try {
        await Promise.all([
            faceapi.nets.ssdMobilenetv1.loadFromUri(workingPath),
            faceapi.nets.faceLandmark68Net.loadFromUri(workingPath),
            faceapi.nets.faceRecognitionNet.loadFromUri(workingPath)
        ]);
        console.log('AI Engine: Ready (All models loaded)');
    } catch (err) {
        console.error('AI Engine Error during loading:', err);
    }
}

// ── NAVIGATION LOGIC ──
function toggleMobileMenu() {
    const sidebar = document.getElementById('mainSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar.classList.contains('-translate-x-full')) {
        sidebar.classList.remove('-translate-x-full');
        overlay.classList.remove('hidden');
    } else {
        sidebar.classList.add('-translate-x-full');
        overlay.classList.add('hidden');
    }
}

function switchPage(pageId) {
    // Hide all pages
    document.querySelectorAll('.page-section').forEach(sec => sec.classList.remove('active-page'));
    // Show target
    const target = document.getElementById(pageId);
    if (target) target.classList.add('active-page');

    // Update sidebar active states
    document.querySelectorAll('.sidebar-link[data-section]').forEach(link => {
        if (link.dataset.section === pageId) link.classList.add('active');
        else link.classList.remove('active');
    });

    document.querySelector('main').scrollTo({ top: 0, behavior: 'smooth' });

    // Close mobile menu if open
    const sidebar = document.getElementById('mainSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar && !sidebar.classList.contains('-translate-x-full') && window.innerWidth < 768) {
        toggleMobileMenu();
    }
}

window.addEventListener('hashchange', () => {
    const pageId = window.location.hash.replace('#', '') || 'overview';
    switchPage(pageId);
});

// ── API: PROFILE DATA ──
async function loadUserProfile() {
    try {
        const res = await fetch(`${API}/student/profile`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            const user = data.user;

            // Update forms
            document.getElementById('editFullName').value = user.fullName || '';
            document.getElementById('editEmail').value = user.email || '';
            document.getElementById('editPhone').value = user.phone || '';
            document.getElementById('editDept').value = user.department || '';
            document.getElementById('editSemester').value = user.semester || '';

            const elNavName = document.getElementById('navName');
            const elNavInit = document.getElementById('navInitials');
            const elProfInit = document.getElementById('profileFormInitials');
            const elNavImg = document.getElementById('navAvatarImg');
            const elProfImg = document.getElementById('profileFormImg');
            const elDispImg = document.getElementById('displayAvatarImg');
            const elDispInit = document.getElementById('displayInitials');

            if (elNavName) elNavName.textContent = user.fullName || 'Student';
            const initials = (user.fullName || 'Student').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            if (elNavInit) elNavInit.textContent = initials;
            if (elProfInit) elProfInit.textContent = initials;

            if (user.profileImage) {
                if (elNavImg) {
                    elNavImg.src = user.profileImage;
                    elNavImg.classList.remove('hidden');
                }
                if (elNavInit) elNavInit.classList.add('hidden');

                if (elProfImg) {
                    elProfImg.src = user.profileImage;
                    elProfImg.classList.remove('hidden');
                }
                if (elProfInit) elProfInit.classList.add('hidden');

                if (elDispImg) {
                    elDispImg.src = user.profileImage;
                    elDispImg.classList.remove('hidden');
                }
                if (elDispInit) elDispInit.classList.add('hidden');
            }

            // Populate Read-Only display fields
            const fields = {
                'displayFullName': user.fullName || 'Student',
                'displayEmail': user.email || '—',
                'displayPhone': user.phone || 'N/A',
                'displayDept': user.department || 'N/A'
            };

            for (const [id, val] of Object.entries(fields)) {
                const el = document.getElementById(id);
                if (el) el.textContent = val;
            }

            let semesterStr = 'N/A';
            if (user.semester) {
                const year = Math.ceil(parseInt(user.semester) / 2);
                semesterStr = `Semester ${user.semester} (Year ${year})`;
            }
            const elSem = document.getElementById('displaySemester');
            if (elSem) elSem.textContent = semesterStr;

            // Face ID badge
            const badge = document.getElementById('faceIdBadge');
            if (badge && user.faceData && user.faceData.length > 0) {
                badge.textContent = 'Enrolled \u2714';
                badge.className = 'px-2.5 py-1 rounded bg-emerald-100 text-emerald-700 text-xs font-bold uppercase tracking-wider';
            }
        }
    } catch (err) {
        console.error('Failed to load profile', err);
    }
}

// ── API: DASHBOARD STATS & CHARTS ──
async function loadDashboardData() {
    try {
        const response = await fetch(`${API}/student/dashboard`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (data.success) {
            updateDashboardWidgets(data.stats);
            renderMonthlyChart(data.monthlyTrend);
            renderSubjectChart(data.subjectDistribution);
            renderDistributionChart(data.stats);
            renderWeeklyChart(data.weeklyPattern);

            // Center text on doughnut
            document.getElementById('chartCenterText').textContent = data.stats.attendancePct + '%';
        }
    } catch (error) {
        console.error('Error loading dashboard:', error);
    }
}

function updateDashboardWidgets(stats) {
    const widgets = {
        'totalClasses': stats.totalClasses,
        'presentCount': stats.present,
        'absentCount': stats.absent,
        'attendancePct': stats.attendancePct + '%'
    };

    for (const [id, val] of Object.entries(widgets)) {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    }
}

function renderMonthlyChart(trendData) {
    const ctx = document.getElementById('attendanceChart').getContext('2d');
    if (attendanceChartInstance) attendanceChartInstance.destroy();

    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(79, 70, 229, 0.4)');
    gradient.addColorStop(1, 'rgba(79, 70, 229, 0)');

    attendanceChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: trendData.labels,
            datasets: [{
                label: 'Attendance %',
                data: trendData.data,
                borderColor: '#4F46E5',
                backgroundColor: gradient,
                borderWidth: 3,
                tension: 0.4,
                fill: true,
                pointBackgroundColor: '#ffffff',
                pointBorderColor: '#4F46E5',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false } },
                y: { min: 0, max: 100, ticks: { callback: v => v + '%' } }
            }
        }
    });
}

function renderSubjectChart(distribution) {
    const ctx = document.getElementById('subjectChart').getContext('2d');
    if (subjectChartInstance) subjectChartInstance.destroy();

    const labels = distribution.map(d => d.subject);
    const presentData = distribution.map(d => d.present);
    const absentData = distribution.map(d => d.total - d.present);

    subjectChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                { label: 'Present', data: presentData, backgroundColor: '#10B981', borderRadius: 4 },
                { label: 'Absent', data: absentData, backgroundColor: '#F43F5E', borderRadius: 4 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

function renderDistributionChart(stats) {
    const ctx = document.getElementById('distributionChart').getContext('2d');
    if (distributionChartInstance) distributionChartInstance.destroy();

    distributionChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Present', 'Absent'],
            datasets: [{
                data: [stats.present, stats.absent],
                backgroundColor: ['#10B981', '#F43F5E'],
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '75%',
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

function renderWeeklyChart(weeklyPattern) {
    const ctx = document.getElementById('weeklyChart').getContext('2d');
    if (weeklyChartInstance) weeklyChartInstance.destroy();

    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(16, 185, 129, 0.4)');
    gradient.addColorStop(1, 'rgba(16, 185, 129, 0)');

    weeklyChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: weeklyPattern.labels,
            datasets: [{
                label: 'Attendance %',
                data: weeklyPattern.data,
                borderColor: '#10B981',
                backgroundColor: gradient,
                borderWidth: 2,
                tension: 0.4,
                fill: true,
                pointRadius: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { min: 0, max: 100 } }
        }
    });
}

// ── API: ATTENDANCE RECORDS ──
async function loadActiveSessions() {
    try {
        const res = await fetch(`${API}/student/active-sessions`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            activeSessions = data.sessions;
            updateAttendanceSubjectSync();
        }
    } catch (err) {
        console.error('Error loading active sessions:', err);
    }
}

function updateAttendanceSubjectSync() {
    const subjectSelect = document.getElementById('attendanceSubject');
    if (!subjectSelect) return;
    
    // Clear and re-populate based on active sessions
    if (activeSessions.length > 0) {
        subjectSelect.innerHTML = activeSessions.map(s => `<option value="${s.subject}">${s.subject} (Live)</option>`).join('');
        // Enable GPS check if session is selected
        document.getElementById('gpsStatusText').textContent = 'Live session detected. Verify location.';
    } else {
        subjectSelect.innerHTML = '<option value="">No active sessions...</option>';
        document.getElementById('gpsStatusText').textContent = 'Wait for teacher to start attendance.';
    }
}

async function loadAttendanceRecords() {
    try {
        const res = await fetch(`${API}/student/attendance-history`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();

        if (data.success) {
            allAttendanceRecords = data.data.map(r => ({
                date: new Date(r.createdAt).toLocaleDateString('en-CA'), // YYYY-MM-DD
                time: new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                subject: r.subject,
                status: r.status,
                method: r.method
            }));
        } else {
            console.warn('Failed to fetch attendance history, using fallback.');
        }

        // Populate the subject filter dropdown dynamically
        const filterSelect = document.getElementById('subjectFilter');
        if (filterSelect) {
            const subjects = ['all', ...new Set(allAttendanceRecords.map(r => r.subject))];
            filterSelect.innerHTML = subjects.map(s =>
                `<option value="${s}">${s === 'all' ? 'All Subjects' : s}</option>`
            ).join('');
        }

        renderAttendanceTable();
    } catch (err) {
        console.error('Error loading attendance records:', err);
    }
}

function renderAttendanceTable() {
    console.log("Rendering table... records count:", allAttendanceRecords.length);
    const tbody = document.getElementById('attendanceTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const searchInput = document.getElementById('searchInput');
    const filterSelect = document.getElementById('subjectFilter');

    const searchTerm = (searchInput ? searchInput.value : "").toLowerCase();
    const subjectFilter = filterSelect ? filterSelect.value : "all";

    console.log("Filters:", { searchTerm, subjectFilter });

    const filteredRecords = allAttendanceRecords.filter(r => {
        const matchesSearch = r.subject.toLowerCase().includes(searchTerm) ||
            r.date.includes(searchTerm) ||
            r.status.toLowerCase().includes(searchTerm);
        const matchesSubject = subjectFilter === 'all' || r.subject === subjectFilter;
        return matchesSearch && matchesSubject;
    });

    console.log("Filtered records count:", filteredRecords.length);

    if (filteredRecords.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="px-6 py-8 text-center text-slate-500 font-medium">No records found matching your filters.</td></tr>`;
        return;
    }

    filteredRecords.forEach(r => {
        const isPresent = r.status === 'Present';
        const badgeClass = isPresent ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700';

        const row = document.createElement('tr');
        row.className = "hover:bg-slate-50 transition border-b border-slate-100 last:border-0";
        row.innerHTML = `
                <td class="px-6 py-4 whitespace-nowrap">
                    <p class="text-sm font-medium text-slate-900">${r.date}</p>
                    <p class="text-xs text-slate-500">${r.time}</p>
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-slate-700">${r.subject}</td>
                <td class="px-6 py-4 whitespace-nowrap">
                    <span class="px-2.5 py-1 rounded inline-flex text-xs font-semibold ${badgeClass}">
                        ${r.status}
                    </span>
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-slate-500 flex items-center gap-1.5 mt-0.5">
                    ${isPresent ? '<i data-lucide="shield-check" class="w-4 h-4 text-emerald-500"></i>' : '<i data-lucide="shield-alert" class="w-4 h-4 text-slate-400"></i>'}
                    <span class="ml-1">${r.method}</span>
                </td>
        `;
        tbody.appendChild(row);
    });

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ── GPS LOGIC ──
let CLASS_LAT = parseFloat(localStorage.getItem('smartai_class_lat')) || 21.1458;
let CLASS_LNG = parseFloat(localStorage.getItem('smartai_class_lng')) || 79.0882;
const RADIUS_M = 100;

function calibrateClassroom() {
    if (!navigator.geolocation) {
        alert("Geolocation not supported");
        return;
    }

    const btn = event.currentTarget;
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i data-lucide="loader" class="w-4 h-4 animate-spin"></i> Calibrating...';
    btn.disabled = true;

    navigator.geolocation.getCurrentPosition(pos => {
        CLASS_LAT = pos.coords.latitude;
        CLASS_LNG = pos.coords.longitude;
        localStorage.setItem('smartai_class_lat', CLASS_LAT);
        localStorage.setItem('smartai_class_lng', CLASS_LNG);

        btn.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i> Calibrated!';
        btn.classList.replace('bg-white', 'bg-emerald-50');
        btn.classList.replace('text-indigo-600', 'text-emerald-600');

        setTimeout(() => {
            btn.innerHTML = originalText;
            btn.classList.replace('bg-emerald-50', 'bg-white');
            btn.classList.replace('text-emerald-600', 'text-indigo-600');
            btn.disabled = false;
            checkGPS(); // Re-check immediately
        }, 2000);
    }, err => {
        alert("Calibration failed: " + err.message);
        btn.innerHTML = originalText;
        btn.disabled = false;
    }, { enableHighAccuracy: true });
}

function haversineDistance(lat1, lng1, lat2, lng2) {
    const R = 6371000, toRad = x => x * Math.PI / 180;
    const a = Math.sin(toRad(lat2 - lat1) / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function checkGPS() {
    const ring = document.getElementById('gpsRing');
    const statusText = document.getElementById('gpsStatusText');
    const details = document.getElementById('gpsDetails');
    const markBtn = document.getElementById('markBtn');
    const step2Container = document.getElementById('step2Container');
    const step2Num = document.getElementById('step2Num');
    const step2Bar = document.getElementById('step2Bar');
    const subject = document.getElementById('attendanceSubject').value;

    if (!subject) {
        statusText.textContent = 'Select subject first';
        return;
    }

    const session = activeSessions.find(s => s.subject === subject);
    if (!session) {
        statusText.textContent = 'No active session';
        details.textContent = 'Wait for teacher to start attendance';
        ring.className = 'w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 shrink-0';
        ring.innerHTML = '<i data-lucide="alert-circle" class="w-5 h-5"></i>';
        markBtn.disabled = true;
        lucide.createIcons();
        return;
    }

    statusText.textContent = 'Locating...';
    ring.className = 'w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-500 shrink-0 pulse';
    ring.innerHTML = '<i data-lucide="loader" class="w-5 h-5 animate-spin"></i>';
    lucide.createIcons();

    if (!navigator.geolocation) {
        statusText.textContent = 'GPS not supported';
        return;
    }

    navigator.geolocation.getCurrentPosition(pos => {
        const { latitude, longitude, accuracy } = pos.coords;
        const dist = haversineDistance(latitude, longitude, session.location.lat, session.location.lng);
        const inside = dist <= (session.radius || RADIUS_M);

        details.textContent = `Distance: ${dist.toFixed(0)}m (Accuracy: ±${accuracy.toFixed(0)}m)`;

        if (inside) {
            ring.className = 'w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0';
            ring.innerHTML = '<i data-lucide="check" class="w-5 h-5"></i>';
            statusText.textContent = `Verified inside classroom`;
            statusText.className = 'text-sm font-semibold text-emerald-600';

            // Enable next step
            markBtn.disabled = false;
            document.getElementById('markHint').textContent = 'Location verified. You can now scan your face.';
            step2Container.classList.remove('opacity-60');
            step2Num.classList.replace('bg-slate-100', 'bg-indigo-50');
            step2Num.classList.replace('text-slate-400', 'text-indigo-600');
            step2Bar.classList.replace('bg-slate-200', 'bg-indigo-500');
        } else {
            ring.className = 'w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-500 shrink-0';
            ring.innerHTML = '<i data-lucide="x" class="w-5 h-5"></i>';
            statusText.textContent = `Outside allowed area`;
            statusText.className = 'text-sm font-semibold text-rose-500';
            markBtn.disabled = true;
            document.getElementById('markHint').textContent = `Move ${dist.toFixed(0)}m closer to teacher.`;
        }
        lucide.createIcons();
    }, err => {
        ring.className = 'w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 shrink-0';
        ring.innerHTML = '<i data-lucide="map-pin" class="w-5 h-5"></i>';
        statusText.textContent = 'Location denied or failed';
        details.textContent = 'Allow location access to proceed';
        lucide.createIcons();
    }, { enableHighAccuracy: true, timeout: 10000 });
}

// ── FACE UI LOGIC ──
let scanStream = null;
function openFaceModal() {
    document.getElementById('faceScanModal').classList.add('open');
    navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
        scanStream = stream;
        document.getElementById('scanVideo').srcObject = stream;
    });
}
function closeFaceModal() {
    document.getElementById('faceScanModal').classList.remove('open');
    if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
    document.getElementById('scanOverlay').classList.add('hidden');
    document.getElementById('successIcon').classList.remove('scale-100');
    document.getElementById('scanMsg').textContent = '';
    const btn = document.getElementById('verifyBtn');
    btn.disabled = false;
    btn.textContent = 'Analyze Face';
}
async function verifyAndMark() {
    const msg = document.getElementById('scanMsg');
    const btn = document.getElementById('verifyBtn');
    const video = document.getElementById('scanVideo');

    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="w-4 h-4 animate-spin"></i> Analyzing Face...';
    lucide.createIcons();

    try {
        // Detect face and descriptor
        const detection = await faceapi.detectSingleFace(video)
            .withFaceLandmarks()
            .withFaceDescriptor();

        if (!detection) {
            msg.textContent = 'No face detected. Please look directly at the camera.';
            msg.className = 'text-center text-xs mt-3 font-medium text-rose-500';
            btn.disabled = false;
            btn.textContent = 'Analyze Face';
            return;
        }

        // Get stored descriptor from user profile (assuming it's loaded)
        // For now, we'll fetch profile again to be sure or use cached
        const res = await fetch(`${API}/student/profile`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const profileData = await res.json();

        if (!profileData.success || !profileData.user.faceData || profileData.user.faceData.length === 0) {
            msg.textContent = 'You haven\'t enrolled your face yet. Please do so in Profile settings.';
            msg.className = 'text-center text-xs mt-3 font-medium text-rose-500';
            btn.disabled = false;
            btn.textContent = 'Analyze Face';
            return;
        }

        const storedDescriptor = new Float32Array(profileData.user.faceData);
        const distance = faceapi.euclideanDistance(detection.descriptor, storedDescriptor);

        // Threshold for match (typically 0.6 for ssdMobilenetv1)
        const threshold = 0.5;
        console.log('Face verification distance:', distance);

        if (distance < threshold) {
            document.getElementById('scanOverlay').classList.remove('hidden');
            setTimeout(() => document.getElementById('successIcon').classList.add('scale-100'), 50);

            msg.textContent = 'Identity Verified!';
            msg.className = 'text-center text-xs mt-3 font-semibold text-emerald-600';
            btn.textContent = 'Recording Attendance...';

            // Get selected subject and active session
            const subject = document.getElementById('attendanceSubject').value;
            const session = activeSessions.find(s => s.subject === subject);

            // Mark attendance in database
            const markRes = await fetch(`${API}/student/mark-attendance`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({
                    subject,
                    confidenceScore: 1 - distance,
                    method: 'Face + GPS',
                    sessionId: session ? session._id : null
                })
            });

            const markData = await markRes.json();
            if (markData.success) {
                btn.textContent = 'Marked Present';
                // Refresh records table
                await loadAttendanceRecords();
                setTimeout(closeFaceModal, 2500);
            } else {
                msg.textContent = markData.message || 'Failed to record attendance.';
                msg.className = 'text-center text-xs mt-3 font-medium text-rose-500';
                btn.disabled = false;
                btn.textContent = 'Retry Saving';
            }
        } else {
            msg.textContent = 'Face verification failed. Are you sure it\'s you?';
            msg.className = 'text-center text-xs mt-3 font-medium text-rose-500';
            btn.disabled = false;
            btn.textContent = 'Retry Verification';
        }
    } catch (err) {
        console.error('Verification error:', err);
        msg.textContent = 'Error during face analysis.';
        btn.disabled = false;
        btn.textContent = 'Analyze Face';
    }
}

// ── ENROLL CAMERA LOGIC ──
let enrollStream = null;
function startEnrollCamera() {
    const video = document.getElementById('enrollVideo');
    document.getElementById('enrollPlaceholder').style.display = 'none';
    navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
        enrollStream = stream;
        video.srcObject = stream;
        document.getElementById('captureBtn').disabled = false;
        document.getElementById('enrollMsg').textContent = 'Camera ready. Position face clearly.';
    }).catch(() => {
        document.getElementById('enrollMsg').textContent = 'Camera access denied.';
    });
}

async function captureAndEnroll() {
    const video = document.getElementById('enrollVideo');
    const msg = document.getElementById('enrollMsg');
    const btn = document.getElementById('captureBtn');

    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="w-4 h-4 animate-spin"></i> Extracting Features...';
    lucide.createIcons();

    try {
        // Detect face and extract descriptor
        const detection = await faceapi.detectSingleFace(video)
            .withFaceLandmarks()
            .withFaceDescriptor();

        if (!detection) {
            msg.textContent = 'No face detected. Please ensure your face is clearly visible.';
            msg.className = 'text-center text-xs mt-3 font-medium text-rose-500';
            btn.disabled = false;
            btn.textContent = 'Extract & Save Face';
            return;
        }

        // Convert Float32Array to regular array for JSON serialization
        const descriptor = Array.from(detection.descriptor);

        btn.innerHTML = '<i data-lucide="loader" class="w-4 h-4 animate-spin"></i> Saving to Secure Cloud...';

        const res = await fetch(`${API}/auth/enroll-face`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ faceData: descriptor })
        });

        const data = await res.json();
        if (data.success) {
            msg.textContent = 'Face fingerprint saved successfully!';
            msg.className = 'text-center text-xs mt-3 font-semibold text-emerald-600';
            const badge = document.getElementById('faceIdBadge');
            badge.textContent = 'Enrolled \u2714';
            badge.className = 'px-2.5 py-1 rounded bg-emerald-100 text-emerald-700 text-xs font-bold uppercase tracking-wider';

            // Update enrollment status in main view
            await loadUserProfile();

            setTimeout(() => {
                if (enrollStream) enrollStream.getTracks().forEach(t => t.stop());
                document.getElementById('enrollPlaceholder').style.display = 'flex';
            }, 2000);
        } else {
            msg.textContent = data.message || 'Failed to save enrollment.';
            msg.className = 'text-center text-xs mt-3 font-medium text-rose-500';
        }
    } catch (err) {
        console.error('Enrollment error:', err);
        msg.textContent = 'Error connecting to server or processing face.';
    } finally {
        btn.innerHTML = '<i data-lucide="scan" class="w-4 h-4"></i> Extract & Save Face';
        btn.disabled = false;
        lucide.createIcons();
    }
}

// ── PROFILE UPDATE & DISPLAY LOGIC ──
function toggleProfileEditMode(showEdit) {
    const displayContainer = document.getElementById('profileDisplayContainer');
    const editContainer = document.getElementById('profileEditContainer');

    if (showEdit) {
        displayContainer.classList.add('hidden');
        editContainer.classList.remove('hidden');
    } else {
        editContainer.classList.add('hidden');
        displayContainer.classList.remove('hidden');
    }
}

document.getElementById('profileImageUpload').addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (file) {
        if (file.size > 1024 * 1024) return alert("Image must be smaller than 1MB");
        const reader = new FileReader();
        reader.onload = function (evt) {
            document.getElementById('profileFormImg').src = evt.target.result;
            document.getElementById('profileFormImg').classList.remove('hidden');
            document.getElementById('profileFormInitials').classList.add('hidden');
        };
        reader.readAsDataURL(file);
    }
});

function removeProfileImage() {
    document.getElementById('profileFormImg').src = '';
    document.getElementById('profileFormImg').classList.add('hidden');
    document.getElementById('profileFormInitials').classList.remove('hidden');
    document.getElementById('profileImageUpload').value = '';
}

document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('saveProfileBtn');
    const msg = document.getElementById('profileUpdateMsg');

    btn.disabled = true;
    btn.textContent = 'Saving...';

    const body = {
        fullName: document.getElementById('editFullName').value,
        phone: document.getElementById('editPhone').value,
        department: document.getElementById('editDept').value,
        semester: document.getElementById('editSemester').value,
        profileImage: document.getElementById('profileFormImg').src
    };

    if (body.profileImage.startsWith('http') || window.location.href.startsWith('http') && body.profileImage.includes(window.location.host)) {
        // If image wasn't changed (still same source)
        delete body.profileImage;
    } else if (!document.getElementById('profileFormImg').src || document.getElementById('profileFormImg').classList.contains('hidden')) {
        body.profileImage = '';
    }

    try {
        const res = await fetch(`${API}/student/profile`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(body)
        });
        const data = await res.json();

        if (data.success) {
            msg.textContent = 'Profile updated successfully!';
            msg.className = 'text-sm font-semibold text-emerald-600 mr-auto';

            // Sync UI
            document.getElementById('navName').textContent = data.user.fullName;
            const navAvatarImg = document.getElementById('navAvatarImg');
            const navInitials = document.getElementById('navInitials');
            
            if (data.user.profileImage) {
                if (navAvatarImg) {
                    navAvatarImg.src = data.user.profileImage;
                    navAvatarImg.classList.remove('hidden');
                }
                if (navInitials) navInitials.classList.add('hidden');
            } else {
                if (navAvatarImg) navAvatarImg.classList.add('hidden');
                if (navInitials) {
                    navInitials.classList.remove('hidden');
                    const inits = data.user.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                    navInitials.textContent = inits;
                }
            }

            // Sync display section too
            await loadUserProfile();

            // Switch back to view mode after a short delay
            setTimeout(() => {
                msg.textContent = '';
                toggleProfileEditMode(false);
                btn.textContent = 'Save Changes';
                btn.disabled = false;
            }, 1000);
        } else {
            msg.textContent = data.message || 'Error updating profile';
            msg.className = 'text-sm font-semibold text-rose-500 mr-auto';
            btn.textContent = 'Save Changes';
            btn.disabled = false;
        }
    } catch (err) {
        msg.textContent = 'Connection error';
        msg.className = 'text-sm font-semibold text-rose-500 mr-auto';
        btn.textContent = 'Save Changes';
        btn.disabled = false;
    }
});

// ── CHARTS TOGGLE ──
function toggleCharts() {
    const val = document.getElementById('chartSelector').value;
    document.querySelectorAll('.chart-container-group').forEach(grp => {
        grp.classList.remove('active');
    });
    document.getElementById(`chartGroup-${val}`).classList.add('active');
}

// ── REPORT DOWNLOADING ──
async function downloadReport() {
    if (typeof html2pdf === 'undefined') {
        alert('PDF library is not loaded. Please wait a moment and try again.');
        return;
    }

    const element = document.getElementById('overview');
    if (!element) return;

    // Show loading state on button
    const downloadBtn = document.querySelector('button[onclick="downloadReport()"]');
    const originalBtnText = downloadBtn ? downloadBtn.innerHTML : '';
    if (downloadBtn) {
        downloadBtn.disabled = true;
        downloadBtn.innerHTML = '<i class="w-4 h-4 animate-spin mr-2" data-lucide="loader-2"></i> Generating...';
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }

    try {
        // 1. Identify all chart groups
        const groups = document.querySelectorAll('.chart-container-group');

        // 2. Save current visibility state and force 'display: grid'
        // This is key: html2canvas needs elements to be visible (not display:none) 
        // to calculate dimensions and draw canvases correctly.
        const originalStates = [];
        groups.forEach(g => {
            originalStates.push({
                el: g,
                display: g.style.display,
                isActive: g.classList.contains('active')
            });
            // Force visible as grid
            g.style.display = 'grid';
            g.classList.add('active');
        });

        // 3. Wait a tiny bit for the browser to reflow layout and Chart.js to react
        await new Promise(resolve => setTimeout(resolve, 100));

        // 4. Configure PDF options
        const opt = {
            margin: [10, 10],
            filename: `Attendance_Report_${new Date().toISOString().slice(0, 10)}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: {
                scale: 2,
                useCORS: true,
                logging: false,
                letterRendering: true,
                backgroundColor: '#ffffff'
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
        };

        // 5. Generate and Save PDF
        // We hide the button in the capture by setting its opacity or similar if needed, 
        // but often it's easier to just ignore it if it doesn't clutter.
        if (downloadBtn) downloadBtn.style.visibility = 'hidden';

        await html2pdf().from(element).set(opt).save();

        if (downloadBtn) downloadBtn.style.visibility = 'visible';

        // 6. Restore original visibility
        originalStates.forEach(state => {
            state.el.style.display = state.display;
            if (!state.isActive) {
                state.el.classList.remove('active');
            }
        });

    } catch (err) {
        console.error("PDF Final Error:", err);
        alert("Report generation failed. Please ensure all charts are finished loading.");
    } finally {
        if (downloadBtn) {
            downloadBtn.disabled = false;
            downloadBtn.innerHTML = originalBtnText;
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }
    }
}

function downloadAttendanceCSV() {
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    const subjectFilter = document.getElementById('subjectFilter').value;

    const filteredRecords = allAttendanceRecords.filter(r => {
        const matchesSearch = r.subject.toLowerCase().includes(searchTerm) || r.date.includes(searchTerm) || r.status.toLowerCase().includes(searchTerm);
        const matchesSubject = subjectFilter === 'all' || r.subject === subjectFilter;
        return matchesSearch && matchesSubject;
    });

    if (filteredRecords.length === 0) {
        alert("No records to export!");
        return;
    }

    // Build CSV safely
    const headers = ["Date", "Time", "Subject", "Status", "Verification Method"];
    const rows = filteredRecords.map(r => [
        r.date,
        r.time,
        `"${r.subject.replace(/"/g, '""')}"`,
        r.status,
        `"${r.method.replace(/"/g, '""')}"`
    ].join(','));

    const csvData = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Attendance_Records_${new Date().toISOString().slice(0, 10)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function logout() {
    localStorage.clear();
    window.location.replace('../login.html');
}

// Prevent back-button from showing dashboard after logout
window.addEventListener('pageshow', (event) => {
    if (event.persisted || (window.performance && window.performance.navigation.type === 2)) {
        // Force check auth if page is loaded from cache/back-button
        const checkToken = localStorage.getItem('smartai_token');
        if (!checkToken) window.location.replace('../login.html');
    }
});
