const form = document.getElementById('login-form');
const password = document.getElementById('password');
const message = document.getElementById('message');
const button = form.querySelector('button');

document.getElementById('show-password').addEventListener('change', (e) => {
  password.type = e.target.checked ? 'text' : 'password';
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.textContent = '';
  button.disabled = true;

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: form.email.value.trim(),
        password: password.value
      })
    });
    const data = await response.json().catch(() => ({}));

    if (response.ok) {
      window.location.href = 'index.html';
      return;
    }
    message.textContent = data.message || 'Login failed. Check your email and password.';
  } catch {
    message.textContent = 'Cannot reach the server. Check that it is running.';
  }
  button.disabled = false;
});
