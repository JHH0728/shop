const emailInput = document.querySelector("#reset-email");
const passwordInput = document.querySelector("#reset-password");
const passwordConfirmInput = document.querySelector("#reset-password-confirm");
const resultMessage = document.querySelector("#reset-result");
const submitButton = document.querySelector("#reset-submit");
let passwordChanged = false;

const email = new URLSearchParams(window.location.search).get("email") ?? "";
emailInput.value = email;

if (!email || !emailInput.checkValidity()) {
  resultMessage.textContent = "이메일을 확인할 수 없습니다. 비밀번호 찾기에서 다시 시작해 주세요.";
  resultMessage.hidden = false;
  submitButton.disabled = true;
}

function clearResult() {
  resultMessage.textContent = "";
  resultMessage.hidden = true;
}

passwordInput.addEventListener("input", clearResult);
passwordConfirmInput.addEventListener("input", clearResult);

submitButton.addEventListener("click", async () => {
  if (passwordChanged) {
    window.location.assign("./login.html");
    return;
  }

  const password = passwordInput.value;
  if (!password.trim()) {
    resultMessage.textContent = "새 비밀번호를 입력해 주세요.";
    resultMessage.hidden = false;
    passwordInput.focus();
    return;
  }
  if (password.length > 50) {
    resultMessage.textContent = "비밀번호는 50자 이내로 입력해 주세요.";
    resultMessage.hidden = false;
    passwordInput.focus();
    return;
  }
  if (password !== passwordConfirmInput.value) {
    resultMessage.textContent = "새 비밀번호가 서로 일치하지 않습니다.";
    resultMessage.hidden = false;
    passwordConfirmInput.focus();
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "변경 중...";
  clearResult();

  try {
    const response = await fetch("/api/members/password-reset", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const result = await response.json();

    if (!response.ok) {
      resultMessage.textContent = result.error ?? "비밀번호 변경을 처리하지 못했습니다.";
      resultMessage.hidden = false;
      return;
    }

    resultMessage.textContent = result.message;
    resultMessage.hidden = false;
    passwordInput.value = "";
    passwordConfirmInput.value = "";
    passwordChanged = true;
  } catch (error) {
    console.error("비밀번호 변경 요청에 실패했습니다.", error);
    resultMessage.textContent = "비밀번호 변경 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.";
    resultMessage.hidden = false;
  } finally {
    if (passwordChanged) {
      submitButton.disabled = false;
      submitButton.textContent = "로그인 하러가기";
    } else {
      submitButton.disabled = false;
      submitButton.textContent = "비밀번호 변경";
    }
  }
});
