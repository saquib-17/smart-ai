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
            drawSemChart(data.charts.semChart);
            drawMethodChart(data.charts.methodChart);
        }
    } catch (err) {
        console.error('Failed to load analytics details:', err);
    }
}

function drawSemChart(semData) {
    const ctx = document.getElementById('semChart').getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: semData.labels,
            datasets: [{
                label: 'Average Attendance Rate %',
                data: semData.data,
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

function drawMethodChart(methodData) {
    const ctx = document.getElementById('methodChart').getContext('2d');
    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: methodData.labels,
            datasets: [{
                data: methodData.data,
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
