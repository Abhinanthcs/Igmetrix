/* js/teacher.js */

// --- AUTH GUARD (Redirect unauthenticated access to login) ---
(function checkTeacherAuth() {
    const token = localStorage.getItem('jwtToken');
    if (!token) {
        window.location.replace('login.html');
    }
})();

// Dynamic dropdown loading state helper
function setDropdownLoading(selectEl, isLoading, text = 'Loading options...') {
    if (!selectEl) return;
    if (isLoading) {
        selectEl.dataset.originalContent = selectEl.innerHTML;
        selectEl.disabled = true;
        selectEl.innerHTML = `<option value="" disabled selected>⏳ ${text}</option>`;
    } else {
        selectEl.disabled = false;
        if (selectEl.dataset.originalContent) {
            selectEl.innerHTML = selectEl.dataset.originalContent;
            delete selectEl.dataset.originalContent;
        }
    }
}

// Multi-Hour Selection State
let selectedHours = [1];

function initHourPills() {
    const pills = document.querySelectorAll('.hour-pill');
    pills.forEach(pill => {
        const h = parseInt(pill.getAttribute('data-hour'), 10);
        pill.addEventListener('click', () => toggleHourSelection(h));
    });
    renderHourPills();
}

function toggleHourSelection(hour) {
    resetSubmittedButtonIfNeeded();
    const idx = selectedHours.indexOf(hour);
    if (idx > -1) {
        if (selectedHours.length > 1) {
            selectedHours.splice(idx, 1);
        }
    } else {
        selectedHours.push(hour);
        selectedHours.sort((a, b) => a - b);
    }
    renderHourPills();
    const hourInput = document.getElementById('hour');
    if (hourInput) hourInput.value = selectedHours[0] || '1';
    autoSelectSubjectFromTimetable();
}

