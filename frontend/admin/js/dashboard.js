const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

document.addEventListener('DOMContentLoaded', () => {
    loadDashboardData();
});

async function loadDashboardData() {
    try {
        const res = await fetch(`${API}/analytics`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        
        if (data.success) {
            // Populate metrics
            document.getElementById('stat-students').textContent = data.stats.totalStudents;
            document.getElementById('stat-teachers').textContent = data.stats.totalTeachers;
            document.getElementById('stat-departments').textContent = data.stats.totalDepartments;
            document.getElementById('stat-subjects').textContent = data.stats.totalSubjects;
            document.getElementById('stat-sessions').textContent = data.stats.activeSessions;
            document.getElementById('stat-today').textContent = data.stats.todayAttendance;
            document.getElementById('stat-face').textContent = data.stats.faceEnrolled;
            document.getElementById('stat-overall').textContent = `${data.stats.overallAttendancePct}%`;

            // Draw Charts
            drawTrendChart(data.charts.trends);
            drawDeptChart(data.charts.deptWise);
            drawTeacherChart(data.charts.teacherActivity);
            drawSubjectChart(data.charts.subjectWise);
            drawMonthlyChart(data.charts.monthlyReport);
        }
    } catch (err) {
        console.error('Error loading admin dashboard analytics:', err);
    }
}

function drawTrendChart(trendData) {
    const ctx = document.getElementById('trendChart').getContext('2d');
    new Chart(ctx, {
        type: 'line',
        data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            datasets: [{
                label: 'Attendance Rate %',
                data: trendData,
                borderColor: '#4F46E5', // Indigo 600
                backgroundColor: 'rgba(79, 70, 229, 0.1)',
                borderWidth: 3,
                tension: 0.4,
                fill: true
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

function drawDeptChart(deptData) {
    const ctx = document.getElementById('deptChart').getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: deptData.labels,
            datasets: [{
                label: 'Avg Attendance %',
                data: deptData.data,
                backgroundColor: '#3B82F6', // Blue 500
                borderRadius: 8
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

function drawTeacherChart(teacherData) {
    const ctx = document.getElementById('teacherChart').getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Prof. Sarah', 'Dr. James', 'Prof. Miller', 'Dr. Davis', 'Prof. Wilson'],
            datasets: [{
                label: 'Classes Conducted',
                data: teacherData,
                backgroundColor: '#10B981', // Emerald 500
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y' // Horizontal bar
        }
    });
}

function drawSubjectChart(subjectData) {
    const ctx = document.getElementById('subjectChart').getContext('2d');
    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Machine Learning', 'Cloud Computing', 'Web Programming', 'Security', 'Database Systems'],
            datasets: [{
                data: subjectData,
                backgroundColor: [
                    '#4F46E5', // Indigo
                    '#3B82F6', // Blue
                    '#10B981', // Emerald
                    '#F59E0B', // Amber
                    '#EF4444'  // Red
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'right' }
            }
        }
    });
}

function drawMonthlyChart(monthlyData) {
    const ctx = document.getElementById('monthlyChart').getContext('2d');
    new Chart(ctx, {
        type: 'line',
        data: {
            labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
            datasets: [{
                label: 'Monthly Compliance %',
                data: monthlyData,
                borderColor: '#10B981',
                backgroundColor: 'rgba(16, 185, 129, 0.05)',
                borderWidth: 3,
                tension: 0.2,
                fill: true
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
