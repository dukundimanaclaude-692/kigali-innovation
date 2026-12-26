
document.addEventListener('DOMContentLoaded', initializeDashboard);

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        credentials: 'same-origin',
        headers: {
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        window.location.href = '/login.html';
        throw new Error('Your session has expired. Please log in again.');
    }

    if (!response.ok) {
        throw new Error(data.message || 'Unable to load dashboard information.');
    }

    return data;
}

async function initializeDashboard() {
    setupNavigation();
    setupLogout();

    try {
        // Get the currently authenticated user
        const me = await apiRequest('/api/me');

        const user = me.user || me;

        if (!user.user_id && !user.id) {
            throw new Error('User session information is missing.');
        }

        displayUser(user);

        // Get dashboard information from the database
        const dashboard = await apiRequest('/api/dashboard/overview');

        displayStatistics(dashboard.stats || {});
        displayProjects(dashboard.projects || []);
        displayEvents(dashboard.events || []);
        displayMembers(dashboard.members || []);
        displayMessages(dashboard.messages || []);
        displayCategories(dashboard.categories || []);

        // Display role-based sections
        const isAdmin = user.role_name === 'Administrator';

        document.querySelectorAll('.admin-only, .admin-section').forEach(element => {
            element.style.display = isAdmin ? '' : 'none';
        });

    } catch (error) {
        showError(error.message);
        console.error('Dashboard error:', error);
    }
}

function displayUser(user) {
    const name = user.full_name || user.name || user.username || 'User';
    const email = user.email || '';
    const role = user.role_name || 'Member';

    document.getElementById('welcomeName').textContent = name;
    document.getElementById('topUserName').textContent = name;
    document.getElementById('topUserRole').textContent = role;
    document.getElementById('userAvatar').textContent =
        name.charAt(0).toUpperCase();

    document.getElementById('profileName').textContent = name;
    document.getElementById('profileEmail').textContent = email;
    document.getElementById('profilePhone').textContent = user.phone || 'Not provided';
    document.getElementById('profileRole').textContent = role;
}

function displayStatistics(stats) {
    setText('totalUsers', stats.totalUsers);
    setText('totalProjects', stats.totalProjects);
    setText('pendingProjects', stats.pendingProjects);
    setText('totalEvents', stats.totalEvents);
    setText('unreadMessages', `Unread: ${stats.unreadMessages ?? 0}`);
}

function setText(id, value) {
    document.getElementById(id).textContent = value ?? 0;
}

function displayProjects(projects) {
    const table = document.getElementById('projectsTable');

    if (!projects.length) {
        table.innerHTML = emptyRow(4, 'No projects have been submitted yet.');
        return;
    }

    table.innerHTML = projects.map(project => `
        <tr>
            <td>${escapeHTML(project.project_title)}</td>
            <td>${escapeHTML(project.project_owner)}</td>
            <td>${escapeHTML(project.category_name)}</td>
            <td>
                <span class="status ${safeStatus(project.status)}">
                    ${escapeHTML(project.status)}
                </span>
            </td>
        </tr>
    `).join('');
}

function displayEvents(events) {
    const container = document.getElementById('eventsList');

    if (!events.length) {
        container.innerHTML = emptyState('No upcoming events available.');
        return;
    }

    container.innerHTML = events.map(event => `
        <div class="event-item">
            <strong>${escapeHTML(event.event_title)}</strong>
            <small>
                ${formatDate(event.event_date)}
                ${event.location ? ' · ' + escapeHTML(event.location) : ''}
            </small>
        </div>
    `).join('');
}

function displayMembers(members) {
    const table = document.getElementById('membersTable');

    if (!members.length) {
        table.innerHTML = emptyRow(3, 'No members available.');
        return;
    }

    table.innerHTML = members.map(member => `
        <tr>
            <td>${escapeHTML(member.full_name)}</td>
            <td>${escapeHTML(member.email)}</td>
            <td>${escapeHTML(member.role_name)}</td>
        </tr>
    `).join('');
}

function displayMessages(messages) {
    const container = document.getElementById('messagesList');

    if (!messages.length) {
        container.innerHTML = emptyState('No contact messages available.');
        return;
    }

    container.innerHTML = messages.map(message => `
        <div class="message-item">
            <strong>${escapeHTML(message.full_name)}</strong>
            <small>
                ${escapeHTML(message.subject || 'General enquiry')}
                · ${escapeHTML(message.status)}
            </small>
        </div>
    `).join('');
}

function displayCategories(categories) {
    const container = document.getElementById('categoriesList');

    if (!categories.length) {
        container.innerHTML = emptyState('No categories available.');
        return;
    }

    container.innerHTML = categories.map(category => `
        <div class="category-item">
            ${escapeHTML(category.category_name)}
            <small>${escapeHTML(category.description || 'Innovation category')}</small>
        </div>
    `).join('');
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

function safeStatus(value) {
    const allowed = ['pending', 'approved', 'rejected'];
    return allowed.includes(String(value).toLowerCase())
        ? String(value).toLowerCase()
        : 'pending';
}

function formatDate(value) {
    if (!value) return 'Date unavailable';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? 'Date unavailable'
        : date.toLocaleString();
}

function emptyRow(columns, message) {
    return `<tr><td colspan="${columns}">${escapeHTML(message)}</td></tr>`;
}

function emptyState(message) {
    return `<p class="empty-state">${escapeHTML(message)}</p>`;
}

function showError(message) {
    const notice = document.getElementById('dashboardMessage');
    notice.textContent = message;
    notice.className = 'notice error';
}

function setupNavigation() {
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('menuToggle');

    toggle.addEventListener('click', () => {
        sidebar.classList.toggle('open');
    });

    document.querySelectorAll('.nav-link[href^="#"]').forEach(link => {
        link.addEventListener('click', () => {
            document.querySelectorAll('.nav-link').forEach(item => {
                item.classList.remove('active');
            });

            link.classList.add('active');
            sidebar.classList.remove('open');
        });
    });
}

function setupLogout() {
    document.getElementById('logoutBtn').addEventListener('click', async () => {
        const button = document.getElementById('logoutBtn');

        button.disabled = true;

        try {
            await apiRequest('/api/logout', {
                method: 'POST'
            });

            window.location.href = '/login.html';

        } catch (error) {
            showError(error.message);
            button.disabled = false;
        }
    });
}
