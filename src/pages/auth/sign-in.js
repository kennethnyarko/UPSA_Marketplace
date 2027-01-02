const form = document.querySelector("#sign-in-form");
const emailInput = document.querySelector("#student-email");
const passwordInput = document.querySelector("#student-password");
const signInButton = document.querySelector("#sign-in-button");
const status = document.querySelector("#sign-in-status");

if (form && emailInput && passwordInput && signInButton && status) {
  const clearStatus = () => {
    status.textContent = "";
  };

  emailInput.addEventListener("input", () => {
    emailInput.setCustomValidity("");
    clearStatus();
  });

  passwordInput.addEventListener("input", clearStatus);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    status.textContent = "";
    emailInput.value = emailInput.value.trim();

    const hasUpsaDomain = emailInput.value
      .toLowerCase()
      .endsWith("@upsamail.edu.gh");
    emailInput.setCustomValidity(
      emailInput.value && !hasUpsaDomain
        ? "Enter an email address ending in @upsamail.edu.gh."
        : "",
    );

    if (!form.reportValidity()) return;

    status.textContent =
      "Demo only: the entries passed browser checks. No account was signed in or contacted.";
  });

  signInButton.disabled = false;
}
