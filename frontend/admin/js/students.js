const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

let allStudents = [];
let departmentsList = [];

document.addEventListener('DOMContentLoaded', () => {
    loadDepartments();
    loadStudents();

    // Event listeners
    document.getElementById('searchInput').addEventListener('input', handleFilter);
    document.getElementById('deptFilter').addEventListener('change', handleFilter);
    document.getElementById('studentForm').addEventListener('submit', handleSaveStudent);
    document.getElementById('passwordForm').addEventListener('submit', handlePasswordSubmit);
});

async function loadDepartments() {
    try {
        const res = await fetch(`${API}/departments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            departmentsList = data.departments;
            const filterSelect = document.getElementById('deptFilter');
            const formSelect = document.getElementById('department');
            
            const opts = departmentsList.map(d => `<option value="${d.name}">${d.name}</option>`).join('');
            
            filterSelect.innerHTML = '<option value="">All Departments</option>' + opts;
            formSelect.innerHTML = '<option value="">Choose department...</option>' + opts;
        }
    } catch (err) {
        console.error('Failed to load departments:', err);
    }
}

async function loadStudents() {
    try {
        const res = await fetch(`${API}/students`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            allStudents = data.students;
            renderStudents(allStudents);
        }
    } catch (err) {
        console.error('Failed to load students:', err);
    }
}

function renderStudents(students) {
    const tbody = document.getElementById('studentTableBody');
    if (!students || students.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="px-6 py-12 text-center text-slate-400">
                    <div class="flex flex-col items-center justify-center gap-2">
                        <i data-lucide="users" class="w-10 h-10 text-slate-300"></i>
                        <p class="font-bold text-slate-500">No Students Found</p>
                    </div>
                </td>
            </tr>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    tbody.innerHTML = students.map(s => {
        const nameInitials = s.fullName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
        
        const faceBadge = s.faceStatus === 'Enrolled' 
            ? `<span class="px-2.5 py-0.5 bg-emerald-50 text-emerald-600 rounded-full text-xs font-bold border border-emerald-100">Enrolled</span>`
            : `<span class="px-2.5 py-0.5 bg-slate-100 text-slate-400 rounded-full text-xs font-semibold">Missing</span>`;
        
        const statusToggleBtn = s.isActive 
            ? `<button onclick="toggleStatus('${s._id}', false)" class="text-xs px-2.5 py-1 bg-rose-50 text-rose-600 rounded-lg hover:bg-rose-100 font-bold border border-rose-100 transition">Disable</button>`
            : `<button onclick="toggleStatus('${s._id}', true)" class="text-xs px-2.5 py-1 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 font-bold border border-emerald-100 transition">Enable</button>`;

        const statusTag = s.isActive
            ? `<span class="px-2 py-0.5 bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase rounded">Active</span>`
            : `<span class="px-2 py-0.5 bg-rose-50 text-rose-500 text-[10px] font-black uppercase rounded">Disabled</span>`;

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-6 py-4">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-sm">
                            ${nameInitials}
                        </div>
                        <p class="font-bold text-slate-800">${s.fullName}</p>
                    </div>
                </td>
                <td class="px-6 py-4 text-slate-500 font-medium">${s.email}</td>
                <td class="px-6 py-4 text-slate-500 font-semibold">${s.department || 'N/A'}</td>
                <td class="px-6 py-4 text-center text-slate-600 font-bold">Sem ${s.semester || '--'}</td>
                <td class="px-6 py-4 text-center text-slate-700 font-extrabold">${s.attendancePct}%</td>
                <td class="px-6 py-4 text-center">${faceBadge}</td>
                <td class="px-6 py-4 text-center">${statusTag}</td>
                <td class="px-6 py-4 text-right">
                    <div class="flex items-center justify-end gap-2">
                        ${statusToggleBtn}
                        <button onclick="openEditModal('${s._id}')" class="p-1.5 border rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition" title="Edit Student"><i data-lucide="edit-2" class="w-4 h-4"></i></button>
                        <button onclick="openResetPassword('${s._id}')" class="p-1.5 border rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition" title="Reset Password"><i data-lucide="key" class="w-4 h-4"></i></button>
                        ${s.faceStatus === 'Enrolled' ? `<button onclick="resetFace('${s._id}')" class="p-1.5 border rounded-lg text-amber-500 hover:text-amber-700 hover:bg-amber-50 transition" title="Reset Face ID"><i data-lucide="scan-face" class="w-4 h-4"></i></button>` : ''}
                        <button onclick="deleteStudent('${s._id}')" class="p-1.5 border rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition" title="Delete Student"><i data-lucide="trash" class="w-4 h-4"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function handleFilter() {
    const q = document.getElementById('searchInput').value.toLowerCase();
    const dept = document.getElementById('deptFilter').value;

    const filtered = allStudents.filter(s => {
        const matchesQ = s.fullName.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
        const matchesDept = !dept || s.department === dept;
        return matchesQ && matchesDept;
    });

    renderStudents(filtered);
}

// ── Modals Controllers ───────────────────────────────────────

function openAddModal() {
    document.getElementById('modalTitle').textContent = 'Add Student Profile';
    document.getElementById('studentId').value = '';
    document.getElementById('studentForm').reset();
    document.getElementById('passwordArea').classList.remove('hidden');
    document.getElementById('password').required = true;
    
    const modal = document.getElementById('studentModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function openEditModal(id) {
    const student = allStudents.find(s => s._id === id);
    if (!student) return;

    document.getElementById('modalTitle').textContent = 'Edit Student Profile';
    document.getElementById('studentId').value = student._id;
    document.getElementById('fullName').value = student.fullName;
    document.getElementById('email').value = student.email;
    document.getElementById('department').value = student.department;
    document.getElementById('semester').value = student.semester;
    document.getElementById('phone').value = student.phone || '';
    
    document.getElementById('passwordArea').classList.add('hidden');
    document.getElementById('password').required = false;

    const modal = document.getElementById('studentModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeModal() {
    const modal = document.getElementById('studentModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function handleSaveStudent(e) {
    e.preventDefault();
    const id = document.getElementById('studentId').value;
    const fullName = document.getElementById('fullName').value;
    const email = document.getElementById('email').value;
    const department = document.getElementById('department').value;
    const semester = document.getElementById('semester').value;
    const phone = document.getElementById('phone').value;

    const payload = { fullName, email, department, semester, phone };
    let url = `${API}/students`;
    let method = 'POST';

    if (id) {
        url = `${API}/students/${id}`;
        method = 'PUT';
    } else {
        payload.password = document.getElementById('password').value;
    }

    try {
        const res = await fetch(url, {
            method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        
        if (data.success) {
            alert(data.message || 'Operation successful');
            closeModal();
            loadStudents();
        } else {
            alert(`Error: ${data.message}`);
        }
    } catch (err) {
        alert('Server connection error.');
    }
}

async function toggleStatus(id, isActive) {
    try {
        const res = await fetch(`${API}/students/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ isActive })
        });
        const data = await res.json();
        if (data.success) {
            loadStudents();
        } else {
            alert(`Status toggle failed: ${data.message}`);
        }
    } catch (err) {
        console.error(err);
    }
}

