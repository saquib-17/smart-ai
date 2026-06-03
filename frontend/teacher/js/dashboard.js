const API = 'http://localhost:5000/api';
const token = localStorage.getItem('smartai_token');
const userRole = localStorage.getItem('smartai_role');

// Auth Guard
if (!token || userRole !== 'teacher') {
    localStorage.clear();
    window.location.replace('../login.html');
}

let activeSession = null;
let sessionInterval = null;
let currentTeacher = null;
let allStudents = [];
let selectedStudent = null;

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    if (typeof lucide !== 'undefined') lucide.createIcons();
    
    // Set current date
    const dateEl = document.getElementById('currentDateDisplay');
    if (dateEl) {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        dateEl.textContent = new Date().toLocaleDateString('en-US', options);
    }
    
    setupNavigation();
    loadProfile();
    checkActiveSession();
    loadHistory();
    loadStudentDatabase();
    
    // Forms
    const startForm = document.getElementById('startSessionForm');
    if (startForm) startForm.addEventListener('submit', handleStartSession);

    const createForm = document.getElementById('createClassForm');
    if (createForm) createForm.addEventListener('submit', handleCreateClass);
    
    const searchInput = document.getElementById('manualStudentSearch');
    if (searchInput) searchInput.addEventListener('input', handleStudentSearch);
    
    const manualMarkForm = document.getElementById('executeManualMark');
    if (manualMarkForm) manualMarkForm.addEventListener('submit', handleManualMarkSubmit);

    const profileUpdateForm = document.getElementById('profileUpdateForm');
    if (profileUpdateForm) profileUpdateForm.addEventListener('submit', handleProfileUpdate);
    
    // Set default date for manual mark
    const now = new Date();
    const dateInput = document.getElementById('manualDate');
    if (dateInput) dateInput.value = now.toISOString().slice(0, 16);
});

// Navigation logic
function setupNavigation() {
    const links = document.querySelectorAll('.sidebar-link');
    links.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const sectionId = link.getAttribute('data-section');
            if (sectionId) switchPage(sectionId);
        });
    });

    const hash = window.location.hash.replace('#', '');
    if (hash) switchPage(hash);
}

function switchPage(id) {
    const sections = document.querySelectorAll('.page-section');
    const links = document.querySelectorAll('.sidebar-link');
    
    sections.forEach(s => s.classList.remove('active-page'));
    links.forEach(l => l.classList.remove('active'));
    
    const targetSection = document.getElementById(id);
    const targetLink = document.querySelector(`[data-section="${id}"]`);
    
    if (targetSection) {
        targetSection.classList.add('active-page');
        window.location.hash = id;
    }
    if (targetLink) targetLink.classList.add('active');
    
    // Refresh data for specific views
    if (id === 'manual' || id === 'students') loadStudentDatabase();
    if (id === 'profile') loadProfile();
    if (id === 'overview') { loadProfile(); loadHistory(); }

    // Auto-close mobile menu
    const sidebar = document.getElementById('mainSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar && !sidebar.classList.contains('-translate-x-full')) {
        sidebar.classList.add('-translate-x-full');
        if (overlay) overlay.classList.add('hidden');
    }
    window.scrollTo(0, 0);
}

