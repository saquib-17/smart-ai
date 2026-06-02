const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

let allSessions = [];

document.addEventListener('DOMContentLoaded', () => {
    loadSessions();
});

async function loadSessions() {
    try {
        const res = await fetch(`${API}/sessions`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            allSessions = data.sessions;
            renderSessions(allSessions);
        }
    } catch (err) {
        console.error('Failed to load attendance sessions:', err);
    }
}

function renderSessions(sessions) {
    const tbody = document.getElementById('sessionTableBody');
    if (!sessions || sessions.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="px-6 py-12 text-center text-slate-400">
                    <div class="flex flex-col items-center justify-center gap-2">
                        <i data-lucide="video-off" class="w-10 h-10 text-slate-300"></i>
                        <p class="font-bold text-slate-500">No Session Logs Found</p>
                    </div>
                </td>
            </tr>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    tbody.innerHTML = sessions.map(s => {
        const teacherName = s.teacher ? s.teacher.fullName : 'Deleted Teacher';
        
        const startTime = new Date(s.startTime).toLocaleString();
        const endTime = new Date(s.endTime).toLocaleString();

        const statusTag = s.status === 'Active'
            ? `<span class="px-2.5 py-0.5 bg-emerald-50 text-emerald-600 rounded-full text-xs font-bold border border-emerald-100 animate-pulse">Live</span>`
            : `<span class="px-2.5 py-0.5 bg-slate-100 text-slate-400 rounded-full text-xs font-semibold">Ended</span>`;

        const forceEndBtn = s.status === 'Active'
            ? `<button onclick="endSession('${s._id}')" class="text-xs px-2.5 py-1 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100 font-bold border border-amber-100 transition">Force Close</button>`
            : '';

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-6 py-4 font-bold text-slate-800">${s.subject}</td>
                <td class="px-6 py-4 text-slate-500 font-semibold">${teacherName}</td>
                <td class="px-6 py-4 text-center text-slate-600 font-bold">${s.radius || 35}m</td>
                <td class="px-6 py-4 text-slate-500 font-medium text-xs">${startTime}</td>
                <td class="px-6 py-4 text-slate-500 font-medium text-xs">${endTime}</td>
                <td class="px-6 py-4 text-center">${statusTag}</td>
                <td class="px-6 py-4 text-right">
                    <div class="flex items-center justify-end gap-2">
                        ${forceEndBtn}
                        <button onclick="deleteSession('${s._id}')" class="p-1.5 border rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition" title="Delete Session"><i data-lucide="trash" class="w-4 h-4"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function endSession(id) {
    if (!confirm('Are you sure you want to forcibly end this class check-in session? This will immediately prevent students from checking in.')) return;
    try {
        const res = await fetch(`${API}/sessions/${id}/end`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            alert('Session closed.');
            loadSessions();
        }
    } catch (err) {
        console.error(err);
    }
}

async function deleteSession(id) {
    if (!confirm('Are you sure you want to delete this session logs? This will also purge associated attendance records recorded during this class.')) return;
    try {
        const res = await fetch(`${API}/sessions/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            loadSessions();
        }
    } catch (err) {
        console.error(err);
    }
}

window.endSession = endSession;
window.deleteSession = deleteSession;
