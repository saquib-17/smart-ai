const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

document.addEventListener('DOMContentLoaded', () => {
    loadDepartments();

    document.getElementById('announcementForm').addEventListener('submit', handleSendAnnouncement);
});

async function loadDepartments() {
    try {
        const res = await fetch(`${API}/departments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            const select = document.getElementById('annDepartment');
            select.innerHTML = '<option value="">No department constraint (All)</option>' +
                data.departments.map(d => `<option value="${d.name}">${d.name}</option>`).join('');
        }
    } catch (err) {
        console.error('Failed to load departments selection list:', err);
    }
}

async function handleSendAnnouncement(e) {
    e.preventDefault();
    const sendBtn = document.getElementById('sendBtn');
    
    const target = document.getElementById('annTarget').value;
    const type = document.getElementById('annType').value;
    const department = document.getElementById('annDepartment').value;
    const semester = document.getElementById('annSemester').value;
    const title = document.getElementById('annTitle').value.trim();
    const message = document.getElementById('annMessage').value.trim();

    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending announcement notifications...';

    try {
        const res = await fetch(`${API}/announcements`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ target, type, department, semester, title, message })
        });
        const data = await res.json();
        if (data.success) {
            alert('Announcements successfully dispatched! 🚀');
            document.getElementById('announcementForm').reset();
        } else {
            alert(`Error dispatching: ${data.message}`);
        }
    } catch (err) {
        alert('Server connection error.');
    } finally {
        sendBtn.disabled = false;
        sendBtn.innerHTML = '<i data-lucide="send" class="w-4 h-4"></i> Dispatch Notice';
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
}
