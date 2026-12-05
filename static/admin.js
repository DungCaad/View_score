let csrfToken = "";
const loginPanel = document.querySelector("#login-panel");
const examPanel = document.querySelector("#exam-panel");
const adminMessage = document.querySelector("#admin-message");

function message(text, kind = "error") {
  adminMessage.hidden = !text;
  adminMessage.className = `message ${kind}`;
  adminMessage.textContent = text;
}

async function loadCaptcha() {
  const response = await fetch("/api/captcha");
  const data = await response.json();
  csrfToken = data.csrfToken;
  document.querySelector("#captcha-question").textContent = data.question;
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Yêu cầu chưa thành công.");
  if (data.csrfToken) csrfToken = data.csrfToken;
  return data;
}

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await postJson("/api/admin/login", {
      password: document.querySelector("#password").value,
      captcha: document.querySelector("#captcha").value,
    });
    loginPanel.hidden = true;
    examPanel.hidden = false;
    message("Đăng nhập thành công.", "success");
  } catch (error) {
    message(error.message);
    document.querySelector("#captcha").value = "";
    await loadCaptcha();
  }
});

document.querySelector("#exam-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const data = await postJson("/api/admin/create-exam", { startDate: document.querySelector("#start-date").value });
    message(`Đã tạo sheet ${data.sheet} với các cột điểm chuẩn.`, "success");
  } catch (error) {
    message(error.message);
  }
});

document.querySelector("#logout").addEventListener("click", () => location.reload());
loadCaptcha().catch(() => message("Không tải được CAPTCHA. Hãy tải lại trang."));
