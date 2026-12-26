// ======================================
// KIGALI INNOVATION - USER REGISTRATION
// ======================================

const registerForm = document.getElementById("registerForm");
const message = document.getElementById("message");
const registerBtn = document.getElementById("registerBtn");

// Display messages to the user
function showMessage(text, type) {
    message.textContent = text;
    message.className = "message " + type;
}

// Handle registration form submission
registerForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    // Get form values
    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword =
        document.getElementById("confirmPassword").value;

    // Check passwords
    if (password !== confirmPassword) {
        showMessage("Passwords do not match.", "error");
        return;
    }

    if (password.length < 8) {
        showMessage(
            "Password must contain at least 8 characters.",
            "error"
        );
        return;
    }

    // Prevent repeated submissions
    registerBtn.disabled = true;
    registerBtn.textContent = "Creating account...";

    showMessage("Please wait while we create your account.", "info");

    try {

        // Send registration information to Express
        const response = await fetch("/api/register", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                name: name,
                email: email,
                phone: phone,
                password: password
            })
        });

        // Read server response
        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.message || "Registration failed."
            );
        }

        // Registration successful
        showMessage(
            "Account created successfully! Redirecting to login...",
            "success"
        );

        registerForm.reset();

        // Redirect to login page
        setTimeout(() => {
            window.location.href = "login.html";
        }, 2000);

    } catch (error) {

        console.error("Registration error:", error);

        showMessage(
            error.message || "Unable to register. Please try again.",
            "error"
        );

    } finally {

        registerBtn.disabled = false;
        registerBtn.textContent = "Create Account";

    }

});                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     