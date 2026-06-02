const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

let allDepts = [];

document.addEventListener('DOMContentLoaded', () => {
    loadDepts();

    // Event listeners
    document.getElementById('deptForm').addEventListener('submit', handleSaveDept);
});

async function loadDepts() {
    try {
        const res = await fetch(`${API}/departments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            allDepts = data.departments;
            renderDepts(allDepts);
        }
    } catch (err) {
        console.error('Failed to load departments:', err);
    }
}

function renderDepts(depts) {
    const grid = document.getElementById('deptGrid');
    if (!depts || depts.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm flex flex-col items-center justify-center gap-3">
                <div class="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 mx-auto">
                    <i data-lucide="building-2" class="w-8 h-8"></i>
                </div>
                <h3 class="text-lg font-bold text-slate-800">No Departments Registered</h3>
                <p class="text-sm text-slate-400 max-w-sm mx-auto">Create departments to categorize subjects, teachers, and students.</p>
            </div>
        `;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        return;
    }

    grid.innerHTML = depts.map(d => `
        <div class="stat-card flex flex-col justify-between h-48 border border-slate-200">
            <div>
                <div class="flex items-start justify-between">
                    <div class="px-3 py-1 bg-indigo-50 text-indigo-700 font-bold rounded-lg text-xs tracking-wider uppercase border border-indigo-100">${d.code}</div>
                    <div class="flex items-center gap-1">
                        <button onclick="openEditModal('${d._id}')" class="p-1.5 border rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-50 transition"><i data-lucide="edit-2" class="w-4.5 h-4.5"></i></button>
                        <button onclick="deleteDept('${d._id}')" class="p-1.5 border rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition"><i data-lucide="trash" class="w-4.5 h-4.5"></i></button>
                    </div>
                </div>
                <h3 class="text-lg font-extrabold text-slate-800 mt-4 leading-tight">${d.name}</h3>
            </div>
            <p class="text-xs text-slate-400 font-semibold tracking-wide uppercase">Division Registered</p>
        </div>
    `).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function openAddModal() {
    document.getElementById('modalTitle').textContent = 'Add Department';
    document.getElementById('deptId').value = '';
    document.getElementById('deptForm').reset();
    
    const modal = document.getElementById('deptModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function openEditModal(id) {
    const dept = allDepts.find(d => d._id === id);
    if (!dept) return;

    document.getElementById('modalTitle').textContent = 'Edit Department';
    document.getElementById('deptId').value = dept._id;
    document.getElementById('deptCode').value = dept.code;
    document.getElementById('deptName').value = dept.name;

    const modal = document.getElementById('deptModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeModal() {
    const modal = document.getElementById('deptModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function handleSaveDept(e) {
    e.preventDefault();
    const id = document.getElementById('deptId').value;
    const code = document.getElementById('deptCode').value.trim();
    const name = document.getElementById('deptName').value.trim();

    const payload = { code, name };
    let url = `${API}/departments`;
    let method = 'POST';

    if (id) {
        url = `${API}/departments/${id}`;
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
            loadDepts();
        } else {
            alert(`Error: ${data.message}`);
        }
    } catch (err) {
        alert('Server error.');
    }
}

async function deleteDept(id) {
    if (!confirm('Are you sure you want to delete this department?')) return;
    try {
        const res = await fetch(`${API}/departments/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            loadDepts();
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
window.deleteDept = deleteDept;
