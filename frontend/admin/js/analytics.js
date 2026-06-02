const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

document.addEventListener('DOMContentLoaded', () => {
    loadAnalytics();
});

async function loadAnalytics() {
    try {
        const res = await fetch(`${API}/analytics`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
            drawSemChart();
            drawMethodChart();
        }
    } catch (err) {
        console.error('Failed to load analytics details:', err);
    }
}

function drawSemChart() {
    const ctx = document.getElementById('semChart').getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6', 'Sem 7', 'Sem 8'],
            datasets: [{
                label: 'Average Attendance Rate %',
                data: [82, 85, 78, 80, 89, 91, 75, 88],
                backgroundColor: '#4F46E5', // Indigo
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { min: 0, max: 100 }
            }
        }
    });
}

function drawMethodChart() {
    const ctx = document.getElementById('methodChart').getContext('2d');
    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['AI Face + GPS Geofence', 'Manual (Teacher Override)'],
            datasets: [{
                data: [85, 15],
                backgroundColor: ['#10B981', '#F59E0B']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
}
window.loadAnalytics = loadAnalytics;
