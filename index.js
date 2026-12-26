
// ======================================
// KIGALI INNOVATION - HOMEPAGE JAVASCRIPT
// ======================================

// Mobile navigation
const menuBtn = document.getElementById("menuBtn");
const menu = document.getElementById("menu");

if (menuBtn && menu) {

    menuBtn.addEventListener("click", () => {

        const isOpen = menu.classList.toggle("active");

        menuBtn.setAttribute("aria-expanded", isOpen);

        menuBtn.setAttribute(
            "aria-label",
            isOpen ? "Close navigation" : "Open navigation"
        );

        menuBtn.textContent = isOpen ? "✕" : "☰";

    });

    // Close menu after clicking a link
    menu.querySelectorAll("a").forEach(link => {

        link.addEventListener("click", () => {

            menu.classList.remove("active");

            menuBtn.setAttribute("aria-expanded", "false");
            menuBtn.setAttribute("aria-label", "Open navigation");

            menuBtn.textContent = "☰";

        });

    });

}

// Automatically update copyright year
const yearElement = document.getElementById("year");

if (yearElement) {
    yearElement.textContent = new Date().getFullYear();
}
