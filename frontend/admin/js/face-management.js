const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

let allStudents = [];

document.addEventListener('DOMContentLoaded', () => {
    loadStudents();

    // Event filters
    document.getElementById('searchInput').addEventListener('input', handleFilter);
});

async function loadStudents() {
    try {
        const res = await fetch(`${API}/students`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            allStudents = data.students;
            renderBiometrics(allStudents);
        }
    } catch (err) {
        console.error('Failed to load student biometrics status:', err);
    }
}

function renderBiometrics(students) {
    const tbody = document.getElementById('biometricTableBody');
    if (!students || students.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="px-6 py-12 text-center text-slate-400">
                    <div class="flex flex-col items-center justify-center gap-2">
                        <i data-lucide="scan-face" class="w-10 h-10 text-slate-300"></i>
                        <p class="font-bold text-slate-500">No Student Records Found</p>
                    </div>
                </td>
            </tr>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    tbody.innerHTML = students.map(s => {
        const initials = s.fullName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
        
        const faceBadge = s.faceStatus === 'Enrolled' 
            ? `<span class="px-2.5 py-0.5 bg-emerald-50 text-emerald-600 rounded-full text-xs font-bold border border-emerald-100">Enrolled (128-d Vector Saved)</span>`
            : `<span class="px-2.5 py-0.5 bg-slate-100 text-slate-400 rounded-full text-xs font-semibold">Missing (No Biometric Data)</span>`;

        const resetBtn = s.faceStatus === 'Enrolled'
            ? `<button onclick="resetBiometrics('${s._id}')" class="text-xs px-3 py-1.5 bg-rose-50 text-rose-600 rounded-xl hover:bg-rose-100 font-bold border border-rose-100 transition flex items-center gap-1.5"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Clear Encoding</button>`
            : `<span class="text-xs text-slate-400 font-semibold italic">No actions</span>`;

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-6 py-4">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-sm">
                            ${initials}
                        </div>
                        <p class="font-bold text-slate-800">${s.fullName}</p>
                    </div>
                </td>
                <td class="px-6 py-4 text-slate-500 font-medium">${s.email}</td>
                <td class="px-6 py-4 text-slate-500 font-semibold">${s.department || 'N/A'}</td>
                <td class="px-6 py-4 text-center">${faceBadge}</td>
                <td class="px-6 py-4 text-right flex justify-end">${resetBtn}</td>
            </tr>
        `;
    }).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function handleFilter() {
    const q = document.getElementById('searchInput').value.toLowerCase();
    const filtered = allStudents.filter(s => s.fullName.toLowerCase().includes(q) || s.email.toLowerCase().includes(q));
    renderBiometrics(filtered);
}

async function resetBiometrics(id) {
    if (!confirm('Are you absolutely sure you want to delete the facial template encoding for this student? The student will be forced to re-register their biometric credentials upon next portal sign-in.')) return;
    try {
        const res = await fetch(`${API}/students/${id}/reset-face`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            alert('Student face ID template was deleted successfully ✅');
            loadStudents();
        } else {
            alert(`Reset failed: ${data.message}`);
        }
    } catch (err) {
        console.error(err);
    }
}

window.resetBiometrics = resetBiometrics;