function renderHourPills() {
    const pills = document.querySelectorAll('.hour-pill');
    pills.forEach(pill => {
        const h = parseInt(pill.getAttribute('data-hour'), 10);
        if (selectedHours.includes(h)) {
            pill.className = "hour-pill px-3 py-1.5 text-xs font-bold rounded-lg border border-indigo-600 bg-indigo-600 text-white shadow-sm transition-all";
        } else {
            pill.className = "hour-pill px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-700 hover:border-indigo-400 hover:bg-slate-50 transition-all";
        }
    });

    const badge = document.getElementById('selectedHoursBadge');
    if (badge) {
        if (selectedHours.length === 0) {
            badge.textContent = 'None';
            badge.className = 'font-bold text-rose-600 bg-rose-50 px-2 py-1 rounded border border-rose-200';
        } else {
            badge.textContent = selectedHours.map(h => `Hour ${h}`).join(', ');
            badge.className = 'font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded border border-indigo-200';
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('jwtToken');
    if (!token) {
        window.location.replace('login.html');
        return;
    }

    const dateInput = document.getElementById('date');
    if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

    initHourPills();
    loadBatches();

    document.getElementById('bulkAttendanceForm')?.addEventListener('submit', submitBulkAttendance);
    document.getElementById('bulkAttendanceForm')?.addEventListener('change', resetSubmittedButtonIfNeeded);

    document.getElementById('date')?.addEventListener('change', autoSelectSubjectFromTimetable);
    document.getElementById('hour')?.addEventListener('input', autoSelectSubjectFromTimetable);
    document.getElementById('hour')?.addEventListener('change', autoSelectSubjectFromTimetable);
    document.getElementById('batchSelect')?.addEventListener('change', onBatchOrSemChange);
    document.getElementById('semesterSelect')?.addEventListener('change', onBatchOrSemChange);
    document.getElementById('subjectSelect')?.addEventListener('change', onSubjectSelectChange);
});

function getAuthHeader() {
    const token = localStorage.getItem('jwtToken');
    if (!token) {
        window.location.replace('login.html');
        return {};
    }
    return { 'Authorization': `Bearer ${token}` };
}

function logout(btnElement) {
    const btn = btnElement || document.getElementById('logout-btn') || document.querySelector('.signout-btn');
    if (btn) {
        btn.disabled = true;
        btn.classList.add('opacity-75', 'cursor-not-allowed');
        btn.innerHTML = `
            <span class="inline-flex items-center justify-center gap-2">
                <svg class="animate-spin h-3.5 w-3.5 text-current" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>Signing Out...</span>
            </span>
        `;
    }
    localStorage.removeItem('jwtToken');
    setTimeout(() => {
        window.location.replace('login.html');
    }, 300);
}

function markAll(status) {
    resetSubmittedButtonIfNeeded();
    const radioButtons = document.querySelectorAll(`#studentRosterBody input[type="radio"][value="${status}"]`);
    radioButtons.forEach(radio => {
        radio.checked = true;
    });
}

// Fetch all available batches from admin route
async function loadBatches() {
    const batchSelect = document.getElementById('batchSelect');
    if (!batchSelect) return;

    setDropdownLoading(batchSelect, true, 'Loading Batches...');

    try {
        const response = await fetch('/api/admin/batches', {
            headers: { ...getAuthHeader() }
        });

        if (response.status === 401) {
            localStorage.removeItem('jwtToken');
            window.location.replace('login.html');
            return;
        }

        if (response.ok) {
            const batches = await response.json();
            batchSelect.innerHTML = '<option value="">Select Batch</option>';
            batches.forEach(b => {
                const opt = document.createElement('option');
                opt.value = b.batch;
                opt.textContent = b.batch;
                batchSelect.appendChild(opt);
            });
        }
    } catch (e) {
        console.error("Failed to load batches", e);
        batchSelect.innerHTML = '<option value="">Select Batch</option>';
    } finally {
        batchSelect.disabled = false;
    }
}

// Triggered when Batch or Semester selection changes
async function onBatchOrSemChange() {
    const batch = document.getElementById('batchSelect')?.value;
    const sem = document.getElementById('semesterSelect')?.value;
    const subjectCode = document.getElementById('subjectSelect')?.value;

    if (batch && sem) {
        await loadSubjectsForBatchAndSem(batch, sem);
        await loadStudentRoster(batch, sem, subjectCode);
        await autoSelectSubjectFromTimetable();
    } else if (batch) {
        await loadStudentRoster(batch, sem, subjectCode);
        const subjSel = document.getElementById('subjectSelect');
        if (subjSel) subjSel.innerHTML = '<option value="">Select Subject</option>';
    } else {
        const subjSel = document.getElementById('subjectSelect');
        if (subjSel) subjSel.innerHTML = '<option value="">Select Subject</option>';
        const roster = document.getElementById('studentRosterBody');
        if (roster) {
            roster.innerHTML = `
                <tr>
                    <td colspan="3" class="px-4 py-6 text-center text-slate-400 italic">Select a batch to load students...</td>
                </tr>`;
        }
    }
}

// Load subjects assigned to batch + semester
async function loadSubjectsForBatchAndSem(batch, sem) {
    const subjectSelect = document.getElementById('subjectSelect');
    if (!subjectSelect) return;

    setDropdownLoading(subjectSelect, true, 'Loading Subjects...');

    try {
        const response = await fetch(`/api/admin/batches/${encodeURIComponent(batch)}/semester/${sem}/subjects`, {
            headers: { ...getAuthHeader() }
        });

        if (response.status === 401) {
            localStorage.removeItem('jwtToken');
            window.location.replace('login.html');
            return;
        }

        if (response.ok) {
            const subjects = await response.json();
            subjectSelect.innerHTML = '<option value="">Select Subject</option>';
            subjects.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.code;
                opt.dataset.name = s.name;
                opt.textContent = `${s.name} - ${s.code}`;
                subjectSelect.appendChild(opt);
            });
        }
    } catch (e) {
        console.error("Failed to load subjects", e);
        subjectSelect.innerHTML = '<option value="">Select Subject</option>';
    } finally {
        subjectSelect.disabled = false;
    }
}

