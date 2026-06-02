const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

document.addEventListener('DOMContentLoaded', () => {
    loadProfile();

    document.getElementById('profileForm').addEventListener('submit', handleSaveProfile);
    document.getElementById('passwordForm').addEventListener('submit', handleSavePassword);
});

async function loadProfile() {
    try {
        const res = await fetch(`${API}/profile`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success && data.admin) {
            const a = data.admin;
            document.getElementById('fullName').value = a.fullName;
            document.getElementById('email').value = a.email;
            document.getElementById('phone').value = a.phone || '';
        }
    } catch (err) {
        console.error('Failed to load profile details:', err);
    }
}

async function handleSaveProfile(e) {
    e.preventDefault();
    const fullName = document.getElementById('fullName').value.trim();
    const phone = document.getElementById('phone').value.trim();

    try {
        const res = await fetch(`${API}/profile`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ fullName, phone })
        });
        const data = await res.json();
        if (data.success) {
            alert('Profile updated successfully ✅');
            localStorage.setItem('smartai_admin_name', fullName);
            // Refresh layout info
            const nameEls = document.querySelectorAll('#adminName');
            nameEls.forEach(el => el.textContent = fullName);
            const avatarEl = document.getElementById('adminAvatar');
            if (avatarEl) {
                avatarEl.textContent = fullName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
            }
        } else {
            alert(`Error: ${data.message}`);
        }
    } catch (err) {
        alert('Server error updating details.');
    }
}

async function handleSavePassword(e) {
    e.preventDefault();
    const password = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (password !== confirmPassword) {
        alert('Error: Passwords do not match!');
        return;
    }

    try {
        const res = await fetch(`${API}/profile`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (data.success) {
            alert('Password updated successfully ✅');
            document.getElementById('passwordForm').reset();
        } else {
            alert(`Password update failed: ${data.message}`);
        }
    } catch (err) {
        alert('Server error.');
    }
}