async function loadProfile() {
    try {
        const res = await fetch(`${API}/teacher/profile`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        
        if (data.success) {
            currentTeacher = data.user;
            
            // Header stats
            if (document.getElementById('navName')) document.getElementById('navName').textContent = data.user.fullName;
            if (document.getElementById('navInitials')) {
                const initials = data.user.fullName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
                document.getElementById('navInitials').textContent = initials;
            }
            
            // Profile Section
            if (document.getElementById('displayFullName')) document.getElementById('displayFullName').textContent = data.user.fullName;
            if (document.getElementById('displayEmail')) document.getElementById('displayEmail').textContent = data.user.email;
            if (document.getElementById('displayInitials')) {
                const initials = data.user.fullName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
                document.getElementById('displayInitials').textContent = initials;
            }
            
            const subjects = data.subjects || ['Machine Learning', 'Cloud Computing', 'Data Science'];
            if (document.getElementById('displaySubjectsCount')) document.getElementById('displaySubjectsCount').textContent = subjects.length;
            
            // Form fields
            if (document.getElementById('editFullName')) document.getElementById('editFullName').value = data.user.fullName;
            if (document.getElementById('editEmail')) document.getElementById('editEmail').value = data.user.email;

            // Session Selects
            const sessionSelect = document.getElementById('sessionSubject');
            const createSelect = document.getElementById('createClassSubject');
            const manualSelect = document.getElementById('manualSubject');
            const optHtml = subjects.map(s => `<option value="${s}">${s}</option>`).join('');
            
            if (sessionSelect) sessionSelect.innerHTML = '<option value="">Choose subject...</option>' + optHtml;
            if (createSelect) createSelect.innerHTML = '<option value="">Select a subject</option>' + optHtml;
            if (manualSelect) manualSelect.innerHTML = optHtml;
            
            if (document.getElementById('statSubjects')) document.getElementById('statSubjects').textContent = subjects.length;
            renderAnalyticsChart();
        }
    } catch (err) { }
}

function toggleProfileEditMode(isEditing) {
    const display = document.getElementById('profileDisplayCard');
    const edit = document.getElementById('profileEditCard');
    if (isEditing) {
        display.classList.add('hidden');
        edit.classList.remove('hidden');
    } else {
        display.classList.remove('hidden');
        edit.classList.add('hidden');
    }
}

async function handleProfileUpdate(e) {
    e.preventDefault();
    const fullName = document.getElementById('editFullName').value;
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    try {
        const res = await fetch(`${API}/teacher/profile`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ fullName })
        });
        const data = await res.json();
        if (data.success) {
            loadProfile();
            toggleProfileEditMode(false);
        } else {
            alert(data.message || 'Update failed');
        }
    } catch (err) { }
    finally { btn.disabled = false; btn.textContent = 'Save'; }
}

async function loadStudentDatabase() {
    try {
        const res = await fetch(`${API}/teacher/students`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            allStudents = data.students;
            if (document.getElementById('statStudents')) document.getElementById('statStudents').textContent = allStudents.length;
            renderStudentDirectory(allStudents);
        }
    } catch (err) { }
}

// Session Logic
async function handleStartSession(e) {
    e.preventDefault();
    const btn = document.getElementById('startBtn');
    const subject = document.getElementById('sessionSubject').value;
    const duration = document.getElementById('sessionDuration').value;
    const radiusEl = document.getElementById('sessionRadius');
    const radius = radiusEl ? radiusEl.value : 35;
    
    btn.disabled = true;
    btn.textContent = 'Launching...';

    navigator.geolocation.getCurrentPosition(async (pos) => {
        const location = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        try {
            const res = await fetch(`${API}/teacher/start-session`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ subject, location, duration, radius: parseInt(radius) })
            });
            const data = await res.json();
            if (data.success) {
                activeSession = data.session;
                updateSessionStatusUI(true);
            }
        } catch (err) { }
        finally { btn.disabled = false; btn.textContent = 'Launch Session'; }
    }, () => {
        alert('Location access denied. Please enable location to start class.');
        btn.disabled = false;
        btn.textContent = 'Launch Session';
    });
}