// Auto-select subject based on timetable schedule
async function autoSelectSubjectFromTimetable() {
    const batch = document.getElementById('batchSelect')?.value;
    const sem = document.getElementById('semesterSelect')?.value;
    const dateVal = document.getElementById('date')?.value;
    const hourVal = document.getElementById('hour')?.value;
    const subjectSelect = document.getElementById('subjectSelect');

    if (!batch || !sem || !dateVal || !hourVal || !subjectSelect) return;

    const semNumber = parseInt(String(sem).replace(/[^0-9]/g, ''), 10) || sem;
    const hourNumber = (selectedHours && selectedHours.length > 0) ? selectedHours[0] : (parseInt(hourVal, 10) || 1);

    const [year, month, day] = dateVal.split('-').map(Number);
    const dateObj = new Date(year, month - 1, day);
    const dayNames = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
    const dayOfWeek = dayNames[dateObj.getDay()];

    try {
        let response = await fetch(`/api/admin/timetable?batch=${encodeURIComponent(batch)}&semester=${encodeURIComponent(semNumber)}&day=${dayOfWeek}`, {
            headers: { ...getAuthHeader() }
        });

        if (response.status === 401) {
            localStorage.removeItem('jwtToken');
            window.location.replace('login.html');
            return;
        }

        if (!response.ok) {
            response = await fetch(`/api/timetable?batch=${encodeURIComponent(batch)}&semester=${encodeURIComponent(semNumber)}&day=${dayOfWeek}`, {
                headers: { ...getAuthHeader() }
            });

            if (response.status === 401) {
                localStorage.removeItem('jwtToken');
                window.location.replace('login.html');
                return;
            }
        }

        if (!response.ok) return;

        const slots = await response.json();
        let assignedCode = null;

        if (Array.isArray(slots)) {
            const matchedSlot = slots.find(s => parseInt(s.hour, 10) === hourNumber);
            assignedCode = matchedSlot?.subjectCode || matchedSlot?.[hourNumber];
        } else if (typeof slots === 'object' && slots !== null) {
            assignedCode = slots[hourNumber] || slots[String(hourNumber)];
        }

        if (assignedCode) {
            const options = Array.from(subjectSelect.options);
            const matchedOption = options.find(opt => opt.value === assignedCode);

            if (matchedOption) {
                subjectSelect.value = assignedCode;
                onSubjectSelectChange();
            }
        }
    } catch (e) {
        console.warn("Timetable auto-selection skipped:", e);
    }
}

// Update hidden fields & reload student roster when subject changes
async function onSubjectSelectChange() {
    const subjectSelect = document.getElementById('subjectSelect');
    if (!subjectSelect) return;

    const selectedOption = subjectSelect.options[subjectSelect.selectedIndex];
    const batch = document.getElementById('batchSelect')?.value;
    const sem = document.getElementById('semesterSelect')?.value;

    const codeInput = document.getElementById('subjectCode');
    const nameInput = document.getElementById('subjectName');

    if (selectedOption && selectedOption.value) {
        if (codeInput) codeInput.value = selectedOption.value;
        if (nameInput) nameInput.value = selectedOption.dataset.name || '';
    } else {
        if (codeInput) codeInput.value = '';
        if (nameInput) nameInput.value = '';
    }

    if (batch) {
        await loadStudentRoster(batch, sem, selectedOption?.value);
    }
}

