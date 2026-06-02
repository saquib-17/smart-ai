const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

let allSubjects = [];
let departmentsList = [];
let teachersList = [];

document.addEventListener('DOMContentLoaded', () => {
    loadSelectData();
    loadSubjects();

    // Event listeners
    document.getElementById('subForm').addEventListener('submit', handleSaveSubject);
});

async function loadSelectData() {
    try {
        // Load Departments
        const resDept = await fetch(`${API}/departments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const dataDept = await resDept.json();
        if (dataDept.success) {
            departmentsList = dataDept.departments;
            const deptSelect = document.getElementById('department');
            deptSelect.innerHTML = '<option value="">Choose department...</option>' + 
                departmentsList.map(d => `<option value="${d._id}">${d.name}</option>`).join('');
        }

        // Load Teachers
        const resTeacher = await fetch(`${API}/teachers`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const dataTeacher = await resTeacher.json();
        if (dataTeacher.success) {
            teachersList = dataTeacher.teachers;
            const teacherSelect = document.getElementById('teacher');
            teacherSelect.innerHTML = '<option value="">Unassigned (None)</option>' + 
                teachersList.map(t => `<option value="${t._id}">${t.fullName}</option>`).join('');
        }
    } catch (err) {
        console.error('Failed to load selects data:', err);
    }
}

async function loadSubjects() {
    try {
        const res = await fetch(`${API}/subjects`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            allSubjects = data.subjects;
            renderSubjects(allSubjects);
        }
    } catch (err) {
        console.error('Failed to load subjects:', err);
    }
}

function renderSubjects(subjects) {
    const tbody = document.getElementById('subjectTableBody');
    if (!subjects || subjects.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-6 py-12 text-center text-slate-400">
                    <div class="flex flex-col items-center justify-center gap-2">
                        <i data-lucide="book-open" class="w-10 h-10 text-slate-300"></i>
                        <p class="font-bold text-slate-500">No Subjects Registered</p>
                    </div>
                </td>
            </tr>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    tbody.innerHTML = subjects.map(s => {
        const deptName = s.department ? s.department.name : 'N/A';
        const teacherName = s.teacher ? s.teacher.fullName : '<span class="text-rose-500 font-semibold">Unassigned</span>';

        return `
            <tr class="hover:bg-slate-50 transition-colors">
                <td class="px-6 py-4 font-bold text-slate-800">${s.name}</td>
                <td class="px-6 py-4 text-slate-500 font-bold">${s.code}</td>
                <td class="px-6 py-4 text-slate-500 font-semibold">${deptName}</td>
                <td class="px-6 py-4 text-center text-slate-600 font-bold">Sem ${s.semester}</td>
                <td class="px-6 py-4 text-slate-500 font-medium">${teacherName}</td>
                <td class="px-6 py-4 text-right">
                    <div class="flex items-center justify-end gap-2">
                        <button onclick="openEditModal('${s._id}')" class="p-1.5 border rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-50 transition"><i data-lucide="edit-2" class="w-4.5 h-4.5"></i></button>
                        <button onclick="deleteSubject('${s._id}')" class="p-1.5 border rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition"><i data-lucide="trash" class="w-4.5 h-4.5"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function openAddModal() {
    document.getElementById('modalTitle').textContent = 'Add Subject';
    document.getElementById('subId').value = '';
    document.getElementById('subForm').reset();
    
    const modal = document.getElementById('subModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function openEditModal(id) {
    const sub = allSubjects.find(s => s._id === id);
    if (!sub) return;

    document.getElementById('modalTitle').textContent = 'Edit Subject';
    document.getElementById('subId').value = sub._id;
    document.getElementById('subName').value = sub.name;
    document.getElementById('subCode').value = sub.code;
    document.getElementById('department').value = sub.department ? sub.department._id : '';
    document.getElementById('semester').value = sub.semester;
    document.getElementById('teacher').value = sub.teacher ? sub.teacher._id : '';

    const modal = document.getElementById('subModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeModal() {
    const modal = document.getElementById('subModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function handleSaveSubject(e) {
    e.preventDefault();
    const id = document.getElementById('subId').value;
    const name = document.getElementById('subName').value.trim();
    const code = document.getElementById('subCode').value.trim();
    const department = document.getElementById('department').value;
    const semester = document.getElementById('semester').value;
    const teacher = document.getElementById('teacher').value;

    const payload = { name, code, department, semester, teacher };
    let url = `${API}/subjects`;
    let method = 'POST';

    if (id) {
        url = `${API}/subjects/${id}`;
        method = 'PUT';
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
            closeModal();
            loadSubjects();
        } else {
            alert(`Error: ${data.message}`);
        }
    } catch (err) {
        alert('Server error.');
    }
}

async function deleteSubject(id) {
    if (!confirm('Are you sure you want to delete this subject?')) return;
    try {
        const res = await fetch(`${API}/subjects/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            loadSubjects();
        } else {
            alert(`Deletion failed: ${data.message}`);
        }
    } catch (err) {
        console.error(err);
    }
}

window.openAddModal = openAddModal;
window.openEditModal = openEditModal;
window.closeModal = closeModal;
window.deleteSubject = deleteSubject;
