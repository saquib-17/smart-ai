const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

let allTeachers = [];
let departmentsList = [];

document.addEventListener('DOMContentLoaded', () => {
    loadDepartments();
    loadTeachers();

    // Event listeners
    document.getElementById('searchInput').addEventListener('input', handleFilter);
    document.getElementById('teacherForm').addEventListener('submit', handleSaveTeacher);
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
            const formSelect = document.getElementById('department');
            
            const opts = departmentsList.map(d => `<option value="${d.name}">${d.name}</option>`).join('');
            formSelect.innerHTML = '<option value="">Choose department...</option>' + opts;
        }
    } catch (err) {
        console.error('Failed to load departments:', err);
    }
}

async function loadTeachers() {
    try {
        const res = await fetch(`${API}/teachers`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            allTeachers = data.teachers;
            renderTeachers(allTeachers);
        }
    } catch (err) {
        console.error('Failed to load teachers:', err);
    }
}

function renderTeachers(teachers) {
    const tbody = document.getElementById('teacherTableBody');
    if (!teachers || teachers.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-6 py-12 text-center text-slate-400">
                    <div class="flex flex-col items-center justify-center gap-2">
                        <i data-lucide="graduation-cap" class="w-10 h-10 text-slate-300"></i>
                        <p class="font-bold text-slate-500">No Faculty Registered</p>
                    </div>
                </td>
            </tr>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    tbody.innerHTML = teachers.map(t => {
        const nameInitials = t.fullName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
        
        const statusToggleBtn = t.isActive 
            ? `<button onclick="toggleStatus('${t._id}', false)" class="text-xs px-2.5 py-1 bg-rose-50 text-rose-600 rounded-lg hover:bg-rose-100 font-bold border border-rose-100 transition">Disable</button>`
            : `<button onclick="toggleStatus('${t._id}', true)" class="text-xs px-2.5 py-1 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 font-bold border border-emerald-100 transition">Enable</button>`;

        const statusTag = t.isActive
            ? `<span class="px-2 py-0.5 bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase rounded">Active</span>`
            : `<span class="px-2 py-0.5 bg-rose-50 text-rose-500 text-[10px] font-black uppercase rounded">Disabled</span>`;

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-6 py-4">
                    <div class="flex items-center gap-3">
                        <div class="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-sm">
                            ${nameInitials}
                        </div>
                        <p class="font-bold text-slate-800">${t.fullName}</p>
                    </div>
                </td>
                <td class="px-6 py-4 text-slate-500 font-medium">${t.email}</td>
                <td class="px-6 py-4 text-slate-500 font-semibold">${t.department || 'N/A'}</td>
                <td class="px-6 py-4 text-slate-500 font-medium">${t.phone || '--'}</td>
                <td class="px-6 py-4 text-center">${statusTag}</td>
                <td class="px-6 py-4 text-right">
                    <div class="flex items-center justify-end gap-2">
                        ${statusToggleBtn}
                        <button onclick="openEditModal('${t._id}')" class="p-1.5 border rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition" title="Edit Teacher"><i data-lucide="edit-2" class="w-4 h-4"></i></button>
                        <button onclick="openResetPassword('${t._id}')" class="p-1.5 border rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition" title="Reset Password"><i data-lucide="key" class="w-4 h-4"></i></button>
                        <button onclick="deleteTeacher('${t._id}')" class="p-1.5 border rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition" title="Delete Teacher"><i data-lucide="trash" class="w-4 h-4"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function handleFilter() {
    const q = document.getElementById('searchInput').value.toLowerCase();
    const filtered = allTeachers.filter(t => t.fullName.toLowerCase().includes(q) || t.email.toLowerCase().includes(q));
    renderTeachers(filtered);
}

// ── Modals Controllers ───────────────────────────────────────

function openAddModal() {
    document.getElementById('modalTitle').textContent = 'Add Teacher Profile';
    document.getElementById('teacherId').value = '';
    document.getElementById('teacherForm').reset();
    document.getElementById('passwordArea').classList.remove('hidden');
    document.getElementById('password').required = true;
    
    const modal = document.getElementById('teacherModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function openEditModal(id) {
    const teacher = allTeachers.find(t => t._id === id);
    if (!teacher) return;

    document.getElementById('modalTitle').textContent = 'Edit Teacher Profile';
    document.getElementById('teacherId').value = teacher._id;
    document.getElementById('fullName').value = teacher.fullName;
    document.getElementById('email').value = teacher.email;
    document.getElementById('department').value = teacher.department;
    document.getElementById('phone').value = teacher.phone || '';
    
    document.getElementById('passwordArea').classList.add('hidden');
    document.getElementById('password').required = false;

    const modal = document.getElementById('teacherModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeModal() {
    const modal = document.getElementById('teacherModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function handleSaveTeacher(e) {
    e.preventDefault();
    const id = document.getElementById('teacherId').value;
    const fullName = document.getElementById('fullName').value;
    const email = document.getElementById('email').value;
    const department = document.getElementById('department').value;
    const phone = document.getElementById('phone').value;

    const payload = { fullName, email, department, phone };
    let url = `${API}/teachers`;
    let method = 'POST';

    if (id) {
        url = `${API}/teachers/${id}`;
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
            loadTeachers();
        } else {
            alert(`Error: ${data.message}`);
        }
    } catch (err) {
        alert('Server connection error.');
    }
}

async function toggleStatus(id, isActive) {
    try {
        const res = await fetch(`${API}/teachers/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ isActive })
        });
        const data = await res.json();
        if (data.success) {
            loadTeachers();
        } else {
            alert(`Status toggle failed: ${data.message}`);
        }
    } catch (err) {
        console.error(err);
    }
}

async function deleteTeacher(id) {
    if (!confirm('Are you absolutely sure you want to delete this teacher account? This will prevent faculty log in.')) return;
    try {
        const res = await fetch(`${API}/teachers/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            loadTeachers();
        } else {
            alert(`Deletion failed: ${data.message}`);
        }
    } catch (err) {
        console.error(err);
    }
}

// ── Password Reset Modals ────────────────────────────────────

function openResetPassword(id) {
    document.getElementById('pwdTeacherId').value = id;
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
    const id = document.getElementById('pwdTeacherId').value;
    const password = document.getElementById('newPassword').value;

    try {
        const res = await fetch(`${API}/teachers/${id}/reset-password`, {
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
window.deleteTeacher = deleteTeacher;
