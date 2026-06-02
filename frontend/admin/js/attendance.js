const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

let allRecords = [];

document.addEventListener('DOMContentLoaded', () => {
    loadAttendance();

    // Event listeners
    document.getElementById('searchInput').addEventListener('input', handleFilter);
    document.getElementById('statusFilter').addEventListener('change', handleFilter);
    document.getElementById('correctionForm').addEventListener('submit', handleSaveCorrection);
});

async function loadAttendance() {
    try {
        const res = await fetch(`${API}/attendance`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            allRecords = data.records;
            renderAttendance(allRecords);
        }
    } catch (err) {
        console.error('Failed to load attendance logs:', err);
    }
}

function renderAttendance(records) {
    const tbody = document.getElementById('attendanceTableBody');
    if (!records || records.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="px-6 py-12 text-center text-slate-400">
                    <div class="flex flex-col items-center justify-center gap-2">
                        <i data-lucide="calendar-x" class="w-10 h-10 text-slate-300"></i>
                        <p class="font-bold text-slate-500">No Attendance Logs Found</p>
                    </div>
                </td>
            </tr>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    tbody.innerHTML = records.map(r => {
        const studentName = r.user ? r.user.fullName : 'Deleted Student';
        const studentEmail = r.user ? r.user.email : 'Deleted Email';
        const teacherName = r.session && r.session.teacher ? r.session.teacher.fullName : 'Teacher Manual Mark';
        const initials = studentName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
        
        const timestamp = new Date(r.createdAt);
        const dateStr = timestamp.toLocaleDateString();
        const timeStr = timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        // GPS and Face status mapping
        const isManual = r.method === 'Teacher Manual Mark' || r.method === 'Manual';
        const gpsBadge = isManual
            ? `<span class="text-xs text-slate-400 font-medium">--</span>`
            : `<span class="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded text-[10px] font-bold">PASS</span>`;
        
        const faceBadge = isManual
            ? `<span class="text-xs text-slate-400 font-medium">--</span>`
            : `<span class="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded text-[10px] font-bold">MATCHED</span>`;

        const statusTag = r.status === 'Present'
            ? `<span class="px-2.5 py-0.5 bg-emerald-50 text-emerald-600 rounded-full text-xs font-bold border border-emerald-100">Present</span>`
            : `<span class="px-2.5 py-0.5 bg-rose-50 text-rose-600 rounded-full text-xs font-bold border border-rose-100">Absent</span>`;

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-6 py-4">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-sm">
                            ${initials}
                        </div>
                        <div>
                            <p class="font-bold text-slate-800 leading-tight">${studentName}</p>
                            <p class="text-[10px] text-slate-400 font-medium mt-0.5">${studentEmail}</p>
                        </div>
                    </div>
                </td>
                <td class="px-6 py-4 text-slate-500 font-bold">${r.subject}</td>
                <td class="px-6 py-4 text-slate-500 font-semibold">${teacherName}</td>
                <td class="px-6 py-4 text-slate-500 font-medium">
                    <p class="font-bold text-slate-700">${dateStr}</p>
                    <p class="text-[10px] text-slate-400 font-semibold mt-0.5">${timeStr}</p>
                </td>
                <td class="px-6 py-4 text-center">${gpsBadge}</td>
                <td class="px-6 py-4 text-center">${faceBadge}</td>
                <td class="px-6 py-4 text-center">${statusTag}</td>
                <td class="px-6 py-4 text-right">
                    <div class="flex items-center justify-end gap-2">
                        <button onclick="openCorrection('${r._id}', '${studentName}', '${r.subject}', '${r.status}')" class="p-1.5 border rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition" title="Correct Record"><i data-lucide="edit" class="w-4 h-4"></i></button>
                        <button onclick="deleteRecord('${r._id}')" class="p-1.5 border rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition" title="Delete Log"><i data-lucide="trash" class="w-4 h-4"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function handleFilter() {
    const q = document.getElementById('searchInput').value.toLowerCase();
    const status = document.getElementById('statusFilter').value;

    const filtered = allRecords.filter(r => {
        const studentName = r.user ? r.user.fullName.toLowerCase() : '';
        const studentEmail = r.user ? r.user.email.toLowerCase() : '';
        const matchesQ = studentName.includes(q) || studentEmail.includes(q) || r.subject.toLowerCase().includes(q);
        const matchesStatus = !status || r.status === status;
        
        return matchesQ && matchesStatus;
    });

    renderAttendance(filtered);
}

// ── Correct Modals ───────────────────────────────────────────

function openCorrection(id, studentName, subject, status) {
    document.getElementById('recordId').value = id;
    document.getElementById('correctionStudentName').textContent = `Student: ${studentName}`;
    document.getElementById('correctionSubjectName').textContent = `Subject: ${subject}`;
    
    const radios = document.getElementsByName('newStatus');
    radios.forEach(r => {
        if (r.value === status) r.checked = true;
    });

    const modal = document.getElementById('correctionModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeCorrectionModal() {
    const modal = document.getElementById('correctionModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function handleSaveCorrection(e) {
    e.preventDefault();
    const id = document.getElementById('recordId').value;
    const status = document.querySelector('input[name="newStatus"]:checked').value;

    try {
        const res = await fetch(`${API}/attendance/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status })
        });
        const data = await res.json();
        
        if (data.success) {
            alert('Attendance corrected successfully ✅');
            closeCorrectionModal();
            loadAttendance();
        } else {
            alert(`Error: ${data.message}`);
        }
    } catch (err) {
        alert('Server error.');
    }
}

async function deleteRecord(id) {
    if (!confirm('Are you sure you want to permanently delete this attendance record? This action will remove it from metrics.')) return;
    try {
        const res = await fetch(`${API}/attendance/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            loadAttendance();
        }
    } catch (err) {
        console.error(err);
    }
}

// ── Export CSV ───────────────────────────────────────────────

function exportCSV() {
    if (allRecords.length === 0) {
        alert('No attendance logs to export.');
        return;
    }

    let csv = 'Student Name,Email,Subject,Teacher,Date,Time,Method,Status\n';
    
    allRecords.forEach(r => {
        const studentName = r.user ? r.user.fullName : 'Deleted Student';
        const studentEmail = r.user ? r.user.email : 'Deleted Email';
        const teacherName = r.session && r.session.teacher ? r.session.teacher.fullName : 'Manual Entry';
        const timestamp = new Date(r.createdAt);
        const dateStr = timestamp.toLocaleDateString().replace(/,/g, '');
        const timeStr = timestamp.toLocaleTimeString().replace(/,/g, '');
        
        csv += `"${studentName}","${studentEmail}","${r.subject}","${teacherName}","${dateStr}","${timeStr}","${r.method}","${r.status}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', `SmartAI_System_Attendance_Report_${new Date().toLocaleDateString()}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

window.openCorrection = openCorrection;
window.closeCorrectionModal = closeCorrectionModal;
window.deleteRecord = deleteRecord;
window.exportCSV = exportCSV;