function openCreateClassModal() {
    const modal = document.getElementById('createClassModal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeCreateClassModal() {
    const modal = document.getElementById('createClassModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function handleCreateClass(e) {
    e.preventDefault();
    const btn = document.getElementById('startClassBtn');
    const subject = document.getElementById('createClassSubject').value;
    const duration = document.querySelector('input[name="duration"]:checked').value;
    const radiusEl = document.querySelector('input[name="radius"]:checked');
    const radius = radiusEl ? radiusEl.value : 35;
    const statusEl = document.getElementById('locationStatus');
    
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="animate-spin w-4 h-4"></i> Capturing Location...';
    lucide.createIcons();

    if (statusEl) {
        statusEl.innerHTML = '<div class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></div> Capturing GPS...';
    }

    navigator.geolocation.getCurrentPosition(async (pos) => {
        const payload = {
            subject,
            duration: parseInt(duration),
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            radius: parseInt(radius)
        };

        try {
            const res = await fetch(`${API}/teacher/create-class`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (data.success) {
                activeSession = data.session;
                closeCreateClassModal();
                updateSessionStatusUI(true);
                // Switch to sessions page to see live feed
                switchPage('sessions');
                alert('Class session started successfully! 🚀');
            } else {
                alert(data.message || 'Failed to create class');
            }
        } catch (err) {
            console.error(err);
            alert('Server error creating class');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i data-lucide="play"></i> Start Class Session';
            lucide.createIcons();
            if (statusEl) statusEl.innerHTML = '<div class="w-2 h-2 rounded-full bg-slate-300"></div> Geolocation: Ready';
        }
    }, (err) => {
        console.error(err);
        alert('Location access denied. Please allow GPS access to start class.');
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="play"></i> Start Class Session';
        lucide.createIcons();
        if (statusEl) statusEl.innerHTML = '<div class="w-2 h-2 rounded-full bg-rose-400"></div> Location Error';
    }, { enableHighAccuracy: true });
}

async function checkActiveSession() {
    try {
        const res = await fetch(`${API}/teacher/active-session`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success && data.session) {
            activeSession = data.session;
            updateSessionStatusUI(true, data.checkInCount);
        }
    } catch (err) { }
}

function updateSessionStatusUI(isActive, count = 0) {
    const panel = document.getElementById('activeSessionPanel');
    const startForm = document.getElementById('startSessionForm');
    const btn = document.getElementById('startBtn');
    
    if (isActive) {
        if (panel) panel.classList.remove('hidden');
        if (btn) btn.classList.add('hidden');
        if (startForm) startForm.querySelector('select').disabled = true;
        if (document.getElementById('activeSubject')) document.getElementById('activeSubject').textContent = activeSession.subject;
        if (document.getElementById('sessionCount')) document.getElementById('sessionCount').textContent = count;
        if (document.getElementById('statLive')) document.getElementById('statLive').textContent = count;
        if (document.getElementById('liveStatusTag')) document.getElementById('liveStatusTag').classList.remove('hidden');
        
        if (sessionInterval) clearInterval(sessionInterval);
        sessionInterval = setInterval(syncLiveFeed, 3000);
    } else {
        if (panel) panel.classList.add('hidden');
        if (btn) btn.classList.remove('hidden');
        if (startForm) startForm.querySelector('select').disabled = false;
        if (document.getElementById('statLive')) document.getElementById('statLive').textContent = '0';
        if (document.getElementById('liveStatusTag')) document.getElementById('liveStatusTag').classList.add('hidden');
        if (sessionInterval) clearInterval(sessionInterval);
        document.getElementById('liveFeed').innerHTML = '<p class="text-center text-slate-400 mt-20">No active session.</p>';
    }
}

async function syncLiveFeed() {
    if (!activeSession) return;
    try {
        const res = await fetch(`${API}/teacher/active-session`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success && data.session) {
            if (document.getElementById('sessionCount')) document.getElementById('sessionCount').textContent = data.checkInCount;
            if (document.getElementById('statLive')) document.getElementById('statLive').textContent = data.checkInCount;
            
            // Timer update
            const diff = new Date(activeSession.endTime) - new Date();
            if (diff <= 0) { endSession(); return; }
            const m = Math.floor(diff / 60000);
            const s = Math.floor((diff % 60000) / 1000);
            if (document.getElementById('sessionTimer')) document.getElementById('sessionTimer').textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
            
            loadHistory(); // Re-fetch logs to update live view
        }
    } catch (err) { }
}

async function endSession() {
    if (!activeSession) return;
    try {
        await fetch(`${API}/teacher/end-session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ sessionId: activeSession._id })
        });
        activeSession = null;
        updateSessionStatusUI(false);
    } catch (err) { }
}

// Manual Marking
function handleStudentSearch(e) {
    const term = e.target.value.toLowerCase();
    if (!term) { document.getElementById('studentResults').innerHTML = ''; return; }
    const results = allStudents.filter(s => s.fullName.toLowerCase().includes(term) || s.email.toLowerCase().includes(term));
    renderSearchResults(results);
}

function renderSearchResults(results) {
    const list = document.getElementById('studentResults');
    list.innerHTML = results.map(s => `
        <div onclick="selectForManual('${s._id}', '${s.fullName}', '${s.email}')" class="p-3 bg-white border rounded-xl hover:border-indigo-500 cursor-pointer flex items-center justify-between group">
            <div class="flex items-center gap-3">
                <div class="w-8 h-8 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">${s.fullName[0]}</div>
                <div><p class="text-sm font-bold text-slate-800">${s.fullName} <span class="font-normal text-slate-500">(${s.studentId || 'N/A'})</span></p><p class="text-[10px] text-slate-400">${s.email}</p></div>
            </div>
            <i data-lucide="chevron-right" class="w-4 h-4 text-slate-300 group-hover:text-indigo-500"></i>
        </div>
    `).join('');
    lucide.createIcons();
}

function selectForManual(id, name, email) {
    const student = allStudents.find(s => s._id === id);
    selectedStudent = { id, name, email, studentId: student ? student.studentId : '' };
    document.getElementById('manualMarkFormArea').classList.remove('hidden');
    document.getElementById('selectedStudentName').textContent = name;
    if (document.getElementById('selectedStudentId')) {
        document.getElementById('selectedStudentId').textContent = `(${selectedStudent.studentId || 'N/A'})`;
    }
}

async function handleManualMarkSubmit(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Saving...';
    try {
        const res = await fetch(`${API}/teacher/manual-mark`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                studentId: selectedStudent.id,
                subject: document.getElementById('manualSubject').value,
                status: document.querySelector('input[name="manualStatus"]:checked').value,
                date: new Date(document.getElementById('manualDate').value).toISOString()
            })
        });
        if ((await res.json()).success) {
            alert('Marked!');
            document.getElementById('manualMarkFormArea').classList.add('hidden');
            loadHistory();
        }
    } catch (err) { }
    finally { btn.disabled = false; btn.textContent = 'Submit'; }
}

async function loadHistory() {
    try {
        const res = await fetch(`${API}/teacher/history`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            renderHistoryTable(data.records);
            renderLiveFeedList(data.records.slice(0, 20));
            renderPastSessions(data.sessions);
            const avg = computeAverage(data.records);
            if (document.getElementById('statAvg')) document.getElementById('statAvg').textContent = `${avg}%`;
            
            renderHeatmap(data.records);
            renderAnalyticsChart(data.sessions, data.records);
        }
    } catch (err) { }
}


function renderLiveFeedList(records) {
    const list = document.getElementById('liveFeed');
    if (!list) return;
    if (!activeSession) return;
    
    // Filter records for the current active session
    const activeRecords = records.filter(r => r.session && (r.session._id ? r.session._id.toString() : r.session.toString()) === activeSession._id.toString());
    
    if (activeRecords.length === 0) {
        list.innerHTML = `
            <div class="flex flex-col items-center justify-center py-12 text-slate-400">
                <div class="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center mb-3">
                    <i data-lucide="loader" class="w-6 h-6 animate-spin text-indigo-600"></i>
                </div>
                <p class="text-sm font-bold text-slate-700">Waiting for Check-ins...</p>
                <p class="text-xs text-slate-400 mt-1">Students will appear here as they verify location and scan their face.</p>
            </div>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }
    
    list.innerHTML = activeRecords.map(r => `
        <div class="flex items-center justify-between p-4 bg-white border border-slate-100 rounded-2xl shadow-sm">
            <div class="flex items-center gap-4">
                <div class="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">${r.user.fullName[0]}</div>
                <div><p class="text-sm font-bold text-slate-800">${r.user.fullName} <span class="font-normal text-xs text-slate-500">(${r.studentId || r.user.studentId || 'N/A'})</span></p><p class="text-[10px] text-slate-400 font-medium">Verified at ${new Date(r.createdAt).toLocaleTimeString()}</p></div>
            </div>
            <div class="px-2 py-1 bg-emerald-50 text-emerald-600 rounded text-[9px] font-bold uppercase">Signal Logged</div>
        </div>
    `).join('');
}

function renderPastSessions(sessions) {
    const list = document.getElementById('pastSessionsList');
    if (!list) return;
    if (!sessions || sessions.length === 0) {
        list.innerHTML = '<p class="text-center text-slate-400 py-10">No past sessions found.</p>';
        return;
    }

    list.innerHTML = sessions.map(s => `
        <div class="p-4 flex items-center justify-between hover:bg-slate-50 transition-all">
            <div class="flex items-center gap-4">
                <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
                    <i data-lucide="calendar"></i>
                </div>
                <div>
                    <p class="text-sm font-bold text-slate-900">${s.subject}</p>
                    <p class="text-[10px] text-slate-400 font-medium">${new Date(s.startTime).toLocaleDateString()} • ${new Date(s.startTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - ${new Date(s.endTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                </div>
            </div>
            <div class="flex items-center gap-3">
                ${s.isActive ? '<span class="px-2 py-0.5 bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase rounded">Active</span>' : '<span class="px-2 py-0.5 bg-slate-100 text-slate-400 text-[10px] font-black uppercase rounded">Ended</span>'}
                <i data-lucide="chevron-right" class="w-4 h-4 text-slate-300"></i>
            </div>
        </div>
    `).join('');
    lucide.createIcons();
}

function computeAverage(records) {
    if (records.length === 0) return 0;
    return Math.round((records.filter(r => r.status === 'Present').length / records.length) * 100);
}

let chartInstance = null;
function renderAnalyticsChart(sessions = [], records = []) {
    const canvas = document.getElementById('mainChart');
    if (!canvas) return;
    if (chartInstance) chartInstance.destroy();

    const data = [0, 0, 0, 0, 0];
    if (sessions.length > 0) {
        const countsByDay = [0, 0, 0, 0, 0];
        const studentCount = allStudents.length || 1;

        sessions.forEach(session => {
            const day = new Date(session.startTime).getDay(); // 1 = Mon, ..., 5 = Fri
            if (day >= 1 && day <= 5) {
                const idx = day - 1;
                // Count records for this specific session
                const sessionRecords = records.filter(r => r.session && (r.session._id ? r.session._id.toString() : r.session.toString()) === session._id.toString());
                const pct = (sessionRecords.length / studentCount) * 100;
                data[idx] += pct;
                countsByDay[idx]++;
            }
        });

        for (let i = 0; i < 5; i++) {
            if (countsByDay[i] > 0) {
                data[i] = Math.round(data[i] / countsByDay[i]);
            }
        }
    }

    chartInstance = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
            labels: ['M', 'T', 'W', 'T', 'F'],
            datasets: [{
                data: data,
                borderColor: '#4f46e5',
                backgroundColor: 'rgba(79, 70, 229, 0.05)',
                borderWidth: 3,
                tension: 0.4,
                pointRadius: 4,
                pointBackgroundColor: '#fff',
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { display: false, beginAtZero: true, max: 100 }, x: { grid: { display: false }, ticks: { font: { weight: 'bold', size: 10 } } } }
        }
    });
}

function renderHeatmap(records) {
    const container = document.getElementById('heatmapContainer');
    if (!container) return;
    
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const counts = [0, 0, 0, 0, 0];
    
    records.forEach(r => {
        const d = new Date(r.createdAt).getDay(); // 1 = Mon, 5 = Fri
        if (d >= 1 && d <= 5) counts[d-1]++;
    });
    
    const max = Math.max(...counts) || 1;
    container.innerHTML = days.map((day, i) => `
        <div class="flex-1 flex flex-col items-center gap-4">
            <div class="w-full flex-1 flex flex-col justify-end">
                <div class="w-full bg-indigo-600 rounded-lg transition-all duration-500" style="height: ${(counts[i]/max)*100}%; min-height: 4px;"></div>
            </div>
            <span class="text-[11px] font-bold text-slate-400 capitalize">${day}</span>
        </div>
    `).join('');
}

function logout() { localStorage.clear(); window.location.replace('../login.html'); }

window.logout = logout;

async function viewStudentDetails(studentId) {
    const modal = document.getElementById('studentDetailModal');
    if (!modal) return;
    
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    
    try {
        const res = await fetch(`${API}/teacher/student-analytics/${studentId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        
        if (data.success) {
            const s = data.student;
            document.getElementById('modalStudentName').textContent = s.fullName;
            if (document.getElementById('modalStudentId')) document.getElementById('modalStudentId').textContent = `ID: ${s.studentId || 'N/A'}`;
            document.getElementById('modalStudentEmail').textContent = s.email;
            document.getElementById('modalStudentInitials').textContent = s.fullName[0];
            
            // Stats (Overall Avg, Total Present, Total Missed - Mocked slightly for realism)
            const totalPresent = data.stats.reduce((acc, curr) => acc + curr.present, 0);
            const overallAvg = data.stats.length > 0 ? Math.round(data.stats.reduce((acc, curr) => acc + curr.percent, 0) / data.stats.length) : 0;
            
            document.getElementById('modalStudentStats').innerHTML = `
                <div class="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100/50">
                    <p class="text-[10px] font-black text-indigo-400 uppercase mb-1">Attendance</p>
                    <p class="text-2xl font-bold text-indigo-700">${overallAvg}%</p>
                </div>
                <div class="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100/50">
                    <p class="text-[10px] font-black text-emerald-400 uppercase mb-1">Classes Done</p>
                    <p class="text-2xl font-bold text-emerald-700">${totalPresent}</p>
                </div>
                <div class="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <p class="text-[10px] font-black text-slate-400 uppercase mb-1">Status</p>
                    <p class="text-2xl font-bold text-slate-800">${overallAvg >= 75 ? 'Good' : 'At Risk'}</p>
                </div>
            `;
            
            
            // History
            document.getElementById('modalStudentHistory').innerHTML = data.history.map(h => `
                <tr class="hover:bg-white/50">
                    <td class="px-4 py-3 font-bold text-slate-700">${h.subject}</td>
                    <td class="px-4 py-3 text-slate-400">${new Date(h.createdAt).toLocaleDateString()}</td>
                    <td class="px-4 py-3"><span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${h.status === 'Present' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}">${h.status}</span></td>
                </tr>
            `).join('');
            
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }
    } catch (err) { }
}

function closeStudentModal() {
    const modal = document.getElementById('studentDetailModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

// Update Table Renderer to be clickable
function renderHistoryTable(records) {
    const tbody = document.getElementById('historyTableBody');
    if (!tbody) return;
    if (records.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" class="px-6 py-12 text-center text-slate-400">
                    <div class="flex flex-col items-center justify-center gap-2 py-4">
                        <i data-lucide="calendar-x" class="w-10 h-10 text-slate-300"></i>
                        <p class="font-bold text-slate-500">No Attendance Records Yet</p>
                        <p class="text-xs text-slate-400">Attendance records will be shown here once marked by students or created manually.</p>
                    </div>
                </td>
            </tr>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }
    tbody.innerHTML = records.map(r => `
        <tr class="hover:bg-slate-50 cursor-pointer group" onclick="viewStudentDetails('${r.user._id}')">
            <td class="px-6 py-4"><div class="flex items-center gap-3"><div class="w-8 h-8 rounded bg-slate-100 flex items-center justify-center text-[10px] font-bold group-hover:bg-indigo-600 group-hover:text-white transition-all">${r.user.fullName[0]}</div><div><p class="text-xs font-bold group-hover:text-indigo-600 transition-all">${r.user.fullName}</p><p class="text-[9px] text-slate-400">${r.studentId || r.user.studentId || 'N/A'}</p></div></div></td>
            <td class="px-6 py-4 text-xs font-bold text-slate-500">${r.subject}</td>
            <td class="px-6 py-4 text-[10px] font-medium text-slate-400">${new Date(r.createdAt).toLocaleString()}</td>
            <td class="px-6 py-4"><span class="px-3 py-1 rounded-full text-[9px] font-black uppercase ${r.status === 'Present' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}">${r.status}</span></td>
        </tr>
    `).join('');
}

// Update Roster Renderer to be clickable
function renderStudentDirectory(students) {
    const grid = document.getElementById('studentDatabaseGrid');
    if (!grid) return;
    if (students.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full bg-white rounded-2xl p-12 text-center border border-slate-100 shadow-sm flex flex-col items-center justify-center gap-3">
                <div class="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 mx-auto">
                    <i data-lucide="users" class="w-8 h-8"></i>
                </div>
                <h3 class="text-lg font-bold text-slate-800">No Students Joined Yet</h3>
                <p class="text-sm text-slate-400 max-w-sm mx-auto">Once students register for accounts, they will appear in this roster directory.</p>
            </div>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }
    grid.innerHTML = students.map(s => `
        <div class="stat-card flex flex-col items-center group">
            <div onclick="viewStudentDetails('${s._id}')" class="cursor-pointer flex flex-col items-center">
                <div class="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold mb-3 group-hover:bg-indigo-600 group-hover:text-white transition-all">${s.fullName[0]}</div>
                <h4 class="font-bold text-sm text-slate-800 group-hover:text-indigo-600 transition-all">${s.fullName}</h4>
                <p class="text-[10px] text-slate-500 font-bold mb-1">${s.studentId || 'N/A'}</p>
                <p class="text-[10px] text-slate-400 font-bold uppercase mb-4">${s.email.substring(0, 20)}...</p>
            </div>
            <button onclick="switchPage('manual'); selectForManual('${s._id}', '${s.fullName}', '${s.email}')" class="w-full py-2 bg-slate-50 border rounded-lg text-[10px] font-black uppercase text-slate-500 hover:bg-slate-900 hover:text-white transition-all">Manual Entry</button>
        </div>
    `).join('');
}

// Export Logic
async function exportCSV() {
    try {
        const res = await fetch(`${API}/teacher/history`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (!data.success) return;

        let csv = 'Student,Student ID,Email,Subject,Date,Time,Status\n';
        data.records.forEach(r => {
            const date = new Date(r.createdAt);
            const sid = r.studentId || r.user.studentId || 'N/A';
            csv += `${r.user.fullName},${sid},${r.user.email},${r.subject},${date.toLocaleDateString()},${date.toLocaleTimeString()},${r.status}\n`;
        });

        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.setAttribute('hidden', '');
        a.setAttribute('href', url);
        a.setAttribute('download', `Attendance_Report_${new Date().toLocaleDateString()}.csv`);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    } catch (err) { alert('Export failed'); }
}

// Globals update
window.closeStudentModal = closeStudentModal;
window.viewStudentDetails = viewStudentDetails;
window.exportCSV = exportCSV;
window.openCreateClassModal = openCreateClassModal;
window.closeCreateClassModal = closeCreateClassModal;
window.switchPage = switchPage;
window.selectForManual = selectForManual;
window.endSession = endSession;
