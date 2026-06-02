const API = 'http://localhost:5000/api/admin';
const token = localStorage.getItem('smartai_admin_token');

async function triggerExport() {
    const category = document.getElementById('reportCategory').value;
    const format = document.getElementById('reportFormat').value;

    let endpoint = '';
    let filename = '';

    if (category === 'all') {
        endpoint = `${API}/attendance`;
        filename = `Global_System_Attendance_Report_${new Date().toLocaleDateString()}`;
    } else if (category === 'students') {
        endpoint = `${API}/students`;
        filename = `Students_Directory_Summary_${new Date().toLocaleDateString()}`;
    } else {
        endpoint = `${API}/teachers`;
        filename = `Faculty_Directory_Summary_${new Date().toLocaleDateString()}`;
    }

    try {
        const res = await fetch(endpoint, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (!data.success) {
            alert('Export failed.');
            return;
        }

        let csv = '';
        if (category === 'all') {
            csv = 'Student Name,Email,Subject,Teacher,Date,Time,Method,Status\n';
            data.records.forEach(r => {
                const sName = r.user ? r.user.fullName : 'Deleted Student';
                const sEmail = r.user ? r.user.email : 'Deleted Email';
                const tName = r.session && r.session.teacher ? r.session.teacher.fullName : 'Manual';
                const timestamp = new Date(r.createdAt);
                csv += `"${sName}","${sEmail}","${r.subject}","${tName}","${timestamp.toLocaleDateString()}","${timestamp.toLocaleTimeString()}","${r.method}","${r.status}"\n`;
            });
        } else if (category === 'students') {
            csv = 'Name,Email,Department,Semester,Attendance %,Face ID Status\n';
            data.students.forEach(s => {
                csv += `"${s.fullName}","${s.email}","${s.department || ''}","${s.semester || ''}","${s.attendancePct}%","${s.faceStatus}"\n`;
            });
        } else {
            csv = 'Name,Email,Department,Phone,Status\n';
            data.teachers.forEach(t => {
                csv += `"${t.fullName}","${t.email}","${t.department || ''}","${t.phone || ''}","${t.isActive ? 'Active' : 'Disabled'}"\n`;
            });
        }

        const blob = new Blob([csv], { type: format === 'xls' ? 'application/vnd.ms-excel' : 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.setAttribute('hidden', '');
        a.setAttribute('href', url);
        a.setAttribute('download', `${filename}.${format}`);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

    } catch (err) {
        alert('Error generating file export.');
    }
}

window.triggerExport = triggerExport;
