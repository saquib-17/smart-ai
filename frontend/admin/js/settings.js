const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

document.addEventListener('DOMContentLoaded', () => {
    loadSettings();

    document.getElementById('settingsForm').addEventListener('submit', handleSaveSettings);
});

async function loadSettings() {
    try {
        const res = await fetch(`${API}/settings`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success && data.settings) {
            const s = data.settings;
            document.getElementById('geofenceRadius').value = s.defaultGeofenceRadius;
            document.getElementById('sessionDuration').value = s.attendanceSessionDuration;
            document.getElementById('faceThreshold').value = s.faceMatchThreshold;
            document.getElementById('jwtExpiry').value = s.jwtExpiry;
            document.getElementById('emailService').value = s.emailService || 'gmail';
            document.getElementById('emailUsername').value = s.emailUsername || '';
        }
    } catch (err) {
        console.error('Failed to load system settings details:', err);
    }
}

async function handleSaveSettings(e) {
    e.preventDefault();
    
    const defaultGeofenceRadius = parseInt(document.getElementById('geofenceRadius').value);
    const attendanceSessionDuration = parseInt(document.getElementById('sessionDuration').value);
    const faceMatchThreshold = parseFloat(document.getElementById('faceThreshold').value);
    const jwtExpiry = document.getElementById('jwtExpiry').value.trim();
    const emailService = document.getElementById('emailService').value.trim();
    const emailUsername = document.getElementById('emailUsername').value.trim();
    const emailPassword = document.getElementById('emailPassword').value;

    const payload = {
        defaultGeofenceRadius,
        attendanceSessionDuration,
        faceMatchThreshold,
        jwtExpiry,
        emailService,
        emailUsername
    };

    if (emailPassword) {
        payload.emailPassword = emailPassword;
    }

    try {
        const res = await fetch(`${API}/settings`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            alert('Configurations saved successfully ✅');
            loadSettings();
        } else {
            alert(`Save failed: ${data.message}`);
        }
    } catch (err) {
        alert('Server error.');
    }
}
