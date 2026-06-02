const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

document.addEventListener('DOMContentLoaded', () => {
    loadAuditLogs();
});

async function loadAuditLogs() {
    try {
        const res = await fetch(`${API}/audit-logs`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            renderAuditLogs(data.logs);
        }
    } catch (err) {
        console.error('Failed to load audit trails logs:', err);
    }
}

function renderAuditLogs(logs) {
    const tbody = document.getElementById('logsTableBody');
    if (!logs || logs.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-6 py-12 text-center text-slate-400">
                    <div class="flex flex-col items-center justify-center gap-2">
                        <i data-lucide="shield-check" class="w-10 h-10 text-slate-300"></i>
                        <p class="font-bold text-slate-500">Audit Logs Clear</p>
                    </div>
                </td>
            </tr>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    tbody.innerHTML = logs.map(l => {
        const roleTag = l.role === 'admin' 
            ? `<span class="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-bold uppercase rounded text-[9px] tracking-wider border border-indigo-100">Admin</span>`
            : l.role === 'teacher'
            ? `<span class="px-2 py-0.5 bg-blue-50 text-blue-700 font-bold uppercase rounded text-[9px] tracking-wider border border-blue-100">Faculty</span>`
            : `<span class="px-2 py-0.5 bg-slate-100 text-slate-600 font-bold uppercase rounded text-[9px] tracking-wider border border-slate-200">Student</span>`;

        const statusTag = l.status === 'success'
            ? `<span class="px-2.5 py-0.5 bg-emerald-50 text-emerald-600 rounded-full font-bold uppercase text-[9px] tracking-wider border border-emerald-100">Success</span>`
            : `<span class="px-2.5 py-0.5 bg-rose-50 text-rose-600 rounded-full font-bold uppercase text-[9px] tracking-wider border border-rose-100">Failed</span>`;

        const timestamp = new Date(l.createdAt);
        const timeStr = `${timestamp.toLocaleDateString()} ${timestamp.toLocaleTimeString()}`;

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-6 py-4 font-bold text-slate-700 select-all">${l.user}</td>
                <td class="px-6 py-4 text-center">${roleTag}</td>
                <td class="px-6 py-4 font-semibold text-slate-700">${l.action}</td>
                <td class="px-6 py-4 text-slate-500 font-medium">${timeStr}</td>
                <td class="px-6 py-4 text-center">${statusTag}</td>
                <td class="px-6 py-4 text-slate-400 font-medium">${l.details || '--'}</td>
            </tr>
        `;
    }).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}
