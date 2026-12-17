const title = document.querySelector("#recovery-title");
const intro = document.querySelector("#recovery-intro");
const fields = document.querySelector("#recovery-fields");
const nameField = document.querySelector("#recovery-name-field");
const phoneField = document.querySelector("#recovery-phone-field");
const emailField = document.querySelector("#recovery-email-field");
const submitButton = document.querySelector("#recovery-submit");
const toggleButton = document.querySelector("#recovery-toggle");
const nameInput = document.querySelector("#recovery-name");
const phoneInput = document.querySelector("#recovery-phone");
const emailInput = document.querySelector("#recovery-email");
const recoveryResult = document.querySelector("#recovery-result");

let mode = "id";

function clearRecoveryResult() {
  recoveryResult.textContent = "";
  recoveryResult.hidden = true;
}

nameInput.addEventListener("input", clearRecoveryResult);
phoneInput.addEventListener("input", clearRecoveryResult);
emailInput.addEventListener("input", clearRecoveryResult);

async function findPasswordResetEmail() {
  const email = emailInput.value.trim();
  if (!email || !emailInput.checkValidity()) {
    recoveryResult.textContent = "가입한 이메일 주소를 확인해 주세요.";
    recoveryResult.hidden = false;
    emailInput.focus();
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "이메일 확인 중...";
  clearRecoveryResult();

  try {
    const response = await fetch("/api/members/password-reset/check-email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const result = await response.json();

    if (!response.ok) {
      recoveryResult.textContent = result.error ?? "이메일 확인을 처리하지 못했습니다.";
      recoveryResult.hidden = false;
      return;
    }
    if (typeof result.email !== "string" || result.email.trim() === "") {
      throw new Error("이메일 확인 응답에서 회원 이메일을 확인하지 못했습니다.");
    }

    window.location.assign(`./password-reset.html?email=${encodeURIComponent(result.email)}`);
  } catch (error) {
    console.error("비밀번호 재설정 이메일 확인에 실패했습니다.", error);
    recoveryResult.textContent = "이메일 확인 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.";
    recoveryResult.hidden = false;
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = mode === "id" ? "아이디 찾기" : "비밀번호 변경";
  }
}

submitButton.addEventListener("click", async () => {
  if (mode !== "id") {
    await findPasswordResetEmail();
    return;
  }

  const name = nameInput.value.trim();
  const contact = phoneInput.value.trim();
  if (!name || !contact) {
    recoveryResult.textContent = "이름과 연락처를 모두 입력해 주세요.";
    recoveryResult.hidden = false;
    return;
  }

  submitButton.disabled = true;
  clearRecoveryResult();

  try {
    const response = await fetch("/api/members/recover-id", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, contact }),
    });
    const result = await response.json();

    if (!response.ok) {
      recoveryResult.textContent = result.error ?? "아이디를 찾지 못했습니다. 다시 시도해 주세요.";
    } else if (typeof result.email !== "string" || result.email.trim() === "") {
      throw new Error("아이디 찾기 응답에서 회원 이메일을 확인하지 못했습니다.");
    } else {
      recoveryResult.textContent = `${result.name}님의 아이디는 ${result.email}입니다`;
    }

    recoveryResult.hidden = false;
  } catch (error) {
    console.error("아이디 찾기 요청에 실패했습니다.", error);
    recoveryResult.textContent = "아이디 찾기 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.";
    recoveryResult.hidden = false;
  } finally {
    submitButton.disabled = false;
  }
});

toggleButton.addEventListener("click", () => {
  mode = mode === "id" ? "password" : "id";
  const isIdMode = mode === "id";
  clearRecoveryResult();

  title.textContent = isIdMode ? "아이디 찾기" : "비밀번호 찾기";
  intro.textContent = isIdMode
    ? "가입할 때 입력한 이름과 연락처를 입력해 주세요."
    : "가입한 이메일 주소를 입력하면 비밀번호 변경 페이지로 이동합니다.";
  fields.setAttribute("aria-label", isIdMode ? "아이디 찾기 정보" : "비밀번호 찾기 정보");
  nameField.hidden = !isIdMode;
  phoneField.hidden = !isIdMode;
  emailField.hidden = isIdMode;
  submitButton.textContent = isIdMode ? "아이디 찾기" : "비밀번호 변경";
  toggleButton.textContent = isIdMode ? "비밀번호 찾기" : "아이디 찾기";
  document.title = `${isIdMode ? "아이디 찾기" : "비밀번호 찾기"} | 바람상점`;
});