// Load student roster
async function loadStudentRoster(batch, semester, subjectCode) {
    const tbody = document.getElementById('studentRosterBody');
    if (!tbody) return;

    tbody.innerHTML = `
        <tr>
            <td colspan="3" class="px-4 py-6 text-center text-slate-400 font-mono font-bold animate-pulse">Loading student roster...</td>
        </tr>`;

    let students = [];

    const queryParams = new URLSearchParams({ batch });
    if (semester) queryParams.append('semester', semester);
    if (subjectCode) queryParams.append('subjectCode', subjectCode);

    try {
        const response = await fetch(`/teacher/students?${queryParams.toString()}`, {
            headers: { ...getAuthHeader() }
        });

        if (response.status === 401) {
            localStorage.removeItem('jwtToken');
            window.location.replace('login.html');
            return;
        }

        if (response.ok) {
            students = await response.json();
        } else {
            const fallbackRes = await fetch(`/api/admin/batch-students?batch=${encodeURIComponent(batch)}`, {
                headers: { ...getAuthHeader() }
            });

            if (fallbackRes.status === 401) {
                localStorage.removeItem('jwtToken');
                window.location.replace('login.html');
                return;
            }

            if (fallbackRes.ok) students = await fallbackRes.json();
        }
    } catch (e) {
        console.error("Failed to fetch student roster", e);
    }

    tbody.innerHTML = '';

    if (!students || students.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="px-4 py-6 text-center text-slate-400 italic">No students assigned to this subject.</td>
            </tr>`;
        return;
    }

    students.sort((a, b) => {
        const regA = (a.registerNumber || '').toString().toUpperCase();
        const regB = (b.registerNumber || '').toString().toUpperCase();
        return regA.localeCompare(regB, undefined, { numeric: true, sensitivity: 'base' });
    });

    students.forEach((student, index) => {
        const row = document.createElement('tr');
        row.className = "hover:bg-slate-50 transition-colors";
        row.innerHTML = `
            <td class="px-4 py-3 font-semibold text-slate-800">${student.registerNumber}</td>
            <td class="px-4 py-3">${student.name}</td>
            <td class="px-4 py-3 text-center">
                <div class="inline-flex space-x-6 items-center">
                    <label class="flex items-center space-x-1 cursor-pointer text-emerald-600 font-bold">
                        <input type="radio" name="status_${index}" value="P" checked data-regnum="${student.registerNumber}" class="text-emerald-600 focus:ring-emerald-500">
                        <span>P</span>
                    </label>
                    <label class="flex items-center space-x-1 cursor-pointer text-rose-600 font-bold">
                        <input type="radio" name="status_${index}" value="A" data-regnum="${student.registerNumber}" class="text-rose-600 focus:ring-rose-500">
                        <span>A</span>
                    </label>
                    <label class="flex items-center space-x-1 cursor-pointer text-amber-600 font-bold">
                        <input type="radio" name="status_${index}" value="L" data-regnum="${student.registerNumber}" class="text-amber-600 focus:ring-amber-500">
                        <span>L</span>
                    </label>
                </div>
            </td>
        `;
        tbody.appendChild(row);
    });
}

let notificationTimeoutId = null;
let submitResetTimeoutId = null;

function hideNotification() {
    const feedback = document.getElementById('feedbackMessage');
    if (notificationTimeoutId) {
        clearTimeout(notificationTimeoutId);
        notificationTimeoutId = null;
    }
    if (feedback) {
        feedback.classList.add('hidden');
    }
}

function showNotification(message, type = 'success') {
    const feedback = document.getElementById('feedbackMessage');
    const iconEl = document.getElementById('feedbackIcon');
    const textEl = document.getElementById('feedbackText');
    if (!feedback || !textEl) return;

    if (notificationTimeoutId) {
        clearTimeout(notificationTimeoutId);
        notificationTimeoutId = null;
    }

    const styles = {
        success: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        warning: 'bg-amber-50 text-amber-900 border-amber-300',
        error: 'bg-rose-50 text-rose-800 border-rose-300'
    };

    const icons = {
        success: '<svg class="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>',
        warning: '<svg class="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>',
        error: '<svg class="w-4 h-4 text-rose-600" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>'
    };

    const variant = styles[type] || styles.error;
    feedback.className = `fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md px-4 py-3 text-xs font-semibold rounded-xl shadow-xl border flex items-start justify-between gap-3 transition-all duration-200 ${variant}`;
    if (iconEl) iconEl.innerHTML = icons[type] || icons.error;
    textEl.innerText = message;

    notificationTimeoutId = setTimeout(() => {
        hideNotification();
    }, 5000);
}

function setSubmitButtonState(submitBtn, state) {
    if (!submitBtn) return;

    if (submitResetTimeoutId) {
        clearTimeout(submitResetTimeoutId);
        submitResetTimeoutId = null;
    }

    if (state === 'submitting') {
        submitBtn.disabled = true;
        submitBtn.className = 'bg-indigo-600 text-white font-semibold text-sm px-6 py-2.5 rounded-lg shadow-sm transition-colors opacity-75 cursor-not-allowed';
        submitBtn.innerHTML = `
            <span class="inline-flex items-center gap-2">
                <svg class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>Submitting...</span>
            </span>
        `;
    } else if (state === 'submitted') {
        submitBtn.disabled = true;
        submitBtn.className = 'bg-emerald-600 text-white font-semibold text-sm px-6 py-2.5 rounded-lg shadow-sm transition-colors cursor-default';
        submitBtn.innerHTML = `
            <span class="inline-flex items-center gap-2">
                <svg class="h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                <span>Submitted</span>
            </span>
        `;
        submitResetTimeoutId = setTimeout(() => {
            setSubmitButtonState(submitBtn, 'idle');
        }, 3000);
    } else {
        submitBtn.disabled = false;
        submitBtn.className = 'bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm px-6 py-2.5 rounded-lg shadow-sm transition-colors';
        submitBtn.innerHTML = 'Submit All Attendance';
    }
}

function resetSubmittedButtonIfNeeded() {
    if (!submitResetTimeoutId) return;
    const submitBtn = document.getElementById('submitAttendanceBtn') || document.querySelector('#bulkAttendanceForm button[type="submit"]');
    setSubmitButtonState(submitBtn, 'idle');
}

// Submit bulk attendance
async function submitBulkAttendance(e) {
    e.preventDefault();

    const submitBtn = document.getElementById('submitAttendanceBtn') || e.target.querySelector('button[type="submit"]') || e.target.querySelector('button');

    hideNotification();
    setSubmitButtonState(submitBtn, 'submitting');

    if (!selectedHours || selectedHours.length === 0) {
        showNotification("Please select at least one hour / period.", 'error');
        setSubmitButtonState(submitBtn, 'idle');
        return;
    }

    const selectedStudents = [];
    const radioGroups = document.querySelectorAll('#studentRosterBody input[type="radio"]:checked');

    radioGroups.forEach(radio => {
        selectedStudents.push({
            registerNumber: radio.getAttribute('data-regnum'),
            status: radio.value
        });
    });

    const payload = {
        subjectCode: document.getElementById('subjectCode')?.value.trim() || '',
        subjectName: document.getElementById('subjectName')?.value.trim() || '',
        date: document.getElementById('date')?.value || '',
        hours: selectedHours,
        hour: selectedHours[0],
        students: selectedStudents
    };

    try {
        const response = await fetch('/teacher/mark-bulk', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...getAuthHeader()
            },
            body: JSON.stringify(payload)
        });

        if (response.status === 401) {
            localStorage.removeItem('jwtToken');
            window.location.replace('login.html');
            return;
        }

        const result = await response.json();

        if (response.ok) {
            showNotification(
                result.message || `All student attendance records for Hour(s) ${selectedHours.join(', ')} submitted successfully!`,
                'success'
            );
            setSubmitButtonState(submitBtn, 'submitted');
        } else if (response.status === 409) {
            showNotification(`Duplicate Warning: ${result.error}`, 'warning');
            setSubmitButtonState(submitBtn, 'idle');
        } else {
            showNotification(result.error || "Failed to submit attendance.", 'error');
            setSubmitButtonState(submitBtn, 'idle');
        }
    } catch (err) {
        showNotification("Error connecting to backend server.", 'error');
        setSubmitButtonState(submitBtn, 'idle');
    }
}