async function deleteStudent(id) {
    if (!confirm('Are you absolutely sure you want to delete this student account and clear all their attendance records? This action is irreversible.')) return;
    try {
        const res = await fetch(`${API}/students/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            loadStudents();
        } else {
            alert(`Deletion failed: ${data.message}`);
        }
    } catch (err) {
        console.error(err);
    }
}

async function resetFace(id) {
    if (!confirm('Are you sure you want to clear the registered facial liveness templates for this student? The student will need to register their face ID during their next login.')) return;
    try {
        const res = await fetch(`${API}/students/${id}/reset-face`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            alert('Facial ID cleared.');
            loadStudents();
        }
    } catch (err) {
        console.error(err);
    }
}

// ── Password Reset Modals ────────────────────────────────────

function openResetPassword(id) {
    document.getElementById('pwdStudentId').value = id;
    document.getElementById('newPassword').value = '';
    const modal = document.getElementById('passwordModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closePasswordModal() {
    const modal = document.getElementById('passwordModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function handlePasswordSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('pwdStudentId').value;
    const password = document.getElementById('newPassword').value;

    try {
        const res = await fetch(`${API}/students/${id}/reset-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (data.success) {
            alert('Password reset successful ✅');
            closePasswordModal();
        } else {
            alert(`Error: ${data.message}`);
        }
    } catch (err) {
        console.error(err);
    }
}

window.openAddModal = openAddModal;
window.openEditModal = openEditModal;
window.closeModal = closeModal;
window.openResetPassword = openResetPassword;
window.closePasswordModal = closePasswordModal;
window.toggleStatus = toggleStatus;
window.deleteStudent = deleteStudent;
window.resetFace = resetFace;
